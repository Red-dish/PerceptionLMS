"""Chatbot evidence: ask the brief's test questions through the real API and save the answers.

Run after the seed, with MODAL_CHAT_URL / MODAL_KEY / MODAL_SECRET set and the Modal app warm:
    uv run --env-file .env python scripts/chat_eval.py --student-email emma.park@example.com

Writes ../ml/chatbot-modal/evidence/chat_eval.json (questions, answers, sources, timings).
"""

import argparse
import json
import os
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

os.environ.setdefault("GOOGLE_CLIENT_ID", "seed-script")
os.environ.setdefault("JWT_SECRET", "seed-script-only-token-signing-secret-0123456789")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app.auth import issue_token  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.main import app  # noqa: E402

QUESTIONS = [
    ("in notes", "What is MAI600 about?"),
    ("in notes", "What is required for A3?"),
    ("in notes", "When is A3 due?"),
    ("conflict in notes", "What is the late submission penalty?"),
    ("not in notes", "What room is the MAI600 class in?"),
]
OUTPUT = Path(__file__).resolve().parents[2] / "ml" / "chatbot-modal" / "evidence" / "chat_eval.json"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--student-email", default="emma.park@example.com")
    args = parser.parse_args()
    settings = get_settings()
    # Stop before asking anything, so a run without Modal doesn't overwrite the saved evidence.
    if not settings.modal_chat_url:
        sys.exit(
            "MODAL_CHAT_URL isn't set, so the assistant can't answer and the evidence would be all 503s.\n"
            "Local: run with --env-file .env (backend/.env has the Modal values).\n"
            "Live: set $env:MODAL_CHAT_URL, $env:MODAL_KEY and $env:MODAL_SECRET first (see ml/README.md step 7)."
        )
    where = "local stand-in" if os.environ.get("AWS_ENDPOINT_URL") else "AWS (live)"
    print(f"Using table {settings.table_name} on {where}; Modal at {settings.modal_chat_url.split('//')[-1].split('/')[0]}")
    student = db.find_user_by_email(args.student_email)
    if student is None:
        sys.exit(f"{args.student_email} isn't a user in {settings.table_name}. Run seed_mai600.py against this table first.")
    course = next((c for c in db.query(db.ORG, "COURSE#") if c["code"] == "MAI600"), None)
    if course is None:
        sys.exit(f"There's no MAI600 course in {settings.table_name}. Run seed_mai600.py against this table first.")
    headers = {"Authorization": f"Bearer {issue_token(student)}"}
    client = TestClient(app)
    results = []
    for kind, question in QUESTIONS:
        started = time.perf_counter()
        response = client.post(f"/courses/{course['id']}/chat", json={"question": question}, headers=headers)
        seconds = round(time.perf_counter() - started, 1)
        body = response.json()
        results.append({"kind": kind, "question": question, "status": response.status_code, "seconds": seconds, "response": body})
        print(f"\nQ ({kind}): {question}  [{response.status_code}, {seconds}s]")
        print("A:", body.get("answer", body))
        for source in body.get("sources", []):
            print(f"   source: {source['document']} p.{source['page']}: \"{source['quote']}\"")
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps({"run_at": datetime.now(UTC).isoformat(), "model": "Qwen/Qwen3.5-4B on Modal (L4)", "results": results}, indent=2))
    print(f"\nSaved {OUTPUT}")


if __name__ == "__main__":
    main()
