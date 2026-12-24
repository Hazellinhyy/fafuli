import unittest
import json
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch
import server
import tracker

class Local(unittest.TestCase):
    def setUp(self):
        self.rows=json.loads((Path(__file__).resolve().parents[1]/'draws.json').read_text('utf8'))
        self.time=datetime.fromisoformat('2026-12-24T21:30:00+08:00')

    def test_auto_check(self):
        due=tracker.next_check
        self.assertEqual(due('2026-12-23',None,self.time-timedelta(seconds=1)),self.time)
        self.assertEqual(due('2026-12-23',self.time.isoformat(),self.time),self.time+timedelta(minutes=10))
        self.assertEqual(due('2026-12-24',None,self.time),self.time+timedelta(days=1))

    def test_ascending_source_invalid(self):
        self.assertRaises(ValueError,server.validate,list(reversed(self.rows[:10])))

    def test_draw_and_replay(self):
        rows=self.rows[self.rows.index(['2026344','2026-12-24','952']):]
        with patch.object(server,'clock',return_value=self.time),patch.object(server,'read_page',
          return_value=json.dumps({'state':0,'result':[dict(name='3D',code=x,date=y,red=','.join(z)) for x,y,z in rows[:30]]})):
            self.assertEqual(server.refresh_rows(rows[1:]),rows)
            self.assertEqual(server.refresh_rows(rows),rows)
        plans=[]
        tracker.update_plans(plans,rows,self.time)
        tracker.update_plans(plans,rows,self.time)
        self.assertEqual(len(plans),1)
        self.assertEqual(plans[0]['issue'],'2026345')
        self.assertEqual(len(set(plans[0]['picks'])),5)
        self.assertTrue(all(len(code)==3 for code in plans[0]['picks']))
        self.assertEqual(plans[0]['mean'],'716')
        self.assertNotIn('win',plans[0])

if __name__=='__main__':
    unittest.main()
