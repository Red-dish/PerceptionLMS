"""v3 Feature B: score students with the saved at-risk model.

The model is trained offline (ml/at-risk/train.py) and saved to app/ml/. This file loads
that saved file once and scores students with it, so every label comes from the model:
nothing here decides a label by rules.

Inputs come from the LMS:
- quiz_average: the mean percent of the course's marked quizzes (kind="quiz").
- attendance_pct, missed_assignments, weekly_logins: the student's activity record for
  the course, which the lecturer keeps (the LMS doesn't track these itself).

The flag is a learning-support prompt for the lecturer, not proof a student will fail.
It never notifies or penalises anyone.
"""

import json
import warnings
from functools import cache
from pathlib import Path

import joblib
import numpy as np

from app import coursework as cw
from app import db

MODEL_DIR = Path(__file__).resolve().parent / "ml"
ACTIVITY_FIELDS = ("attendance_pct", "missed_assignments", "weekly_logins")
DISCLAIMER = "A learning-support flag, not proof that a student will fail. Review it; don't act on it automatically."


def activity_key(course_id: str, student_id: str) -> tuple[str, str]:
    return f"COURSE#{course_id}", f"ACTIVITY#{student_id}"


@cache
def model():
    return joblib.load(MODEL_DIR / "at_risk_model.joblib")


@cache
def card() -> dict:
    return json.loads((MODEL_DIR / "model_card.json").read_text())


def quiz_averages(course_id: str) -> dict[str, dict]:
    """Per student: each marked quiz's percent and their mean."""
    quizzes = [a for a in cw.course_assignments(course_id) if a.get("kind") == "quiz"]
    per_student: dict[str, list[dict]] = {}
    for quiz in quizzes:
        submissions, _ = cw.assignment_records(quiz["id"])
        for student_id, submission in submissions.items():
            mark = cw.final_mark(quiz, submission)
            if mark is None or not int(quiz["max_mark"]):
                continue
            percent = round(mark / int(quiz["max_mark"]) * 100, 1)
            per_student.setdefault(student_id, []).append({"quiz": quiz["title"], "percent": percent})
    return {
        student_id: {"quizzes": marks, "average": round(sum(m["percent"] for m in marks) / len(marks), 1)}
        for student_id, marks in per_student.items()
    }


def activity(course_id: str, student_id: str) -> dict | None:
    item = db.get(activity_key(course_id, student_id))
    if item is None:
        return None
    record = db.strip_keys(item)
    return {**record, **{field: int(record[field]) for field in ACTIVITY_FIELDS}}


def reasons(inputs: dict) -> list[dict]:
    """Each input next to the training averages of at-risk and not-at-risk students,
    marking which group it is closer to. This explains the inputs; the label itself is the model's."""
    means = card()["training_means_by_class"]
    explained = []
    for feature in card()["features"]:
        value, risk, ok = inputs[feature], means["at_risk"][feature], means["not_at_risk"][feature]
        explained.append(
            {
                "feature": feature,
                "value": value,
                "at_risk_average": risk,
                "not_at_risk_average": ok,
                "closer_to": "at risk" if abs(value - risk) < abs(value - ok) else "not at risk",
            }
        )
    return explained


def score(inputs: dict) -> dict:
    """Run the saved model on one student's inputs."""
    info = card()
    # Columns in the model card's feature order. pandas isn't in the API image, so this is a plain
    # array; scikit-learn would only warn that it was trained with column names.
    row = np.array([[float(inputs[feature]) for feature in info["features"]]])
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", message="X does not have valid feature names")
        probability = float(model().predict_proba(row)[0, 1])
    flagged = probability >= info["threshold"]
    return {
        "label": info["labels"]["1" if flagged else "0"],
        "flagged": flagged,
        "probability": round(probability, 3),
    }


def student_risk(course_id: str, student: dict, quiz_info: dict | None) -> dict:
    record = activity(course_id, student["user_id"])
    row = {
        "student_id": student["user_id"],
        "name": student["name"],
        "email": student["email"],
        "quizzes": quiz_info["quizzes"] if quiz_info else [],
        "activity": record,
        "model": {"name": card()["model_name"], "version": card()["model_version"], "threshold": card()["threshold"]},
        "disclaimer": DISCLAIMER,
    }
    missing = [field for field in ACTIVITY_FIELDS if record is None] + ([] if quiz_info else ["quiz_average"])
    if missing:
        return {**row, "label": "Not enough data", "flagged": False, "probability": None,
                "inputs": None, "missing": missing, "reasons": []}
    inputs = {
        "attendance_pct": record["attendance_pct"],
        "quiz_average": quiz_info["average"],
        "missed_assignments": record["missed_assignments"],
        "weekly_logins": record["weekly_logins"],
    }
    return {**row, **score(inputs), "inputs": inputs, "missing": [], "reasons": reasons(inputs)}


def course_risk(course_id: str) -> list[dict]:
    averages = quiz_averages(course_id)
    return [student_risk(course_id, s, averages.get(s["user_id"])) for s in cw.course_students(course_id)]
