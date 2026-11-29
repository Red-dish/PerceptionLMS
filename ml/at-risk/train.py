"""v3 Feature B: train, compare and save the at-risk model.

Run from backend/ so the scikit-learn version matches the API image:

    uv run --group ml python ../ml/at-risk/train.py

Steps (each prints its results; everything is also written to ml/at-risk/outputs/):
1. Describe the dataset.
2. Stratified 80/20 train/test split, seed 42.
3. Three models on the same split: logistic regression (our v2 model), a Decision Tree
   baseline and a small MLP neural network. Classes are balanced with sample weights.
4. Hyperparameters and the model choice use 5-fold cross-validation on the TRAINING set
   only. The test set is used once, at the end, to report results.
5. Test accuracy, at-risk recall, precision and a confusion matrix for every model.
6. Save the chosen model and a model card, then copy both into backend/app/ml/.
7. Reload the saved file and score the five demo students from the brief, as produced.
"""

import hashlib
import json
import shutil
from datetime import date
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import clone
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    accuracy_score,
    confusion_matrix,
    fbeta_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier
from sklearn.utils.class_weight import compute_sample_weight

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
DATASET = REPO / "ml" / "dataset" / "students_demo.csv"
OUTPUTS = HERE / "outputs"
BACKEND_MODEL_DIR = REPO / "backend" / "app" / "ml"

# The demo students have no "days since login", so the model uses the 4 features both share.
FEATURES = ["attendance_pct", "quiz_average", "missed_assignments", "weekly_logins"]
TARGET = "at_risk"
SEED = 42
THRESHOLD = 0.5
MODEL_VERSION = "v3.0"

# The five fictional students from the brief. quiz_average is the mean of Quiz 1 and Quiz 2.
DEMO_STUDENTS = [
    {"name": "Emma Park", "attendance_pct": 96, "quiz_1": 88, "quiz_2": 92, "missed_assignments": 0, "weekly_logins": 10},
    {"name": "Arjun Patel", "attendance_pct": 58, "quiz_1": 42, "quiz_2": 36, "missed_assignments": 2, "weekly_logins": 1},
    {"name": "Mia Nguyen", "attendance_pct": 87, "quiz_1": 76, "quiz_2": 80, "missed_assignments": 0, "weekly_logins": 7},
    {"name": "Daniel Okafor", "attendance_pct": 61, "quiz_1": 47, "quiz_2": 51, "missed_assignments": 1, "weekly_logins": 2},
    {"name": "Sofia Garcia", "attendance_pct": 93, "quiz_1": 82, "quiz_2": 88, "missed_assignments": 0, "weekly_logins": 8},
]


def candidates() -> dict[str, list[Pipeline]]:
    """Each model family with a small grid of settings, tuned by cross-validation."""
    lr = [
        Pipeline([("scale", StandardScaler()), ("model", LogisticRegression(C=c, max_iter=1000))])
        for c in (0.01, 0.1, 1.0, 10.0)
    ]
    tree = [
        Pipeline([("model", DecisionTreeClassifier(max_depth=d, min_samples_leaf=leaf, random_state=SEED))])
        for d in (2, 3, 4, 5, 6)
        for leaf in (1, 5, 10)
    ]
    mlp = [
        Pipeline([
            ("scale", StandardScaler()),
            ("model", MLPClassifier(hidden_layer_sizes=h, alpha=a, max_iter=2000, random_state=SEED)),
        ])
        for h in ((8,), (16, 8), (32, 16))
        for a in (1e-3, 1e-2, 1e-1)
    ]
    return {"Logistic regression": lr, "Decision Tree": tree, "MLP neural network": mlp}


def fit(pipeline: Pipeline, X: pd.DataFrame, y: pd.Series) -> Pipeline:
    """Fit with balanced sample weights, so the minority at-risk class counts as much as the rest."""
    model = clone(pipeline)
    model.fit(X, y, model__sample_weight=compute_sample_weight("balanced", y))
    return model


