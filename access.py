"""Loopback login and machine-local access for the scheduled report."""
import getpass
import hashlib
import hmac
import json
import secrets
import threading
import time
from pathlib import Path
from http.cookies import SimpleCookie, CookieError

CONFIG = Path(__file__).with_name('credentials.json')
LIFE = 12 * 3600
COOKIE = 'shuji_session'


def derive(password, salt, rounds):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), rounds).hex()


def new_account(user, password, rounds=600000):
    if not user or not password or len(password)>128 or len(user)>80:
        raise ValueError('Invalid username or password')
    salt = secrets.token_hex(20)
    return dict(user=user, salt=salt, rounds=rounds, verifier=derive(password, salt, rounds))


def configure():
    user = input('Username: ').strip()
    password = getpass.getpass('Password: ')
    if password != getpass.getpass('Confirm password: '):
        raise ValueError('Passwords did not match')
    cfg = dict(new_account(user, password), machine=secrets.token_urlsafe(32))
    temp = CONFIG.with_suffix('.tmp')
    temp.write_text(json.dumps(cfg), encoding='utf8')
    temp.replace(CONFIG)
    print('Account saved. Restart the service to apply.')


def read_account():
    return json.loads(CONFIG.read_text(encoding='utf8'))


def session_id(headers):
    cookies = SimpleCookie()
    try:
        cookies.load(headers.get('Cookie',''))
    except CookieError:
        return ''
    item = cookies.get(COOKIE)
    return item.value if item else ''


class Access:
    def __init__(self):
        self.cfg=read_account()
        self.sessions={}
        self.lock=threading.Lock()
        self.failures=[]

    def login(self, user, password):
        with self.lock:
            now=time.monotonic()
            self.failures=[t for t in self.failures if t>now-300]
            if len(self.failures)>=5:
                return 429,None
            cfg=self.cfg
            key=derive(password,cfg['salt'],cfg['rounds'])
            if not (hmac.compare_digest(key,cfg['verifier']) and
                    hmac.compare_digest(user.encode(),cfg['user'].encode())):
                self.failures.append(now)
                return 401,None
            self.failures.clear()
            token=secrets.token_urlsafe(32)
            self.sessions={s:exp for s,exp in self.sessions.items() if exp>now}
            self.sessions[token]=now+LIFE
            return 303,token

    def authorized(self, headers):
        if hmac.compare_digest(headers.get('Authorization','').encode(),
                               ('Bearer '+self.cfg['machine']).encode()):
            return True
        with self.lock:
            return self.sessions.get(session_id(headers),0)>time.monotonic()

    def logout(self, headers):
        with self.lock:
            self.sessions.pop(session_id(headers),None)


if __name__=='__main__':
    configure()
