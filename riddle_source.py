"""Public Taihu list reader. No session, model service or betting data is sent."""
import argparse
import json
import re
import time
import urllib.request
import webbrowser
from http.client import HTTPException
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = 'https://www.cpzj.com/3d/thzm/zimi'
ROW = re.compile(
    r"""<tr>\s*<td>(20\d{5})</td>\s*<td class=['"]td_th['"]>([^<>]{4,90})</td>"""
    r"""\s*<td>[^<>]*</td>\s*<td>(\d{3}|)</td>""", re.I)


def parse_riddles(html):
    # The third table cell is a trial machine number. Only cell four is the draw.
    return [[i, t.strip(), w] for i, t, w in ROW.findall(html)
            if re.fullmatch(r'[\u3400-\u9fff0-9，。！？、；：,.!?·\s“”‘’《》]+', t)]


def read_riddles(page=1):
    url = SOURCE + (str(page) if page > 1 else '') + '.html'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html'})
    with urllib.request.urlopen(req, timeout=10) as reply:
        if reply.geturl() != url:
            raise ValueError('Unexpected source')
        rows = parse_riddles(reply.read(500000).decode('utf-8'))
    if not rows:
        raise ValueError('No riddles')
    return rows


def training_data(rows):
    # Store an unordered bag of unique character IDs, not the source articles.
    draws = {}
    for name in ['draws.json', 'creght/recent.json']:
        for i, _, number in json.loads((ROOT/name).read_text('utf8')):
            draws[i] = number
    latest = sorted(rows, reverse=True)
    history = {}
    for i, text, result in latest:
        if result and draws.get(i) == result:
            features = sorted({ord(c) for c in re.findall(r'[\u3400-\u9fff0-9]', text)})
            if features:
                history[i] = [i, features, result]
    if len(history) < 100:
        raise ValueError('Insufficient verified history')
    return {'samples': sorted(history.values()), 'recent': [
        [i, text, draws.get(i, '')] for i, text, _ in latest[:2]]}


def refresh_portable(page):
    """Refresh only the designated public feed in an existing offline page."""
    html = page.read_text('utf8')
    marker = re.compile(r'<script id="puzzle-feed">(?:window.localPuzzleFeed=([^<]+);)?</script>')
    match = marker.search(html)
    if not match:
        raise ValueError('Missing portable riddle page')
    previous = json.loads(match[1] or '[]')
    rows = read_riddles()
    if previous and previous[0][0] > rows[0][0]:
        return previous[0][0]
    if rows != previous:
        feed = json.dumps(rows, ensure_ascii=False)
        tag = '<script id="puzzle-feed">window.localPuzzleFeed='+feed+';</script>'
        temp = page.with_suffix('.tmp')
        temp.write_text(html[:match.start()]+tag+html[match.end():], encoding='utf8')
        temp.replace(page)
    return rows[0][0]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--build', action='store_true', help='Build the verified training snapshot')
    parser.add_argument('--open', action='store_true', help='Refresh the portable page, then open it locally')
    parser.add_argument('--refresh', action='store_true', help='Refresh the portable page without opening a browser')
    parser.add_argument('--cache', type=Path, help='Use numbered local HTML pages for an offline build')
    args = parser.parse_args()
    if args.build:
        all_rows = []
        for n in range(1, 21):
            if args.cache:
                all_rows.extend(parse_riddles((args.cache/f'{n}.html').read_text('utf8')))
            else:
                if n > 1:
                    time.sleep(1)
                all_rows.extend(read_riddles(n))
        seed = training_data(all_rows)
        out = json.dumps(seed, ensure_ascii=False, separators=(',', ':'))
        (ROOT/'riddle-seed.js').write_text('const riddleSeed='+out+';\n', encoding='utf8')
        print(len(seed['samples']), seed['samples'][0][0], seed['samples'][-1][0])
    elif args.open or args.refresh:
        page = ROOT/'字谜试算.html'
        try:
            print('已抓取至第', refresh_portable(page), '期。')
        except (ValueError, OSError, HTTPException):
            print('未能联网，使用上次保存的字谜。')
        if args.open:
            webbrowser.open(page.as_uri()+'#riddles')
    else:
        rows = read_riddles()
        (ROOT/'字谜更新.json').write_text(json.dumps(rows, ensure_ascii=False), encoding='utf8')
        print('已抓取至第', rows[0][0], '期，可在离线版中导入字谜更新.json')
