import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock

import scheduled_sync as sync


class HostedCheck(unittest.TestCase):
    def setUp(self):
        self.start = datetime(2026, 12, 25, 21, 30, tzinfo=sync.BEIJING)
        self.ready = {"latest": "2026345", "nextCheck": "2026-12-26T21:30:00+08:00"}
        self.both = dict(self.ready, mainland=self.ready)

    def test_utc_boundary_and_late_run(self):
        utc = self.start.astimezone(timezone.utc)
        self.assertEqual(utc.hour, 13)
        self.assertEqual(sync.cycle_start(utc - timedelta(seconds=1)), self.start - sync.DAY)
        self.assertEqual(sync.cycle_start(utc), self.start)
        self.assertEqual(sync.cycle_start(utc + timedelta(hours=4)), self.start)

    def test_ok_when_both_ready(self):
        check, pause = Mock(return_value=self.both), Mock()
        self.assertEqual(sync.run(check, pause, lambda: self.start), 0)
        check.assert_called_once()
        pause.assert_not_called()

    def test_no_early_success_on_delay_or_mismatch(self):
        queued = dict(self.ready, nextCheck="2026-12-25T21:40:00+08:00")
        check = Mock(side_effect=[
            TimeoutError(), self.ready, dict(self.both, mainland=queued),
            dict(self.both, mainland=dict(self.ready, latest="2026344")),
            dict(self.both, error="SourceUnavailable"), self.both
        ])
        pause = Mock()
        self.assertEqual(sync.run(check, pause, lambda: self.start), 0)
        self.assertEqual(pause.call_count, 5)
        pause.assert_called_with(601)

    def test_timeout_is_bounded(self):
        check = Mock(return_value=dict(self.both, mainland={"error": "pending"}))
        pause = Mock()
        self.assertEqual(sync.run(check, pause, lambda: self.start), 1)
        self.assertEqual(check.call_count, 7)
        self.assertEqual(pause.call_count, 6)
