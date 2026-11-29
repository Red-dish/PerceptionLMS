"""v3 AI features: test-student demo sign-in, the at-risk model API and the course assistant."""

import json

import pytest

from app import chat, risk
from app.config import get_settings
from tests.helpers import google_token


@pytest.fixture
def demo_mode(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "true")
    get_settings.cache_clear()


def add_test_student(client, school, name="Emma Park", email="emma.park@example.com"):
    response = client.post(
        "/admin/users", json={"email": email, "name": name, "role": "test-student"}, headers=school.admin
    )
    assert response.status_code == 201, response.text
    user = response.json()
    enrolled = client.put(f"/admin/courses/{school.course_id}/members/{user['id']}", json={"role": "student"}, headers=school.admin)
    assert enrolled.status_code == 200, enrolled.text
    return user


# Demo sign-in
def test_demo_sign_in_is_off_by_default(client, school):
    user = add_test_student(client, school)
    assert client.get("/auth/demo-accounts").status_code == 404
    assert client.post("/auth/demo", json={"user_id": user["id"]}).status_code == 404


def test_test_students_sign_in_from_the_picker_in_demo_mode(client, school, demo_mode):
    user = add_test_student(client, school)
    accounts = client.get("/auth/demo-accounts").json()
    assert [a["email"] for a in accounts] == ["emma.park@example.com"]
    response = client.post("/auth/demo", json={"user_id": user["id"]})
    assert response.status_code == 200
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    assert client.get("/me", headers=headers).json()["role"] == "test-student"
    # Inside the course they are an ordinary student.
    assert client.get(f"/courses/{school.course_id}", headers=headers).json()["my_role"] == "student"


def test_only_test_students_can_use_demo_sign_in(client, school, demo_mode):
    student_id = school.student_id
    assert client.post("/auth/demo", json={"user_id": student_id}).status_code == 403
    assert client.post("/auth/demo", json={"user_id": "nobody"}).status_code == 403


def test_test_students_cannot_use_google_or_teach(client, school):
    user = add_test_student(client, school)
    google = client.post("/auth/google", json={"credential": google_token(user["email"])})
    assert google.status_code == 403
    teach = client.put(f"/admin/courses/{school.course_id}/members/{user['id']}", json={"role": "lecturer"}, headers=school.admin)
    assert teach.status_code == 400


# At-risk model
def add_quiz_mark(client, school, title, student_id, mark):
    quiz = client.post(
        f"/courses/{school.course_id}/assignments",
        json={"title": title, "kind": "quiz", "due_at": "2026-11-01T00:00:00+00:00", "max_mark": 100, "weight": 10},
        headers=school.lecturer,
    )
    assert quiz.status_code == 201, quiz.text
    quiz_id = quiz.json()["id"]
    from app import db

    db.put(db.submission_key(quiz_id, student_id), {"student_id": student_id, "assignment_id": quiz_id, "mark": mark, "released": True})
    return quiz_id


def set_activity(client, school, student_id, attendance, missed, logins):
    return client.put(
        f"/courses/{school.course_id}/activity/{student_id}",
        json={"attendance_pct": attendance, "missed_assignments": missed, "weekly_logins": logins},
        headers=school.lecturer,
    )


def test_risk_labels_come_from_the_saved_model(client, school):
    add_quiz_mark(client, school, "Quiz 1", school.student_id, 42)
    add_quiz_mark(client, school, "Quiz 2", school.student_id, 36)
    assert set_activity(client, school, school.student_id, 58, 2, 1).status_code == 200

    body = client.get(f"/courses/{school.course_id}/risk", headers=school.lecturer).json()
    row = body["students"][0]
    assert row["inputs"] == {"attendance_pct": 58, "quiz_average": 39.0, "missed_assignments": 2, "weekly_logins": 1}
    # Same answer as calling the saved model directly on the same inputs.
    assert row["probability"] == risk.score(row["inputs"])["probability"]
    assert row["label"] == ("Review recommended" if row["probability"] >= 0.5 else "Not flagged")
    assert row["model"]["name"] == risk.card()["model_name"]
    assert len(row["reasons"]) == 4

    detail = client.get(f"/courses/{school.course_id}/risk/{school.student_id}", headers=school.admin).json()
    assert detail["probability"] == row["probability"]


