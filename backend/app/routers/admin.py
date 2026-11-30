import csv
import io

from fastapi import APIRouter, HTTPException, Response, status

from pydantic import BaseModel, Field, ValidationError

from app import db
from app.auth import AdminUser
from app.models import Course, CourseCreate, Member, MemberSet, User, UserCreate, UserUpdate

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[User])
def list_users(_: AdminUser):
    users = [db.strip_keys(item) for item in db.query(db.ORG, "USER#")]
    return sorted(users, key=lambda user: user["name"].lower())


@router.post("/users", response_model=User, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, _: AdminUser):
    if db.find_user_by_email(body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "A user with this email already exists")
    return db.create_user(email=body.email, name=body.name, role=body.role)


@router.patch("/users/{user_id}", response_model=User)
def update_user(user_id: str, body: UserUpdate, admin: AdminUser):
    user = db.get_user(user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    changes = body.model_dump(exclude_none=True)
    if user_id == admin["id"] and (changes.get("active") is False or changes.get("role", "admin") != "admin"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot remove your own admin access")
    if "name" in changes:
        changes["profile_custom_name"] = True
    return db.update_profile_fields(user_id, changes) if changes else user



@router.get("/courses", response_model=list[Course])
def list_courses(_: AdminUser):
    return sorted(db.query(db.ORG, "COURSE#"), key=lambda course: course["code"])


@router.post("/courses", response_model=Course, status_code=status.HTTP_201_CREATED)
def create_course(body: CourseCreate, _: AdminUser):
    code = body.code.strip().upper()
    if any(course["code"] == code for course in db.query(db.ORG, "COURSE#")):
        raise HTTPException(status.HTTP_409_CONFLICT, f"A course with code {code} already exists")
    course_id = db.new_id()
    course = {**body.model_dump(mode="json"), "id": course_id, "code": code, "created_at": db.now_iso()}
    return db.put(db.course_key(course_id), course)


@router.get("/courses/{course_id}/members", response_model=list[Member])
def list_members(course_id: str, _: AdminUser):
    if db.get(db.course_key(course_id)) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Course not found")
    return sorted(db.query(f"COURSE#{course_id}", "MEMBER#"), key=lambda member: member["name"].lower())


@router.put("/courses/{course_id}/members/{user_id}", response_model=Member)
def enrol(course_id: str, user_id: str, body: MemberSet, _: AdminUser):
    if db.get(db.course_key(course_id)) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Course not found")
    user = db.get_user(user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if not user["active"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This user is deactivated")
    if user["role"] == "test-student" and body.role != "student":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A test student can only be enrolled as a student")
    member = {
        "course_id": course_id,
        "user_id": user_id,
        "name": user["name"],
        "email": user["email"],
        "role": body.role,
    }
    return db.put(db.member_key(course_id, user_id), member, gsi1=(f"USER#{user_id}", f"COURSE#{course_id}"))


@router.delete("/courses/{course_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def unenrol(course_id: str, user_id: str, _: AdminUser):
    db.delete(db.member_key(course_id, user_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


class CsvImport(BaseModel):
    csv: str = Field(min_length=1, max_length=500_000)


def import_rows(content, headings, save):
    reader = csv.reader(io.StringIO(content.removeprefix("\ufeff"), newline=""), strict=True)
    try:
        header = [field.strip() for field in next(reader, [])]
        if len(set(header)) != len(header) or not set(headings).issubset(header):
            raise HTTPException(422, f"CSV must contain these unique headers: {', '.join(headings)}")
        rows = []
        while True:
            line = reader.line_num + 1
            row = next(reader, None)
            if row is None:
                break
            if not row or all(not field.strip() for field in row):
                continue
            if len(rows) >= 500:
                raise HTTPException(422, "Import up to 500 records at a time")
            rows.append((line, row))
    except csv.Error as problem:
        raise HTTPException(422, f"Invalid CSV near line {reader.line_num}: {problem}") from problem

    imported, failures = 0, []
    for line, row in rows:
        try:
            if len(row) != len(header):
                raise HTTPException(422, "The column count does not match the header")
            save(dict(zip(header, (value.strip() for value in row))))
            imported += 1
        except HTTPException as problem:
            if problem.status_code >= 500:
                raise
            failures.append({"line": line, "message": str(problem.detail)})
        except ValidationError as problem:
            failures.append({"line": line, "message": "; ".join(
                f"{'.'.join(map(str, item['loc']))}: {item['msg']}" for item in problem.errors()
            )})
    return {"imported": imported, "failures": failures}


@router.post("/users/import")
def import_users(body: CsvImport, admin: AdminUser):
    seen = set()

    def save(row):
        data = UserCreate(email=row["email"], name=row["name"], role=row.get("role") or "student")
        email = data.email.lower()
        if email in seen:
            raise HTTPException(409, "Repeated email in this file")
        create_user(data, admin)
        seen.add(email)

    return import_rows(body.csv, ("email", "name"), save)


@router.post("/courses/{course_id}/members/import")
def import_members(course_id: str, body: CsvImport, admin: AdminUser):
    if db.get(db.course_key(course_id)) is None:
        raise HTTPException(404, "Course not found")
    users = {person["email"]: person for person in list_users(admin)}

    def save(row):
        user = users.get(row["email"].lower())
        if not user or user["role"] == "admin":
            raise HTTPException(422, "Choose an existing non-admin user")
        enrol(course_id, user["id"], MemberSet(role=row.get("role") or "student"), admin)

    return import_rows(body.csv, ("email",), save)
