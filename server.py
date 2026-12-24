from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import copy, sys, webbrowser, re, json, urllib.request, threading, socket
from datetime import datetime, timedelta
from http.client import HTTPException
from tracker import BEIJING, DRAW, CHECK, next_check, update_plans

official='https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=3d&issueCount=30'
source='https://caipiao.eastmoney.com/pub/Result/History/fc3d?page='
root=Path(__file__).resolve().parent
cache=root/'draws.json'
archive=root/'tracking.json'
lock=threading.Lock()
writer=threading.Lock()
state={}

def clock():
    return datetime.now(BEIJING)

def save(path,value):
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(value,indent=1,ensure_ascii=False)+'\n',encoding='utf8')
    temp.replace(path)

def initialize():
    rows=validate(json.loads(cache.read_text('utf8')))
    log=json.loads(archive.read_text('utf8')) if archive.exists() else dict(plans=[])
    plans=copy.deepcopy(log['plans'])
    update_plans(plans,rows,clock())
    if plans!=log['plans'] or not archive.exists():
        log['plans']=plans
        save(archive,log)
    with lock:
        state.update(rows=rows,log=log,checking=False,revision=0)

def due(now):
    return next_check(state['rows'][0][1],state['log'].get('attempt'),now)

def snapshot(full=True):
    with lock:
        log=state['log']
        result=dict(revision=state['revision'],checking=state['checking'],
                    checked=log.get('checked'),attempt=log.get('attempt'),error=log.get('error'),
                    latest=state['rows'][0][0], daily=CHECK.strftime('%H:%M'),
                    nextCheck=due(clock()).isoformat(timespec='seconds'))
        if full:
            result.update(draws=state['rows'],plans=log['plans'])
        return result

def checked_record(issue,day,num,now):
    if (not re.fullmatch('[0-9]{7}',issue) or not re.fullmatch('[0-9]{3}',num)
            or issue[:4]!=day[:4] or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}',day)):
        raise ValueError('Bad record')
    if datetime.strptime(day,'%Y-%m-%d').replace(hour=DRAW.hour,minute=DRAW.minute,tzinfo=BEIJING)>now:
        raise ValueError('Future draw')
    return [issue,day,num]

def parse_official(page):
    payload=json.loads(page)
    if payload.get('state')!=0 or not payload.get('result'):
        raise ValueError('No official results')
    now=clock()
    result=[]
    for item in payload['result']:
        if item['name']!='3D' or not re.fullmatch('[0-9],[0-9],[0-9]',item['red']):
            raise ValueError('Invalid 3D result')
        result.append(checked_record(item['code'],item['date'][:10],item['red'].replace(',',''),now))
    return validate(result)

def parse(page):
    now=clock()
    result=[]
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>',page,re.S|re.I):
        cells=[re.sub(r'<[^>]*>|\s','',c) for c in re.findall(r'<td\b[^>]*>(.*?)</td>',row,re.S|re.I)]
        if len(cells)<4 or not re.fullmatch('[0-9]{7}',cells[0]):
            continue
        issue,day,num=cells[0],cells[1][:10],cells[3]
        result.append(checked_record(issue,day,num,now))
    if len(result)<15:
        raise ValueError('Incomplete page')
    return validate(result)

def read_page(address):
    req=urllib.request.Request(address,headers={'User-Agent':'Mozilla/5.0','Cache-Control':'no-cache'})
    with urllib.request.urlopen(req,timeout=12) as r:
        return r.read(2000000).decode('utf-8-sig')

def fetch(i):
    return parse(read_page(source+str(i)))

def validate(rows):
    for a,b in zip(rows,rows[1:]):
        if a[1]<=b[1] or (int(a[0])-int(b[0])!=1 if a[0][:4]==b[0][:4] else
                          a[0][-3:]!='001' or int(a[0][:4])!=int(b[0][:4])+1 or not b[1].endswith('12-31')):
            raise ValueError('Gap')
    return rows

