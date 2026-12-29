import unittest
from app.events import normalize_detection, build_event

class EventsTest(unittest.TestCase):
    def test_normalization_and_clamp(self):
        self.assertEqual(normalize_detection("car", .9, [-5, 20, 200, 90], 100, 100)["box"], [0, .2, 1, .9])
    def test_counts(self):
        d = normalize_detection("car", .8, [0, 0, 10, 10], 20, 20)
        event = build_event([d, d], "video", 20, 20, 12.345, "test")
        self.assertEqual(event["counts"], {"car": 2})
        self.assertEqual(event["count"], 2)
        self.assertEqual(event["latencyMs"], 12.35)
    def test_empty(self):
        self.assertEqual(build_event([], "image", 10, 10, 0, "test")["counts"], {})
    def test_invalid(self):
        with self.assertRaises(ValueError):
            normalize_detection("car", float("nan"), [0, 0, 1, 1], 20, 20)
