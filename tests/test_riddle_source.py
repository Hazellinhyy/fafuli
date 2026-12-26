import unittest
from riddle_source import parse_riddles


class Riddles(unittest.TestCase):
    def test_actual_draw_only(self):
        row = "<tr><td>2026346</td><td class='td_th'>甲乙丙，丁戊己</td><td>394</td><td>{}</td><td>456</td></tr>"
        self.assertEqual(parse_riddles(row.format("007"))[0][2], "007")
        self.assertEqual(parse_riddles(row.format(""))[0][2], "")
        self.assertEqual(parse_riddles(row.format("1234")), [])
        self.assertEqual(parse_riddles(row.replace("甲", "<img>").format("123")), [])
