from botocore.exceptions import ClientError
from fastapi import APIRouter, HTTPException, status
from pydantic import ValidationError

from app import db
from app.auth import issue_token, verify_google_token
from app.config import get_settings
from app.models import DemoAccount, DemoLogin, GoogleLogin, ProfileUpdate, TokenResponse

router = APIRouter(prefix="/auth", tags=["sign-in"])


@router.post("/google", response_model=TokenResponse)
def sign_in_with_google(body: GoogleLogin):
    claims = verify_google_token(body.credential)
    email = claims["email"].lower()
    user = db.find_user_by_email(email)
    if user is None and email in get_settings().admin_emails:
        user = db.create_user(email=email, name=claims.get("name") or email, role="admin")
    if user is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Your account has not been set up yet. Ask an administrator to add you."
        )
    if user["role"] == "test-student":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Test student accounts sign in from the demo picker")
    if not user["active"]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account has been deactivated")
    google_name = str(claims.get("name") or "").strip()[:120] or None
    try:
        avatar = ProfileUpdate(name="Google", avatar_url=claims.get("picture")).model_dump(mode="json")["avatar_url"]
    except ValidationError:
        avatar = None
    defaults = {"google_name": google_name, "google_avatar_url": avatar}
    if google_name and not user.get("profile_custom_name") and not user.get("google_name_initialized"):
        try:
            user = db.update_profile_fields(
                user["id"], {**defaults, "name": google_name, "google_name_initialized": True}, initialize_name=True
            )
        except ClientError as error:
            if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
                raise
            user = db.get_user(user["id"])
    if any(user.get(key) != value for key, value in defaults.items()):
        user = db.update_profile_fields(user["id"], defaults)
    return {"access_token": issue_token(user), "user": user}


def _require_demo_mode() -> None:
    if not get_settings().demo_mode:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demo sign-in is turned off")


@router.get("/demo-accounts", response_model=list[DemoAccount])
def demo_accounts():
    """The fictional test students anyone can sign in as, only while DEMO_MODE is on."""
    _require_demo_mode()
    users = [db.strip_keys(item) for item in db.query(db.ORG, "USER#")]
    accounts = [user for user in users if user["role"] == "test-student" and user["active"]]
    return sorted(accounts, key=lambda user: user["name"].lower())


@router.post("/demo", response_model=TokenResponse)
def sign_in_as_demo_student(body: DemoLogin):
    """Sign in as a test student without a password. Only test students, only in demo mode."""
    _require_demo_mode()
    user = db.get_user(body.user_id)
    if user is None or user["role"] != "test-student" or not user["active"]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only active test student accounts can use demo sign-in")
    return {"access_token": issue_token(user), "user": user}
