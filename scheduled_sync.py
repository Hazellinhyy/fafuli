"""Daily hosted tick. Only the sites can fetch, validate and archive draws."""
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

BEIJING = timezone(timedelta(hours=8))
URL = "https://fafuli-shuji-3d.chattyatlas16.chatgpt.site/jobs/sync"
DAY = timedelta(days=1)
RETRIES = 6


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request_check():
    req = Request(URL, method="POST", data=b"", headers={
        "X-Shuji-Job": "daily", "Accept": "application/json",
        "User-Agent": "ShuJi-scheduled-draw-check/1.0"
    })
    with build_opener(NoRedirect).open(req, timeout=100) as response:
        if response.status != 200 or response.headers.get_content_type() != "application/json":
            raise ValueError("Unexpected service response")
        return json.loads(response.read(16384))


def cycle_start(moment):
    now = moment.astimezone(BEIJING)
    start = now.replace(hour=21, minute=30, second=0, microsecond=0)
    return start if now >= start else start - DAY


def ledger_issue(ledger, start):
    # An available source may still return only yesterday's draw. In that case
    # the service sets nextCheck to a retry, not to the next evening.
    if not isinstance(ledger, dict) or ledger.get("error") or ledger.get("checking"):
        return None
    issue = ledger.get("latest")
    if not isinstance(issue, str) or not re.fullmatch(r"[0-9]{7}", issue):
        return None
    try:
        next_check = datetime.fromisoformat(ledger["nextCheck"])
    except (ValueError, KeyError, TypeError):
        return None
    return issue if next_check == start + DAY else None


def run(check=request_check, pause=time.sleep, now=lambda: datetime.now(BEIJING),
        retries=RETRIES, output=None):
    start = cycle_start(now())
    print(f"Beijing cycle {start.isoformat()}", flush=True)
    for n in range(retries + 1):
        try:
            result = check()
            if not isinstance(result, dict):
                raise ValueError("Bad status")
            original = ledger_issue(result, start)
            mainland = ledger_issue(result.get("mainland"), start)
            print(f"Attempt {n + 1}: mainland={mainland or 'pending'}, "
                  f"original={original or 'pending'}", flush=True)
            if mainland and mainland == original:
                if output:
                    with open(output, "a", encoding="utf8") as f:
                        f.write(f"issue={mainland}\n")
                return 0
        except HTTPError as error:
            print(f"HTTP {error.code}", flush=True)
        except (HTTPException, OSError, ValueError) as error:
            print(f"Check unavailable ({type(error).__name__})", flush=True)
        if n < retries:
            pause(601)  # allow for second precision in the servers' retry windows
    print("No matching current draw confirmed. No result inferred.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(run(retries=0 if "--once" in sys.argv else RETRIES, output=os.getenv("GITHUB_OUTPUT")))