def predict(model: Pipeline, X: pd.DataFrame) -> np.ndarray:
    return (model.predict_proba(X)[:, 1] >= THRESHOLD).astype(int)


def cross_validate(pipeline: Pipeline, X: pd.DataFrame, y: pd.Series) -> dict:
    """5-fold CV on the training set only. Returns mean recall, precision, accuracy and F2."""
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    scores = {"recall": [], "precision": [], "accuracy": [], "f2": []}
    for train_idx, val_idx in folds.split(X, y):
        model = fit(pipeline, X.iloc[train_idx], y.iloc[train_idx])
        pred = predict(model, X.iloc[val_idx])
        truth = y.iloc[val_idx]
        scores["recall"].append(recall_score(truth, pred))
        scores["precision"].append(precision_score(truth, pred, zero_division=0))
        scores["accuracy"].append(accuracy_score(truth, pred))
        scores["f2"].append(fbeta_score(truth, pred, beta=2))
    return {name: float(np.mean(values)) for name, values in scores.items()}


def describe(students: pd.DataFrame) -> dict:
    at_risk = int(students[TARGET].sum())
    print(f"\n1. Dataset: {DATASET.name}, {len(students)} fictional students, {at_risk} at risk "
          f"({at_risk / len(students):.1%}). Missing values: {int(students.isna().sum().sum())}.")
    summary = students[FEATURES + ["days_since_login"]].describe().T[["mean", "std", "min", "max"]].round(1)
    print(summary.to_string())
    by_class = students.groupby(TARGET)[FEATURES].mean().round(1)
    print("\nFeature means by class (0 = not at risk, 1 = at risk):")
    print(by_class.to_string())
    return {
        "rows": len(students),
        "at_risk": at_risk,
        "not_at_risk": len(students) - at_risk,
        "columns": list(students.columns),
        "features_used": FEATURES,
        "feature_summary": summary.to_dict(orient="index"),
        "means_by_class": by_class.to_dict(orient="index"),
    }