def refresh_rows(old):
    # Prefer the official draw feed. The historical feed can fill longer gaps.
    errors=(OSError,HTTPException,ValueError,KeyError,TypeError,AttributeError)
    try:
        recent=parse_official(read_page(official))
    except errors:
        recent=[]
    now=clock()
    expected=(now.date() if now.time()>=DRAW else now.date()-timedelta(days=1)).isoformat()
    previous=old[0][0]
    history=[]
    if not recent or recent[0][1]<expected or recent[-1][0]>previous:
        try:
            history=fetch(1)
            for i in range(2,61):
                if history[-1][0]<=previous:
                    break
                history.extend(fetch(i))
        except errors:
            if not recent or recent[0][0]<previous:
                raise
            history=[]
    if max((r[0] for r in recent+history),default='')<previous:
        raise ValueError('Stale feeds')
    # A lagging mirror must never replace an archived draw. For new issues
    # present on both feeds, the official numbers take precedence.
    new={r[0]:r for r in history+recent if r[0]>previous}
    return validate(sorted(new.values(),reverse=True)+old)

def sync(automatic=False):
    # One writer for automatic and manual checks. HTTP readers can still see the last good state.
    with writer:
        with lock:
            old=state['rows']
            now=clock()
            if automatic and due(now)>now:
                return old
            state['checking']=True
            previous=state['log']
        try:
            try:
                rows=refresh_rows(old)
                now=clock()
                stamp=now.isoformat(timespec='seconds')
                log=dict(plans=copy.deepcopy(previous['plans']),attempt=stamp,checked=stamp)
                update_plans(log['plans'],rows,now)
                if rows!=old:
                    save(cache,rows)
                save(archive,log)
            except Exception as exc:
                log=dict(previous,attempt=clock().isoformat(timespec='seconds'),error=type(exc).__name__)
                with lock:
                    state.update(log=log,revision=state['revision']+1)
                save(archive,log)
                raise
            with lock:
                state.update(rows=rows,log=log,revision=state['revision']+1)
            return rows
        finally:
            with lock:
                state['checking']=False

def run_checks():
    # Short sleeps let Windows resume from standby and catch up without waiting another day.
    pause=threading.Event()
    while True:
        try:
            with lock:
                now=clock()
                delay=(due(now)-now).total_seconds()
            if delay<=0:
                sync(automatic=True)
                continue
            pause.wait(min(30,delay))
        except Exception:
            pause.wait(30)

url = 'http://127.0.0.1:9315/'
class Page(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path!='/sync' or self.headers.get('Origin')!=url.rstrip('/'):
            return self.send_error(403)
        try:
            data=json.dumps(sync()).encode()
        except Exception:
            return self.send_error(503)
        self.reply(data,'application/json')
    def do_GET(self):
        if self.path in ('/state','/status'):
            return self.reply(json.dumps(snapshot(self.path=='/state')).encode(),'application/json')
        if self.path=='/app.js':
            return self.reply(Path(__file__).with_name('app.js').read_bytes(),'text/javascript')
        if self.path=='/draws.json':
            return self.reply(cache.read_bytes(),'application/json')
        if self.path.split('?')[0] not in ('/', '/index.html'):
            return self.send_error(404)
        self.reply(Path(__file__).with_name('index.html').read_bytes(),'text/html')
    def reply(self,data,kind):
        self.send_response(200)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(data)
    def log_message(self,*args):
        pass

class LocalServer(ThreadingHTTPServer):
    allow_reuse_address=False

    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()

if __name__ == '__main__':
    try:
        server = LocalServer(('127.0.0.1',9315),Page)
    except OSError:
        with urllib.request.urlopen(url+'status',timeout=4) as r:
            if not json.load(r).get('daily'):
                raise
        if '--open' in sys.argv:
            webbrowser.open(url)
        sys.exit(0)
    initialize()
    threading.Thread(target=run_checks,daemon=True).start()
    if '--open' in sys.argv:
        webbrowser.open(url)
    server.serve_forever()
