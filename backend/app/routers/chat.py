"""The course assistant: lecturers choose which files it may use; course members ask it questions."""

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app import chat, db
from app.access import course_role, require_teacher
from app.auth import CurrentUser
from app.config import get_settings
from app.storage import s3

router = APIRouter(prefix="/courses/{course_id}", tags=["assistant"])


class Question(BaseModel):
    question: str = Field(min_length=2, max_length=500)


@router.post("/modules/{module_id}/materials/{material_id}/ingest")
def use_for_assistant(course_id: str, module_id: str, material_id: str, user: CurrentUser):
    """Extract a course file's text so the assistant can answer from it."""
    require_teacher(course_id, user)
    material = db.get(db.material_key(course_id, module_id, material_id))
    if material is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    data = s3().get_object(Bucket=get_settings().bucket_name, Key=material["s3_key"])["Body"].read()
    return {"material_id": material_id, "chunks": chat.ingest(course_id, db.strip_keys(material), data)}


@router.get("/assistant/documents")
def assistant_documents(course_id: str, user: CurrentUser):
    """The documents the assistant answers from, so people can see its sources."""
    course_role(course_id, user)
    documents: dict[str, dict] = {}
    for chunk in chat.course_chunks(course_id):
        doc = documents.setdefault(chunk["material_id"], {"material_id": chunk["material_id"], "document": chunk["document"], "chunks": 0})
        doc["chunks"] += 1
    return list(documents.values())


@router.post("/chat")
def ask(course_id: str, body: Question, user: CurrentUser):
    """Answer a question from the course's approved documents only, citing them."""
    course_role(course_id, user)  # members only; others get 404
    chat.count_question(user["id"])
    course = db.strip_keys(db.get(db.course_key(course_id)))
    return chat.answer(course, body.question.strip())