def main() -> None:
    OUTPUTS.mkdir(exist_ok=True)
    students = pd.read_csv(DATASET)
    dataset_sha256 = hashlib.sha256(DATASET.read_bytes()).hexdigest()
    description = describe(students)

    X, y = students[FEATURES], students[TARGET]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=SEED)
    print(f"\n2. Split: {len(X_train)} training ({int(y_train.sum())} at risk), "
          f"{len(X_test)} testing ({int(y_test.sum())} at risk), seed {SEED}.")

    print("\n3-4. Tuning each model family by 5-fold CV on the training set (F2 score, which weighs recall).")
    results = {}
    for family, grid in candidates().items():
        scored = [(cross_validate(p, X_train, y_train), p) for p in grid]
        cv, best = max(scored, key=lambda item: item[0]["f2"])
        model = fit(best, X_train, y_train)
        pred = predict(model, X_test)
        matrix = confusion_matrix(y_test, pred, labels=[0, 1])
        results[family] = {
            "settings": {k: v for k, v in best.named_steps["model"].get_params().items()
                         if k in ("C", "max_depth", "min_samples_leaf", "hidden_layer_sizes", "alpha")},
            "cv": cv,
            "test": {
                "accuracy": float(accuracy_score(y_test, pred)),
                "recall_at_risk": float(recall_score(y_test, pred)),
                "precision_at_risk": float(precision_score(y_test, pred, zero_division=0)),
                "confusion_matrix": {"labels": ["not at risk", "at risk"], "rows_true_cols_predicted": matrix.tolist()},
            },
            "_model": model,
        }
        ConfusionMatrixDisplay(matrix, display_labels=["Not at risk", "At risk"]).plot(cmap="Blues", colorbar=False)
        plt.title(f"{family}: test set")
        plt.savefig(OUTPUTS / f"confusion_{family.split()[0].lower()}.png", dpi=120, bbox_inches="tight")
        plt.close()

    print("\n5. Results (CV on training data; test = the 80 held-out students):")
    print(f"{'Model':<22}{'CV recall':>10}{'CV prec.':>10}{'Test acc.':>11}{'Test recall':>13}{'Test prec.':>12}  Confusion [[TN FP] [FN TP]]")
    for family, r in results.items():
        t = r["test"]
        print(f"{family:<22}{r['cv']['recall']:>10.3f}{r['cv']['precision']:>10.3f}{t['accuracy']:>11.3f}"
              f"{t['recall_at_risk']:>13.3f}{t['precision_at_risk']:>12.3f}  {t['confusion_matrix']['rows_true_cols_predicted']}")

    # Choose on CV at-risk recall (training data only), never on the test set. Ties go to logistic regression.
    order = list(results)
    chosen = max(order, key=lambda f: (round(results[f]["cv"]["recall"], 3), f == "Logistic regression"))
    reason = (f"Highest at-risk recall in 5-fold cross-validation on the training set "
              f"({results[chosen]['cv']['recall']:.3f}); a missed student is worse than a false alarm.")
    print(f"\nChosen: {chosen}. {reason}")

    model = results[chosen]["_model"]
    model_path = OUTPUTS / "at_risk_model.joblib"
    joblib.dump(model, model_path)
    card = {
        "model_name": chosen,
        "model_version": MODEL_VERSION,
        "trained_on": str(date.today()),
        "sklearn_version": sklearn.__version__,
        "features": FEATURES,
        "threshold": THRESHOLD,
        "labels": {"1": "Review recommended", "0": "Not flagged"},
        "dataset": {"file": "ml/dataset/students_demo.csv", "sha256": dataset_sha256, "rows": len(students)},
        "split": {"test_size": 0.2, "stratified": True, "seed": SEED},
        "choice_reason": reason,
        "settings": results[chosen]["settings"],
        "cv": results[chosen]["cv"],
        "test": results[chosen]["test"],
        "training_means_by_class": {
            "at_risk": X_train[y_train == 1].mean().round(2).to_dict(),
            "not_at_risk": X_train[y_train == 0].mean().round(2).to_dict(),
        },
        "note": "A learning-support flag, not proof that a student will fail. Never use it to penalise or notify students.",
    }
    (OUTPUTS / "model_card.json").write_text(json.dumps(card, indent=2))
    (OUTPUTS / "results.json").write_text(json.dumps({
        "dataset": description,
        "models": {f: {k: v for k, v in r.items() if k != "_model"} for f, r in results.items()},
        "chosen": chosen,
        "choice_reason": reason,
    }, indent=2, default=float))

    BACKEND_MODEL_DIR.mkdir(exist_ok=True)
    shutil.copy(model_path, BACKEND_MODEL_DIR / "at_risk_model.joblib")
    shutil.copy(OUTPUTS / "model_card.json", BACKEND_MODEL_DIR / "model_card.json")
    print(f"6. Saved {model_path.relative_to(REPO)} and model_card.json; copied to {BACKEND_MODEL_DIR.relative_to(REPO)}.")

    # 7. Inference example: reload the saved file and score the brief's five students, as produced.
    reloaded = joblib.load(model_path)
    demo = pd.DataFrame([
        {**s, "quiz_average": (s["quiz_1"] + s["quiz_2"]) / 2} for s in DEMO_STUDENTS
    ])
    demo["probability"] = reloaded.predict_proba(demo[FEATURES])[:, 1].round(3)
    demo["label"] = np.where(demo["probability"] >= THRESHOLD, "Review recommended", "Not flagged")
    print("\n7. Reloaded the saved model and scored the five demo students (results as produced, not edited):")
    print(demo[["name", *FEATURES, "probability", "label"]].to_string(index=False))
    (OUTPUTS / "demo_predictions.json").write_text(
        demo[["name", *FEATURES, "probability", "label"]].to_json(orient="records", indent=2)
    )


if __name__ == "__main__":
    main()