def test_students_without_inputs_are_not_scored(client, school):
    row = client.get(f"/courses/{school.course_id}/risk", headers=school.lecturer).json()["students"][0]
    assert row["label"] == "Not enough data"
    assert row["probability"] is None


def test_students_and_outsiders_cannot_see_risk(client, school):
    assert client.get(f"/courses/{school.course_id}/risk", headers=school.student).status_code == 403
    assert client.get(f"/courses/{school.course_id}/risk/{school.student_id}", headers=school.student).status_code == 403
    assert client.get(f"/courses/{school.course_id}/risk", headers=school.outsider).status_code == 404
    assert set_activity(client, school, school.student_id, 50, 1, 1).status_code == 200
    assert client.put(
        f"/courses/{school.course_id}/activity/{school.student_id}",
        json={"attendance_pct": 50, "missed_assignments": 1, "weekly_logins": 1},
        headers=school.student,
    ).status_code == 403


def test_activity_values_are_checked(client, school):
    assert set_activity(client, school, school.student_id, 120, 0, 1).status_code == 422
    assert set_activity(client, school, school.student_id, 90, -1, 1).status_code == 422


# Course assistant
NOTES = "MAI600 unit notes\nA3: Applied Deep Learning Project, due Week 6, Thursday 11:59pm.\nA3 is a group report of 3,000 words."


@pytest.fixture
def documents(school):
    chat.ingest(school.course_id, {"id": "mat1", "file_name": "MAI600_notes.txt"}, NOTES.encode())


@pytest.fixture
def fake_llm(monkeypatch):
    calls = []

    def reply_with(reply, *later):
        """The first call gets reply; later calls (the conflict check) get each of later in turn,
        or {"conflict": false} once they run out."""
        queue = [reply, *later]

        def fake(messages):
            calls.append(messages)
            next_reply = queue.pop(0) if queue else {"conflict": False}
            return next_reply if isinstance(next_reply, str) else json.dumps(next_reply)

        monkeypatch.setattr(chat, "ask_llm", fake)

    reply_with.calls = calls
    return reply_with


def ask(client, school, headers, question="When is A3 due?"):
    return client.post(f"/courses/{school.course_id}/chat", json={"question": question}, headers=headers)


def test_assistant_answers_with_a_checked_source(client, school, documents, fake_llm):
    fake_llm({
        "answer": "A3 is due Week 6, Thursday 11:59pm.",
        "sources": [{"document": "MAI600_notes.txt", "page": 1, "quote": "due Week 6, Thursday 11:59pm"}],
        "conflict": False,
        "can_confirm": True,
    })
    body = ask(client, school, school.student).json()
    assert body["can_confirm"] is True
    assert body["sources"][0]["document"] == "MAI600_notes.txt"


def test_invented_quotes_become_cannot_confirm(client, school, documents, fake_llm):
    fake_llm({
        "answer": "A3 is due on 5 December.",
        "sources": [{"document": "MAI600_notes.txt", "page": 1, "quote": "A3 is due on 5 December"}],
        "conflict": False,
        "can_confirm": True,
    })
    body = ask(client, school, school.student).json()
    assert body["can_confirm"] is False
    assert body["answer"] == chat.CANNOT_CONFIRM


def test_conflicts_are_passed_on(client, school, documents, fake_llm):
    fake_llm("<think>hmm</think>" + json.dumps({
        "answer": "The documents disagree. " + chat.CANVAS_NOTE,
        "sources": [{"document": "MAI600_notes.txt", "page": 1, "quote": "Week 6, Thursday"}],
        "conflict": True,
        "can_confirm": True,
    }))
    assert ask(client, school, school.student).json()["conflict"] is True


PENALTY_NOTES = (
    "Late submissions lose 5% for the first working day and then 10% for each working day.\n"
    "Any Late submission will be subject to a reduction of 5% per day of the total marks available."
)


@pytest.fixture
def penalty_documents(school):
    chat.ingest(school.course_id, {"id": "mat2", "file_name": "outline.txt"}, PENALTY_NOTES.encode())


def test_conflict_check_flags_a_contradiction_the_answer_missed(client, school, penalty_documents, fake_llm):
    fake_llm(
        {
            "answer": "The penalty is 5% per day.",
            "sources": [{"document": "outline.txt", "page": 1, "quote": "a reduction of 5% per day"}],
            "conflict": False,
            "can_confirm": True,
        },
        {"conflict": True, "document": "outline.txt", "page": 1,
         "quote": "lose 5% for the first working day and then 10% for each working day"},
    )
    body = ask(client, school, school.student, "What is the late submission penalty?").json()
    assert body["conflict"] is True
    assert chat.CANVAS_NOTE in body["answer"]
    assert len(body["sources"]) == 2
    assert len(fake_llm.calls) == 2


