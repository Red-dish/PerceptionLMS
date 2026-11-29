"""Lecturer at-risk indicators and the activity data behind them. Lecturers and admins only."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app import coursework as cw
from app import db, risk
from app.access import require_teacher
from app.auth import CurrentUser

router = APIRouter(tags=["at-risk"])


class ActivitySet(BaseModel):
    attendance_pct: int = Field(ge=0, le=100)
    missed_assignments: int = Field(ge=0, le=50)
    weekly_logins: int = Field(ge=0, le=100)


@router.get("/courses/{course_id}/risk")
def course_risk(course_id: str, user: CurrentUser):
    """Every enrolled student's indicator from the saved model, with the exact inputs it used."""
    require_teacher(course_id, user)
    return {"model": risk.card(), "disclaimer": risk.DISCLAIMER, "students": risk.course_risk(course_id)}


@router.get("/courses/{course_id}/risk/{student_id}")
def student_risk(course_id: str, student_id: str, user: CurrentUser):
    require_teacher(course_id, user)
    student = cw.enrolled_student_or_404(course_id, student_id)
    return risk.student_risk(course_id, student, risk.quiz_averages(course_id).get(student_id))


@router.get("/courses/{course_id}/activity/{student_id}")
def get_activity(course_id: str, student_id: str, user: CurrentUser):
    require_teacher(course_id, user)
    cw.enrolled_student_or_404(course_id, student_id)
    return risk.activity(course_id, student_id)


@router.put("/courses/{course_id}/activity/{student_id}")
def set_activity(course_id: str, student_id: str, body: ActivitySet, user: CurrentUser):
    """Attendance, missed work and weekly logins, which the LMS doesn't track itself."""
    require_teacher(course_id, user)
    cw.enrolled_student_or_404(course_id, student_id)
    record = {
        "student_id": student_id,
        **body.model_dump(),
        "updated_at": db.now_iso(),
        "updated_by": user["id"],
    }
    return db.put(risk.activity_key(course_id, student_id), record)
