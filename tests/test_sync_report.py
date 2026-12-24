import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock

import scheduled_sync as sync
import sync_report as report


class WeeklyReport(unittest.TestCase):
    now = datetime(2026, 12, 24, 23, 40, tzinfo=sync.BEIJING)

    def test_weekly_interval_over_two_inactivity_windows(self):
        saved, published = "", []
        for i in range(127):
            now = self.now + i * sync.DAY
            if i in (7, 8, 23):  # A missed report retries on the next run.
                continue
            if report.due(saved, now.date()):
                saved = report.render(saved, now, [], i, "failure", "")
                published.append(i)
                self.assertFalse(report.due(saved, now.date()))
        self.assertEqual(published[:4], [0, 9, 16, 24])
        self.assertLessEqual(max(b-a for a, b in zip(published, published[1:])), 9)
        self.assertIn("未能确认", saved)
        self.assertEqual(saved.count("未见记录 | 未见记录"), 28)

    def test_rollover_delays_and_public_content(self):
        saved = report.render("", self.now, [], 30, "success", "2026344")
        self.assertIn("2026344", saved)
        entry = dict(display_title=report.SLOTS[0], event="schedule", id=31,
                     run_started_at="2026-12-25T13:33:00Z", conclusion="success")
        entries = [entry, dict(entry, id=32, display_title=report.SLOTS[1],
                               run_started_at="2026-12-25T16:10:00Z", conclusion="failure"),
                   dict(entry, id=33, event="push", display_title="private label")]
        md = report.render(saved, self.now + 7 * sync.DAY, entries, 35, "success", "not-a-number")
        self.assertIn("21:33 通过", md)
        self.assertIn("次日 00:10 失败", md)
        self.assertIn("2026-12-25 | [21:33", md)
        self.assertNotIn("private label", md)
        self.assertNotIn("not-a-number", md)
        self.assertRaises(ValueError, report.due, "unrelated file", self.now.date())

    def test_one_shot_and_issue_output(self):
        pause = Mock()
        status = {"latest": "2026344", "nextCheck": "2026-12-25T21:30:00+08:00"}
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "out"
            self.assertEqual(sync.run(lambda: {}, pause, lambda: self.now, 0, file), 1)
            self.assertFalse(file.exists())
            self.assertEqual(sync.run(lambda: dict(status, mainland=status), pause,
                                      lambda: self.now, 0, file), 0)
            self.assertEqual(file.read_text("utf8"), "issue=2026344\n")
        pause.assert_not_called()
