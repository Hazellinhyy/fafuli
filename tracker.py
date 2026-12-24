"""Local forward test. Rows are ordered newest first and all codes retain zeroes."""
from collections import Counter
from datetime import date, datetime, time, timedelta, timezone

BEIJING = timezone(timedelta(hours=8))
DRAW = time(21, 15)
CHECK = time(21, 30)
DAY = timedelta(days=1)
METHOD = 'diagonal-mean3-freq15-v2'
RIGHT_END = 8  # Inclusive one-based column, the digital root. Skip all three differences.
NUMBERS = [f'{n:03d}' for n in range(1000)]


def cells(code, prev):
    digits = [a, b, c] = list(map(int, code))
    total = a + b + c
    return [a, b, c, total // 10, total % 10, max(digits) - min(digits),
            abs(a-c), 1 + (total-1) % 9 if total else 0,
            *((n-int(prev[2])) % 10 for n in digits)]


def traits(code):
    a, b, c = map(int, code)
    return a, b, c, (a+b+c) % 10, max(a,b,c)-min(a,b,c)


TRAITS = [traits(s) for s in NUMBERS]


def predict(rows):
    recent = [r[2] for r in rows[:15]]
    if len(recent) < 15:
        raise ValueError('Not enough draws')
    grid = [cells(recent[i], recent[i+1]) for i in range(11)]
    # Column numbers in the handwritten sheet start at 1. The span starts one row higher.
    hundreds = sum(grid[j][j+1] for j in range(RIGHT_END - 1))
    tens = sum(grid[j][2-j] for j in range(3))
    units = sum(grid[j][7-j] for j in range(8))
    span = sum(grid[j+1][9-j] for j in range(10))
    totals = [hundreds, tens, units, units, span]
    pool = [s for s,(a,b,c,t,k) in zip(NUMBERS, TRAITS)
            if (a+hundreds)%9 and (b+tens)%9 and (c+units)%9 and (t+units)%9 and (k+span)%9]
    mean = f'{sum(map(int, recent[:3])) // 3:03d}'
    freq = list(map(Counter, zip(*recent)))
    def score(s):
        return freq[0][s[0]] + freq[1][s[1]] + freq[2][s[2]]
    # Stable sort of 000..999 breaks ties in ascending numerical order.
    pool.sort(key=score, reverse=True)
    need = set(mean)
    filtered = [s for s in pool if not need.isdisjoint(s)]
    picks = filtered[:5]
    if len(picks) < 5:
        picks.extend([s for s in pool if s not in picks][:5-len(picks)])
    return dict(picks=picks, mean=mean, size=len(pool), remaining=len(filtered), totals=totals)


def next_issue(row):
    issue, day, _ = row
    if day.endswith('12-31'):
        return str(int(issue[:4])+1) + '001'
    return str(int(issue)+1)


def update_plans(plans, rows, now):
    """Settle only recorded forecasts. Never fill holes in the forecast log after a draw."""
    stamp = now.isoformat(timespec='seconds')
    actual = {issue:(day, code) for issue, day, code in rows}
    for plan in plans:
        if plan['issue'] not in actual:
            continue
        day, win = actual[plan['issue']]
        if plan.get('win') == win and plan.get('date') == day:
            continue
        if datetime.fromisoformat(plan['savedAt']) >= datetime.combine(date.fromisoformat(day), DRAW, BEIJING):
            raise ValueError('Forecast was not made before draw')
        plan.update(date=day, win=win, hit=win in plan['picks'], checkedAt=stamp)
    # During a delay or a catch-up the latest saved issue may already have been drawn.
    # Until the feed is current, do not create a backdated plan for a missing result.
    cutoff = now.date() if now.time() >= DRAW else now.date()-DAY
    if rows[0][1] < cutoff.isoformat():
        return
    target = next_issue(rows[0])
    if any(p['issue'] == target for p in plans):
        return
    plans.append(dict(issue=target, basis=rows[0][0], savedAt=stamp, method=METHOD,
                      **predict(rows)))


def next_check(day, last_attempt, now):
    """The first check of each evening is independent of the previous day's retries."""
    tonight = datetime.combine(now.date(), CHECK, BEIJING)
    start = tonight if now >= tonight else tonight-DAY
    if day >= start.date().isoformat():
        return datetime.combine(date.fromisoformat(day)+DAY, CHECK, BEIJING)
    last = datetime.fromisoformat(last_attempt) if last_attempt else None
    if not last or last < start or last > now:
        return now
    wait = timedelta(minutes=10 if last.date() == start.date() else 60)
    return max(now, min(start+DAY, last+wait))
