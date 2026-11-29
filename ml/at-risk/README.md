# At-risk prediction (v3 Feature B)

This folder holds the ML evidence for the lecturer's at-risk indicator: the training code, test results, saved model and inference example. The LMS loads the saved model (`backend/app/ml/`) and scores students at request time. **No label is hard-coded or edited.**

Run it again from `backend/`, so the scikit-learn version matches the API:

```powershell
uv run --group ml python ../ml/at-risk/train.py
```

The script writes these files to `outputs/`:
- `results.json`: all metrics.
- `confusion_*.png`: one confusion matrix per model.
- `at_risk_model.joblib`: the chosen model.
- `model_card.json`: the model's details and metrics.
- `demo_predictions.json`: the five demo students' results.

It also copies the model and its card into `backend/app/ml/`.

## Dataset
`ml/dataset/students_demo.csv` is the lecturer's fictional dataset from Session 4:
- **400 students**, of whom **114 are at risk** (28.5%). No values are missing.
- **Columns:** `student_id`, `student_name`, `attendance_pct`, `quiz_average`, `missed_assignments`, `weekly_logins`, `days_since_login` and `at_risk` (the label: 1 = at risk).
- **Features used: 4.** They are `attendance_pct`, `quiz_average`, `missed_assignments` and `weekly_logins`.
  - The five demo students in the brief have no "days since last login", and making one up would be inventing data. So the model uses only the four inputs both sources share.
  - For the demo students, `quiz_average` is the mean of Quiz 1 and Quiz 2.

| Feature means | Not at risk | At risk |
|---|---|---|
| Attendance (%) | 79.7 | 67.5 |
| Quiz average (%) | 72.5 | 59.6 |
| Missed assignments | 1.0 | 1.6 |
| Weekly logins | 5.7 | 4.4 |

The two groups overlap a lot, so no model can separate them perfectly.

## Method
1. **Split:** a stratified 80/20 train/test split with seed 42, giving 320 training students (91 at risk) and 80 test students (23 at risk).
2. **Models:** three models on the same split:
   - **logistic regression**, our v2 model;
   - a **Decision Tree**, the brief's baseline;
   - a small **MLP neural network**, the deep-learning component.

   All three use **balanced class weights**, so the 28% at-risk minority counts as much as the rest.
3. **Tuning:** hyperparameters were tuned with **5-fold cross-validation on the training set only**, scored by F2, which favours recall.
4. **Choosing the model:** by **cross-validated at-risk recall**, because a missed student is worse than a false alarm. Ties would go to logistic regression.
5. **Testing:** the test set was used once, at the end.

## Results
These are test-set results on the 80 held-out students. The confusion matrices read [[TN, FP], [FN, TP]].

| Model | Settings | CV recall | Test accuracy | Test at-risk recall | Test precision | Confusion |
|---|---|---|---|---|---|---|
| Logistic regression | C = 0.1 | 0.714 | **77.5%** | **69.6%** | 59.3% | [[46, 11], [7, 16]] |
| Decision Tree (baseline) | depth 4, min leaf 5 | 0.637 | 65.0% | 60.9% | 42.4% | [[38, 19], [9, 14]] |
| **MLP (32, 16), chosen** | alpha 0.1 | **0.726** | 70.0% | 65.2% | 48.4% | [[41, 16], [8, 15]] |

**Chosen model: the MLP.** It had the highest at-risk recall in cross-validation on the training data, and we choose before looking at the test set.

On the test set, logistic regression did slightly better (16 of 23 at-risk students found, against 15). With only 23 at-risk test students that gap is one student. We report it as it came out rather than switch models after seeing test results, which would be choosing on the test set.

The Decision Tree baseline is clearly the weakest.

## Inference example: the five demo students
`train.py` reloads the saved `.joblib` and scores the brief's students. These are the results as produced, with no editing:

| Student | Attendance | Quiz avg | Missed | Logins | Probability | Label |
|---|---|---|---|---|---|---|
| Emma Park | 96 | 90.0 | 0 | 10 | 0.072 | Not flagged |
| Arjun Patel | 58 | 39.0 | 2 | 1 | 0.956 | Review recommended |
| Mia Nguyen | 87 | 78.0 | 0 | 7 | 0.149 | Not flagged |
| Daniel Okafor | 61 | 49.0 | 1 | 2 | 0.886 | Review recommended |
| Sofia Garcia | 93 | 85.0 | 0 | 8 | 0.110 | Not flagged |

The LMS gets the same numbers from `GET /courses/{id}/risk`. A test checks that the API and a direct call to the model agree.

## Session 4 questions
**Task 1**
1. **How many students?** 400.
2. **What do we know about each student?** An ID and name, attendance %, quiz average, missed assignments, weekly logins, days since last login, and whether they are at risk.
3. **Which column says a student is at risk?** `at_risk` (1 = at risk, 0 = not).
4. **How could the LMS use it?** Train a model on these records. Then score each student in a class from their LMS data, so the lecturer sees who may need a check-in. It works as a support prompt, never an automatic penalty.

**Task 2**
1. **Which algorithm?**
   - We compared logistic regression, a Decision Tree classifier (the suggested algorithm and our baseline) and an MLP neural network.
   - The deployed model is the MLP (`MLPClassifier`, two hidden layers of 32 and 16 neurons).
2. **What does training mean?** The algorithm adjusts its internal parameters so that its predictions on known examples match their labels as closely as possible:
   - tree splits for the Decision Tree;
   - weights for logistic regression and the MLP.
3. **Training data vs testing data:**
   - **Training data** (80%, 320 students) is what the model learns from.
   - **Testing data** (20%, 80 students) is kept aside and never seen during training or tuning. It measures how well the model works on new students.
4. **What accuracy?** On the test set:
   - the chosen MLP: **70.0%** accuracy, with 65.2% at-risk recall;
   - logistic regression: 77.5%;
   - the Decision Tree: 65.0%.

   Accuracy alone is misleading here, because predicting "not at risk" for everyone would already score 71%. That is why we report at-risk recall too.

## Limitations (for the lecturer)
- **False negatives.** About a third of at-risk test students were missed. One example is a student who attends and logs in but is quietly struggling: they show "Not flagged".
- **Small, fictional data.** The model was trained on 400 synthetic records, so it hasn't been validated on real ASA students.
- **Only four inputs.** It doesn't use days since last login, assignment quality, wellbeing or circumstances.
- **A prompt, not a verdict.** The lecturer should look at the student's work and talk to them before acting. Nothing notifies or penalises students automatically, and students can't see their own flag.
