from fastapi import APIRouter

from app import coursework as cw
from app import db, quizzes
from app.access import my_courses
from app.auth import CurrentUser
from app.models import Dashboard, Grade, ProfileUpdate, User
from app.routers.announcements import is_published, shown_at

router = APIRouter(prefix="/me", tags=["me"])


@router.get("", response_model=User)
def me(user: CurrentUser):
    return user


@router.patch("", response_model=User)
def update_profile(body: ProfileUpdate, user: CurrentUser):
    return db.update_profile_fields(user["id"], {**body.model_dump(mode="json"), "profile_custom_name": True})


@router.get("/dashboard", response_model=Dashboard)
def dashboard(user: CurrentUser):
    courses = my_courses(user)
    now = cw.now()
    upcoming, announcements, grading_queue = [], [], []
    for course in courses:
        partition = f"COURSE#{course['id']}"
        staff = course["my_role"] != "student"
        students = {student["user_id"] for student in cw.course_students(course["id"])} if staff else set()
        for assignment in db.query(partition, "ASSIGNMENT#"):
            if students:
                assignment_id = assignment["id"]
                records = db.query(f"ASSIGNMENT#{assignment_id}", "SUBMISSION#")
                pending = sum(
                    record["student_id"] in students and record.get("submitted_at") is not None
                    and record.get("mark") is None for record in records
                )
                if assignment.get("kind") == "quiz":
                    attempts = quizzes.attempts(assignment_id)
                    if attempts:
                        pending = sum(attempt["student_id"] in students and bool(attempt.get("needs_marking")) for attempt in attempts)
                if pending:
                    grading_queue.append({**assignment, "pending": pending})
            if cw.parse(assignment["due_at"]) < now:
                continue
            # Students don't see work that is unpublished or not open yet.
            if course["my_role"] == "student" and not cw.is_visible_to_students(assignment, now):
                continue
            upcoming.append(assignment)
        # Only announcements that have gone out; scheduled ones wait.
        announcements += [a for a in db.query(partition, "ANNOUNCEMENT#") if is_published(a)]
    upcoming.sort(key=lambda assignment: assignment["due_at"])
    announcements.sort(key=shown_at, reverse=True)
    grading_queue.sort(key=lambda assignment: assignment["due_at"])
    return {"courses": courses, "upcoming": upcoming[:10], "announcements": announcements[:5],
            "grading_queue": grading_queue[:10]}


@router.get("/grades", response_model=list[Grade])
def my_grades(user: CurrentUser):
    grades = []
    for submission in db.query(f"USER#{user['id']}", "SUBMISSION#", by_gsi1=True):
        if not submission.get("released"):
            continue
        assignment = db.get(db.assignment_key(submission["course_id"], submission["assignment_id"]))
        course = db.get(db.course_key(submission["course_id"]))
        if assignment is None or course is None or not course.get("published", True):
            continue
        grades.append(
            {
                "course_id": course["id"],
                "course_code": course["code"],
                "assignment_id": assignment["id"],
                "assignment_title": assignment["title"],
                "weight": assignment["weight"],
                "max_mark": assignment["max_mark"],
                "mark": submission["mark"],
                "final_mark": cw.final_mark(assignment, submission),
                "feedback": submission.get("feedback") or "",
                "rubric_assessment": submission.get("rubric_assessment"),
            }
        )
    return grades
