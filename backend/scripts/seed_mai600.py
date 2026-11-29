"""Seed the v3 demo class: MAI600 with the five fictional students from the lecturer's brief.

Creates (or reuses, so it is safe to run again):
- the MAI600 course, with the given Google lecturer enrolled as its lecturer;
- five test-student accounts (no Google; they sign in from the demo picker when DEMO_MODE is on);
- Quiz 1 and Quiz 2 with the brief's marks, released to each student;
- each student's activity record: attendance, missed work and weekly logins (from the brief);
- the MAI600 knowledge document as a course file, prepared for the course assistant.

No risk label is stored or set here: labels only ever come from the saved model at request time.

It runs the API in-process against whatever AWS the environment points at:
    local:  uv run --env-file .env python scripts/seed_mai600.py --admin-email you@x --lecturer-email lect@x
    live:   set TABLE_NAME, BUCKET_NAME, AWS credentials and region for the deployed stack, then the same
            command. Both emails must already be users (sign in once / add them on the Users page).
"""

import argparse
import os
import sys
from pathlib import Path

os.environ.setdefault("GOOGLE_CLIENT_ID", "seed-script")
os.environ.setdefault("JWT_SECRET", "seed-script-only-token-signing-secret-0123456789")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app.auth import issue_token  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.main import app  # noqa: E402
from app.storage import s3  # noqa: E402

KNOWLEDGE_PDF = Path(__file__).resolve().parents[2] / "ml" / "knowledge" / "MAI600_knowledge.pdf"
COURSE = {"code": "MAI600", "title": "Advanced Machine and Deep Learning Applications", "term": "Term 4 2026"}

# The five fictional students exactly as the brief gives them.
STUDENTS = [
    ("Emma Park", "emma.park@example.com", 96, 88, 92, 0, 10),
    ("Arjun Patel", "arjun.patel@example.com", 58, 42, 36, 2, 1),
    ("Mia Nguyen", "mia.nguyen@example.com", 87, 76, 80, 0, 7),
    ("Daniel Okafor", "daniel.okafor@example.com", 61, 47, 51, 1, 2),
    ("Sofia Garcia", "sofia.garcia@example.com", 93, 82, 88, 0, 8),
]
QUIZZES = [("Quiz 1", "2026-11-12T13:00:00+00:00"), ("Quiz 2", "2026-11-26T13:00:00+00:00")]


def ok(response, what):
    if response.status_code >= 400:
        sys.exit(f"{what} failed: {response.status_code} {response.text}")
    return response.json()


def user_or_exit(email: str, roles: tuple[str, ...]) -> dict:
    user = db.find_user_by_email(email)
    if user is None or user["role"] not in roles:
        sys.exit(f"{email} must already be a user with role {' or '.join(roles)}. Add them on the Users page first.")
    return user


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--admin-email", required=True)
    parser.add_argument("--lecturer-email", required=True)
    args = parser.parse_args()

    client = TestClient(app)
    admin = {"Authorization": f"Bearer {issue_token(user_or_exit(args.admin_email, ('admin',)))}"}
    lecturer_user = user_or_exit(args.lecturer_email, ("lecturer",))
    lecturer = {"Authorization": f"Bearer {issue_token(lecturer_user)}"}

    course = next((c for c in db.query(db.ORG, "COURSE#") if c["code"] == COURSE["code"]), None)
    course = db.strip_keys(course) if course else ok(client.post("/admin/courses", json=COURSE, headers=admin), "Create course")
    cid = course["id"]
    ok(client.put(f"/admin/courses/{cid}/members/{lecturer_user['id']}", json={"role": "lecturer"}, headers=admin), "Enrol lecturer")
    print(f"Course {COURSE['code']} ({cid}), lecturer {lecturer_user['email']}")

    existing = {a["title"]: a for a in ok(client.get(f"/courses/{cid}/assignments", headers=lecturer), "List assignments")}
    quiz_ids = []
    for title, due in QUIZZES:
        quiz = existing.get(title) or ok(client.post(
            f"/courses/{cid}/assignments",
            json={"kind": "quiz", "title": title, "due_at": due, "max_mark": 100, "weight": 10, "instructions": "Demo quiz (fictional marks)."},
            headers=lecturer,
        ), f"Create {title}")
        quiz_ids.append(quiz["id"])

    for name, email, attendance, quiz_1, quiz_2, missed, logins in STUDENTS:
        user = db.find_user_by_email(email) or ok(
            client.post("/admin/users", json={"email": email, "name": name, "role": "test-student"}, headers=admin), f"Create {name}"
        )
        ok(client.put(f"/admin/courses/{cid}/members/{user['id']}", json={"role": "student"}, headers=admin), f"Enrol {name}")
        for quiz_id, (title, due), mark in zip(quiz_ids, QUIZZES, (quiz_1, quiz_2), strict=True):
            # The brief gives the marks directly, so they are recorded like a marked quiz attempt.
            db.put(
                db.submission_key(quiz_id, user["id"]),
                {
                    "assignment_id": quiz_id, "course_id": cid, "student_id": user["id"], "student_name": name,
                    "text": None, "file_name": None, "content_type": None, "s3_key": None,
                    "submitted_at": due, "late": False, "days_late": 0, "attempt": 1,
                    "mark": mark, "feedback": None, "released": True, "graded_at": db.now_iso(), "history": [],
                },
                gsi1=(f"USER#{user['id']}", f"SUBMISSION#{quiz_id}"),
            )
        ok(client.put(
            f"/courses/{cid}/activity/{user['id']}",
            json={"attendance_pct": attendance, "missed_assignments": missed, "weekly_logins": logins},
            headers=lecturer,
        ), f"Activity for {name}")
        print(f"  {name:<14} {email:<27} attendance {attendance}%, quizzes {quiz_1}/{quiz_2}, missed {missed}, logins {logins}")

    # The unit document, as a course file the assistant may answer from.
    modules = ok(client.get(f"/courses/{cid}", headers=lecturer), "Course detail")["modules"]
    module = next((m for m in modules if m["title"] == "Unit information"), None) or ok(
        client.post(f"/courses/{cid}/modules", json={"title": "Unit information", "published": True}, headers=lecturer), "Create module"
    )
    material = next((m for m in module.get("materials", []) if m["file_name"] == KNOWLEDGE_PDF.name), None)
    if material is None:
        created = ok(client.post(
            f"/courses/{cid}/modules/{module['id']}/materials",
            json={"title": "MAI600 unit outline and assessments", "file_name": KNOWLEDGE_PDF.name, "content_type": "application/pdf"},
            headers=lecturer,
        ), "Add knowledge document")
        material = created["material"]
    stored = db.get(db.material_key(cid, module["id"], material["id"]))
    s3().put_object(Bucket=get_settings().bucket_name, Key=stored["s3_key"], Body=KNOWLEDGE_PDF.read_bytes(), ContentType="application/pdf")
    chunks = ok(client.post(f"/courses/{cid}/modules/{module['id']}/materials/{material['id']}/ingest", headers=lecturer), "Ingest")
    print(f"Knowledge document uploaded and prepared for the assistant ({chunks['chunks']} chunks).")
    print("Done. Risk labels are computed by the saved model when the lecturer opens the class.")


if __name__ == "__main__":
    main()
