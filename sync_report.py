"""Aggregate the public Actions run history. Never load private draw ledgers."""
import json
import os
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

from scheduled_sync import BEIJING, DAY, cycle_start

REPORT = Path("sync-history.md")
RUNS = "https://github.com/Hazellinhyy/fafuli/actions/runs/"
LINK = "https://github.com/Hazellinhyy/fafuli/actions/workflows/draw-sync.yml"
SLOTS = ("同步 21:30", "补查 22:47")


def dates(text):
    match = re.match(r"<!-- start=(\d{4}-\d\d-\d\d) snapshot=(\d{4}-\d\d-\d\d) -->", text)
    if not match:
        raise ValueError("Refusing to replace an unrecognized report")
    return tuple(date.fromisoformat(d) for d in match.groups())


def due(previous, today):
    return not previous or today >= dates(previous)[1] + 7 * DAY


def when(run):
    stamp = run.get("run_started_at") or run["created_at"]
    return datetime.fromisoformat(stamp.replace("Z", "+00:00")).astimezone(BEIJING)


def history(runs):
    rows = {}
    for r in runs:
        slot = r["display_title"]
        if r["event"] != "schedule" or slot not in SLOTS:
            continue
        actual = when(r)
        day = cycle_start(actual).date()
        state = {"success": "通过", "failure": "失败", "cancelled": "取消",
                 "timed_out": "超时", None: "进行中"}.get(r.get("conclusion"), "未确认")
        clock = ("次日 " if actual.date() > day else "") + actual.strftime("%H:%M")
        rows.setdefault((day, slot), []).append(f"[{clock} {state}]({RUNS}{int(r['id'])})")
    return rows


def render(previous, now, runs, run_id, result, issue):
    today = now.date()
    start = dates(previous)[0] if previous else today
    rows = history(runs)
    status = ("两站均已核对至第 " + issue + " 期"
              if result == "success" and re.fullmatch(r"[0-9]{7}", issue)
              else "本次未能确认两站同步完成")
    lines = [
        f"<!-- start={start} snapshot={today} -->",
        "# 福彩 3D 同步周报", "",
        f"[本次检查]({RUNS}{int(run_id)})于北京时间 {now:%Y-%m-%d %H:%M} 完成，{status}。", "",
        f"每七天汇总一次，保留最近四周的完整日期。当天进度见[实时运行记录]({LINK})。", ""
    ]
    first = max(start + DAY, today - timedelta(weeks=4))
    if first >= today:
        lines += [f"定时记录从 {first} 开始统计。部署验证和手动检查单独记录在运行列表中。"]
    else:
        lines += ["| 北京日期 | 21:30 同步 | 22:47 补查 |", "| --- | --- | --- |"]
        for i in range(1, (today - first).days + 1):
            day = today - i * DAY
            cols = ["、".join(rows.get((day, s), ["未见记录"])) for s in SLOTS]
            lines.append(f"| {day} | {cols[0]} | {cols[1]} |")
        lines += ["", "表中时间为工作流实际启动时间。未见记录表示在查询范围内未找到对应运行，不能据此判断开奖或命中情况。"]
    return "\n".join(lines) + "\n"


def main():
    now = datetime.now(BEIJING)
    previous = REPORT.read_text("utf-8") if REPORT.exists() else ""
    publish = due(previous, now.date())
    if "--due" in sys.argv:
        print("due=" + str(publish).lower())
        return
    runs = json.load(sys.stdin)["workflow_runs"]
    if publish:
        text = render(previous, now, runs, os.environ["GITHUB_RUN_ID"],
                      os.environ["CHECK_RESULT"], os.environ.get("CHECK_ISSUE", ""))
        REPORT.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
