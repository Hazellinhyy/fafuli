import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from riddle_source import parse_riddles, refresh_portable


class Riddles(unittest.TestCase):
    def test_actual_draw_only(self):
        row = "<tr><td>2026346</td><td class='td_th'>甲乙丙，丁戊己</td><td>394</td><td>{}</td><td>456</td></tr>"
        self.assertEqual(parse_riddles(row.format("007"))[0][2], "007")
        self.assertEqual(parse_riddles(row.format(""))[0][2], "")
        self.assertEqual(parse_riddles(row.format("1234")), [])
        self.assertEqual(parse_riddles(row.replace("甲", "<img>").format("123")), [])

    def test_cached_page_does_not_regress(self):
        with TemporaryDirectory() as folder:
            page = Path(folder)/'offline.html'
            page.write_text('before<script id="puzzle-feed"></script>after', encoding='utf8')
            with patch('riddle_source.read_riddles', return_value=[['2026347', '一二三，四五六', '']]):
                self.assertEqual(refresh_portable(page), '2026347')
            current = page.read_bytes()
            self.assertTrue(current.startswith(b'before<script') and current.endswith(b'</script>after'))
            with patch('riddle_source.read_riddles', return_value=[['2026346', '一二三，四五六', '007']]):
                self.assertEqual(refresh_portable(page), '2026347')
                self.assertEqual(page.read_bytes(), current)