def test_conflict_check_ignores_invented_quotes(client, school, penalty_documents, fake_llm):
    fake_llm(
        {
            "answer": "The penalty is 5% per day.",
            "sources": [{"document": "outline.txt", "page": 1, "quote": "a reduction of 5% per day"}],
            "conflict": False,
            "can_confirm": True,
        },
        {"conflict": True, "document": "outline.txt", "page": 1, "quote": "late work loses 50% straight away"},
    )
    body = ask(client, school, school.student, "What is the late submission penalty?").json()
    assert body["conflict"] is False
    assert len(body["sources"]) == 1


def test_questions_outside_the_documents_are_not_sent(client, school, documents, fake_llm):
    fake_llm({"answer": "x", "sources": [], "can_confirm": True})
    body = ask(client, school, school.student, "Who won the football?").json()
    assert body["can_confirm"] is False
    assert fake_llm.calls == []


def test_prompt_holds_no_student_data(client, school, documents, fake_llm):
    set_activity(client, school, school.student_id, 58, 2, 1)
    fake_llm({"answer": "", "sources": [], "can_confirm": False})
    ask(client, school, school.student)
    prompt = json.dumps(fake_llm.calls[0])
    assert "Jordan" not in prompt and "jordan.lee" not in prompt and "attendance" not in prompt.lower()


def test_only_course_members_can_ask(client, school, documents, fake_llm):
    fake_llm({"answer": "", "sources": [], "can_confirm": False})
    assert ask(client, school, school.outsider).status_code == 404
    assert ask(client, school, school.lecturer).status_code == 200


def test_daily_question_limit(client, school, documents, fake_llm, monkeypatch):
    monkeypatch.setenv("CHAT_DAILY_LIMIT", "2")
    get_settings.cache_clear()
    fake_llm({"answer": "", "sources": [], "can_confirm": False})
    assert ask(client, school, school.student).status_code == 200
    assert ask(client, school, school.student).status_code == 200
    assert ask(client, school, school.student).status_code == 429


def test_pdf_pages_become_chunks(school):
    from pypdf import PdfWriter

    import io

    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    buffer = io.BytesIO()
    writer.write(buffer)
    pages = chat.extract_pages(buffer.getvalue(), "blank.pdf")
    assert pages == [(1, "")]
    assert chat.split_page("a\n" * 2000)  # long pages are split
    assert all(len(piece) <= chat.CHUNK_CHARS + 2 for piece in chat.split_page("word\n" * 1000))


def test_seed_creates_the_demo_class(client, monkeypatch):
    from scripts import seed_mai600
    from tests.helpers import ADMIN_EMAIL, sign_in

    admin = sign_in(client, ADMIN_EMAIL)
    client.post("/admin/users", json={"email": "lect@example.edu", "name": "Lecturer", "role": "lecturer"}, headers=admin)
    monkeypatch.setattr("sys.argv", ["seed", "--admin-email", ADMIN_EMAIL, "--lecturer-email", "lect@example.edu"])
    seed_mai600.main()
    seed_mai600.main()  # safe to run twice

    from app import db

    course = next(c for c in db.query(db.ORG, "COURSE#") if c["code"] == "MAI600")
    lecturer = sign_in(client, "lect@example.edu")
    rows = client.get(f"/courses/{course['id']}/risk", headers=lecturer).json()["students"]
    assert len(rows) == 5
    arjun = next(r for r in rows if r["name"] == "Arjun Patel")
    assert arjun["inputs"] == {"attendance_pct": 58, "quiz_average": 39.0, "missed_assignments": 2, "weekly_logins": 1}
    assert all(r["probability"] is not None for r in rows)
    assert len([a for a in client.get(f"/courses/{course['id']}/assignments", headers=lecturer).json() if a["kind"] == "quiz"]) == 2
    docs = client.get(f"/courses/{course['id']}/assistant/documents", headers=lecturer).json()
    assert docs[0]["document"] == "MAI600_knowledge.pdf" and docs[0]["chunks"] > 10
