from datetime import UTC, datetime, timedelta

from tests.helpers import google_token


def test_user_and_enrolment_import_report_failed_rows(client, school):
    csv = '\ufeffemail,name,role\nnew@example.edu,"New, Student",student\n\ninvalid,Invalid,student\nnew@example.edu,Duplicate,student\n'
    path = "/admin/users/import"
    assert client.post(path, headers=school.student, json={"csv": csv}).status_code == 403
    result = client.post(path, headers=school.admin, json={"csv": csv}).json()
    assert result["imported"] == 1
    assert [failure["line"] for failure in result["failures"]] == [4, 5]
    path = f"/admin/courses/{school.course_id}/members"
    result = client.post(f"{path}/import", headers=school.admin, json={
        "csv": "email,role\nnew@example.edu,student\nunknown@example.edu,lecturer\n",
    }).json()
    assert result["imported"] == 1
    assert result["failures"][0]["line"] == 3
    assert any(member["email"] == "new@example.edu" for member in client.get(path, headers=school.admin).json())


def test_course_settings_hide_unpublished_course_and_preserve_membership(client, school):
    base = f"/courses/{school.course_id}"
    original = client.get(base, headers=school.lecturer).json()["course"]
    settings = {
        **original, "title": "Updated course", "description": "Course introduction", "syllabus": "Weekly workshop",
        "home_view": "modules", "hidden_sections": ["files"], "published": False,
    }
    assert client.put(f"{base}/settings", headers=school.student, json=settings).status_code == 403
    updated = client.put(f"{base}/settings", headers=school.lecturer, json=settings)
    assert updated.status_code == 200, updated.text
    assert updated.json()["hidden_sections"] == ["files"]
    assert client.get(base, headers=school.student).status_code == 404
    assert client.get("/courses", headers=school.student).json() == []
    assert client.get(f"/inbox/courses/{school.course_id}/recipients", headers=school.student).status_code == 404
    assert client.put(f"{base}/settings", headers=school.admin, json={**settings, "published": True}).status_code == 200
    assert client.get(base, headers=school.student).json()["course"]["syllabus"] == "Weekly workshop"


def test_module_items_include_published_quizzes_and_keep_order(client, school):
    base = f"/courses/{school.course_id}"
    module = client.post(f"{base}/modules", headers=school.lecturer, json={"title": "Week one", "published": True}).json()
    page = client.post(f"{base}/pages", headers=school.lecturer, json={"title": "Notes", "module_id": module["id"], "published": True}).json()
    quiz_data = {"title": "Quiz", "kind": "quiz", "module_id": module["id"], "due_at": datetime.now(UTC).isoformat()}
    quiz = client.post(f"{base}/assignments", headers=school.lecturer, json=quiz_data).json()
    order = [f"work:{quiz['id']}", f"page:{page['id']}"]
    path = f"{base}/modules/{module['id']}/items/order"
    assert client.put(path, headers=school.lecturer, json={"item_ids": order[:1]}).status_code == 422
    assert client.put(path, headers=school.lecturer, json={"item_ids": order}).status_code == 204
    student_module = client.get(base, headers=school.student).json()["modules"][0]
    assert student_module["assignments"] == [{"id": quiz["id"], "kind": "quiz", "title": "Quiz", "published": True}]
    assert student_module["item_order"] == order
    assert client.patch(f"{base}/assignments/{quiz['id']}", headers=school.lecturer, json={"published": False}).status_code == 200
    module = client.get(base, headers=school.student).json()["modules"][0]
    assert module["assignments"] == []
    assert f"work:{quiz['id']}" not in module["item_order"]


def test_late_report_and_dashboard_queue_follow_submissions(client, school):
    base = f"/courses/{school.course_id}/assignments"
    due = (datetime.now(UTC) - timedelta(days=1)).isoformat()
    item = client.post(base, headers=school.lecturer, json={"title": "Late report", "due_at": due}).json()
    path = f"{base}/{item['id']}"
    assert client.get(f"{path}/submission-status", headers=school.student).status_code == 403
    report = client.get(f"{path}/submission-status", headers=school.lecturer).json()
    assert report[0]["status"] == "missing"
    submission = client.post(f"{path}/submission", headers=school.student, json={"text": "Submitted late"})
    assert submission.status_code == 201, submission.text
    report = client.get(f"{path}/submission-status", headers=school.lecturer).json()
    assert report[0]["status"] == "submitted" and report[0]["late"]
    queue = client.get("/me/dashboard", headers=school.lecturer).json()["grading_queue"]
    assert queue[0]["id"] == item["id"] and queue[0]["pending"] == 1
    assert client.get("/me/dashboard", headers=school.student).json()["grading_queue"] == []


def test_google_initializes_name_and_preserves_later_edits(client, school):
    created = client.post("/admin/users", headers=school.admin, json={
        "name": "Provisioned Name", "email": "google@example.edu",
    }).json()
    credential = google_token(created["email"], name="Google Name")
    login = client.post("/auth/google", json={"credential": credential}).json()
    assert login["user"]["name"] == "Google Name"
    headers = {"Authorization": f"Bearer {login['access_token']}"}
    assert client.patch("/me", headers=headers, json={"name": "Custom Name"}).status_code == 200
    login = client.post("/auth/google", json={"credential": credential}).json()
    assert login["user"]["name"] == "Custom Name"
