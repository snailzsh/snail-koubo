"""从仓库根目录运行 python3 -B tests/test_tail.py。"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] /
                       "skills/snail-koubo/engine/edit/skills/remotion-cut/scripts"))
from rc_cut import build_subs


def subtitle(start, end, segs):
    plan = [[dict(s=start, e=end, keep=True, show="好", mark="。")]]
    subs, _ = build_subs(plan, segs)
    return subs[0]


class SubtitleTailTests(unittest.TestCase):
    def test_short_last_word_stops_at_end(self):
        segs = [{"at": 0, "from": 0, "to": 30}]
        self.assertEqual(subtitle(0.9, 1, segs), [0.9, 1, "好"])

    def test_cut_uses_output_duration_at_millisecond_precision(self):
        segs = [{"at": 0, "from": 0, "to": 15}, {"at": 15, "from": 60, "to": 74}]
        self.assertEqual(subtitle(2.4, 2.46, segs), [0.9, 0.966, "好"])

    def test_preserve_minimum_and_longer_durations_when_space_allows(self):
        segs = [{"at": 0, "from": 0, "to": 30}]
        self.assertEqual(subtitle(0.1, 0.2, segs), [0.1, 0.4, "好"])
        self.assertEqual(subtitle(0.1, 0.9, segs), [0.1, 0.9, "好"])


if __name__ == "__main__":
    unittest.main()
