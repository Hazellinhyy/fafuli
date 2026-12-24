"""Local-only, read the latest tracked results without sharing the web password."""
import json
import sys
from urllib.request import Request, urlopen
from access import read_account

BASE='http://127.0.0.1:9315'
def local(path):
    req=Request(BASE+path,method='POST' if path=='/sync' else 'GET',
                headers={'Origin': BASE,'Authorization': 'Bearer '+read_account()['machine']})
    with urlopen(req,timeout=60) as response:
        return json.load(response)

if __name__=='__main__':
    if '--sync' in sys.argv:
        local('/sync')
    state=local('/state')
    if '--full' not in sys.argv:
        state['draws']=state['draws'][:10]
        state['plans']=state['plans'][-10:]
    print(json.dumps(state))
