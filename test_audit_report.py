import json
from pathlib import Path
import sqlite3
import unittest

from audit_report import build_report


class AuditReportTest(unittest.TestCase):
    def setUp(self):
        path = Path(__file__).resolve().with_name("sample_snapshot.json")
        self.snapshot = json.loads(path.read_text(encoding="utf-8"))

    def test_sql_report_links_current_revision_and_most_recent_submission(self):
        report = build_report(self.snapshot)
        current = next(item for item in report["current_revisions"] if item["id"] == 2)
        self.assertEqual(current["revision"], 2)
        self.assertEqual(current["replaces_revision"], 1)
        self.assertNotIn(1, [item["id"] for item in report["current_revisions"]])
        self.assertEqual(report["audit_event_count"], 5)
        self.assertEqual(report["review_times"][0]["submitted_at"], "2026-01-12T03:03:00.000Z")
        self.assertEqual(report["review_times"][0]["review_seconds"], 60)

    def test_orphan_event_is_not_reported(self):
        self.snapshot["audit"][0]["id"] = 999
        with self.assertRaisesRegex(ValueError, "unknown revision"):
            build_report(self.snapshot)

    def test_rejects_a_second_active_revision_for_same_rule(self):
        self.snapshot["records"][0]["status"] = "active"
        with self.assertRaises(sqlite3.IntegrityError):
            build_report(self.snapshot)


if __name__ == "__main__":
    unittest.main()
