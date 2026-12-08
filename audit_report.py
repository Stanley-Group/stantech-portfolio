"""Analyze a StanTech rule snapshot in a disposable SQLite database."""

import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE revisions (
    id INTEGER PRIMARY KEY,
    lineage INTEGER NOT NULL REFERENCES revisions(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    title TEXT NOT NULL,
    source TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'superseded', 'draft', 'pending', 'returned')),
    replaces INTEGER REFERENCES revisions(id),
    UNIQUE (lineage, revision)
);
CREATE UNIQUE INDEX one_active_per_lineage ON revisions (lineage) WHERE status = 'active';
CREATE TABLE audit (
    id INTEGER PRIMARY KEY,
    revision_id INTEGER NOT NULL REFERENCES revisions(id),
    time TEXT NOT NULL CHECK (strftime('%s', time) IS NOT NULL),
    role TEXT NOT NULL CHECK (role IN ('editor', 'reviewer')),
    action TEXT NOT NULL CHECK (action IN ('create', 'revise', 'update', 'submit', 'return', 'publish')),
    detail TEXT NOT NULL
);
"""

CURRENT_REVISIONS = """
SELECT current.id, current.title, current.revision, current.source,
       previous.revision AS replaces_revision
FROM revisions AS current
LEFT JOIN revisions AS previous ON previous.id = current.replaces
WHERE current.status = 'active'
ORDER BY current.id
"""

REVIEW_TIMES = """
WITH submissions AS (
    SELECT revision_id, time, id FROM audit WHERE action = 'submit'
),
approvals AS (
    SELECT revision_id, time, id FROM audit WHERE action = 'publish'
)
SELECT r.id, r.title, r.revision, s.time AS submitted_at, a.time AS published_at,
       CAST(strftime('%s', a.time) AS INTEGER) - CAST(strftime('%s', s.time) AS INTEGER) AS review_seconds
FROM approvals AS a
JOIN revisions AS r ON r.id = a.revision_id
LEFT JOIN submissions AS s ON s.id = (
    SELECT MAX(prior.id) FROM submissions AS prior
    WHERE prior.revision_id = a.revision_id AND prior.id < a.id
)
ORDER BY a.id
"""


def build_report(snapshot):
    if not isinstance(snapshot, dict) or snapshot.get("version") != 1:
        raise ValueError("expected a version-1 StanTech snapshot")
    records, audit = snapshot.get("records"), snapshot.get("audit")
    if not isinstance(records, list) or not isinstance(audit, list):
        raise ValueError("expected records and audit lists")
    with closing(sqlite3.connect(":memory:")) as db, db:
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        db.execute("PRAGMA defer_foreign_keys = ON")
        db.executemany(
            "INSERT INTO revisions VALUES (:id, :lineage, :revision, :title, :source, :status, :replaces)",
            records,
        )
        db.executemany(
            "INSERT INTO audit(revision_id, time, role, action, detail) VALUES (:id, :time, :role, :action, :detail)",
            audit,
        )
        if db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("snapshot refers to an unknown revision")
        return {
            "revision_count": len(records),
            "audit_event_count": len(audit),
            "current_revisions": [dict(row) for row in db.execute(CURRENT_REVISIONS)],
            "review_times": [dict(row) for row in db.execute(REVIEW_TIMES)],
            "actions_by_role": [dict(row) for row in db.execute("""
                SELECT role, action, COUNT(*) AS count
                FROM audit
                GROUP BY role, action
                ORDER BY role, action
            """)],
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "json_snapshot", type=Path, nargs="?",
        default=Path(__file__).resolve().with_name("sample_snapshot.json"),
    )
    args = parser.parse_args()
    try:
        snapshot = json.loads(args.json_snapshot.read_text(encoding="utf-8"))
        print(json.dumps(build_report(snapshot), ensure_ascii=False, indent=2))
    except (ValueError, OSError, sqlite3.Error) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
