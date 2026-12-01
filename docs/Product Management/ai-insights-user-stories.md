# AI & Insights: User Stories and Business Requirements

**Issue:** [#121](https://github.com/Red-dish/PerceptionLMS/issues/121) (KAN-84) · **Epic:** [#118 AI & Insights](https://github.com/Red-dish/PerceptionLMS/issues/118) (KAN-81)
**Covers:** [#120 At-risk prediction](https://github.com/Red-dish/PerceptionLMS/issues/120), [#123 Course chatbot](https://github.com/Red-dish/PerceptionLMS/issues/123), [#143 MAI600 demo class](https://github.com/Red-dish/PerceptionLMS/issues/143)
**Author:** Apeksha (Business Analyst) · **Reviewer:** Amora
**Version:** 2, updated 1 Dec 2026 for [requirements v3](../requirements/v3.md) (first version merged 17 Nov in PR #135, written for [v2](../requirements/v2.md))
**Status:** Draft for team review. **Build status (1 Dec):** #120, #123 and #143 are built and live (PRs #167 to #174). Where the build differs from or adds to a criterion, it is noted under that criterion.

This document sets the business requirements for the AI features in [requirements v2 and v3](../requirements/README.md). The user stories and acceptance criteria below are the "done" criteria for the backend and frontend work on #120, #123 and #143. Section 1 answers the Session 4 Task 1 dataset questions from the business side; those answers become part of the ML evidence. How the team will build it is in [ai-features-plan.md](../Product%20Build/ai-features-plan.md).

**What changed in version 2 (v3 brief, 18 Nov):**

| Change | Where |
|---|---|
| **Removed** study recommendations (#124, SR-01 to SR-05). v3 doesn't include them and #124 was closed on 19 Nov | Sections 3, 4, 5 and 6 |
| **Removed** the student nudge (AR-04): v3 says students are never notified automatically | Sections 3.1 and 4.1 |
| **Changed** the risk label from High / Medium / Low to the v3 wording, "Review recommended" or "Not flagged" | AR-01 |
| **Changed** model inputs from five measures to four: the demo students have no "days since login" | Sections 1 and 4.1 |
| **Added** chatbot source citation in detail, date conflicts and "I cannot confirm" (CB-03, CB-07, CB-08) | Sections 3.2 and 4.2 |
| **Added** the five-student MAI600 demo (DM-01 to DM-05) | Sections 3.3 and 4.3 |
| **Added** the risk-model comparison: logistic regression, Decision Tree and MLP (MC-01 to MC-05) | Sections 3.4 and 4.4 |
| **Updated** open questions for Doctor Mo: what v3 answers and what is still open, plus two new ones (A7, A8) | Section 7 |

---

## 1. Task 1: The student dataset from the business side

Source file: `ml/dataset/students_demo.csv` (fictional sample data from Doctor Mo). Under v3 these 400 records are **training data only**. The students scored live are the five MAI600 demo students (section 3.3).

### Q1. How many students are in the dataset?

**400 students**, one row each (IDs `S001` to `S400`). Every row is complete, with no blank values.

- **114 students (28.5%)** are marked at risk.
- **286 students (71.5%)** are not at risk.

### Q2. What information do we have about each student?

| Column | Meaning | Range in data | Where it comes from in our LMS | Model input? |
|---|---|---|---|---|
| `student_id` | Unique student ID | S001 to S400 | User record | No (identifier) |
| `student_name` | Name (anonymised, "Demo Student 001") | n/a | User record | No (identifier) |
| `attendance_pct` | Share of classes attended | 25% to 100% (average 76%) | Demo activity record (not tracked by the LMS, see A1) | Yes |
| `quiz_average` | Average quiz score | 18 to 100 (average 69) | Quizzes and gradebook (#48, #49): the mean of Quiz 1 and Quiz 2 for the demo | Yes |
| `missed_assignments` | Assignments not submitted | 0 to 5 (average 1.1) | Late and missing handling (#43) | Yes |
| `weekly_logins` | Logins per week | 0 to 13 (average 5.3) | Demo activity record | Yes |
| `days_since_login` | Days since last login | 0 to 14 (average 4.9) | Sign-in activity log | **No under v3**: the demo students have no value for it, and making one up would be inventing data |
| `at_risk` | Whether the student is at risk (1 = yes, 0 = no) | 0 or 1 | **What the model predicts** | Label |

How at-risk students differ from the rest (averages):

| Measure | At risk | Not at risk | What it tells us |
|---|---|---|---|
| Attendance | 67.5% | 79.7% | About 12 points lower |
| Quiz average | 59.6 | 72.5 | About 13 points lower |
| Missed assignments | 1.6 | 1.0 | More missed work |
| Weekly logins | 4.4 | 5.7 | Less engaged online |
| Days since last login | 5.7 | 4.6 | Away from the LMS for longer |

All five measures point the same way, so the data should be useful for predicting risk. Attendance and quiz scores show the biggest gaps. Dropping "days since login" costs little: the team's quick check on 18 Nov showed similar results with four inputs as with five ([ai-features-plan.md](../Product%20Build/ai-features-plan.md), section 2).

### Q3. Which column tells us whether a student is at risk?

**`at_risk`.** It is the label (target) the Machine Learning model learns to predict: `1` means at risk, `0` means not at risk. Four numeric columns are the inputs (features): attendance, quiz average, missed assignments and weekly logins. `student_id` and `student_name` identify the student and must **not** be used as inputs.

### Q4. How could we use this information in our Canvas-like system?

1. **Early warning for lecturers (#120).** Show each lecturer which students in their class may need support, and why, so they can step in weeks before a final grade is lost.
2. **Context for the course chatbot (#123).** The chatbot answers questions such as "When is A3 due?" from the unit's own documents.
3. **Reports for administrators and management (later).** At-risk numbers per course and over time, so the college can plan support services. Not part of the v3 demo.

What this means for the build:

- Quiz marks and missed work already exist in the LMS. **Attendance and weekly logins are not tracked yet**; for the demo they come from a pre-filled activity record, which the brief allows (A1).
- The data is fictional. Real student data falls under our [DPIA](../Compliance/dpia.md), [Privacy Policy](../Compliance/privacy-policy.md) and [AI ethics and privacy note](../Compliance/ai-ethics-and-privacy.md).

---

## 2. Roles

| Role | Demo account (v3) | What they want from AI |
|---|---|---|
| Student | One of five fictional students, for example `emma.park@example.com` | Quick, trustworthy answers about their unit, with the source |
| Lecturer | `mmotahar@asahe.edu.au` in the brief (demo identity, not a real ASA sign-in). The live MAI600 seed uses a team-owned lecturer account instead | Early sight of students who may need support, and why, without extra admin |
| Team lead / administrator | Local demo admin account | Connect the chatbot and ML model to the LMS, check both roles work, and keep AI use fair and safe |

---

## 3. User stories

Priority uses MoSCoW: **Must**, **Should**, **Could**, **Won't (this release)**. "Demo" marks the stories the live demo on Wed 2 Dec depends on.

### 3.1 At-risk alerts (#120)

| ID | User story | Priority |
|---|---|---|
| AR-01 | As a **lecturer**, I want to see which students in my class the model flags for review so that I can offer support early. | Must · Demo |
| AR-02 | As a **lecturer**, I want to see the inputs and reasons behind a student's flag so that I know what kind of support to give and can check the result myself. | Must · Demo |
| AR-03 | As a **lecturer**, I want to record that I have contacted a flagged student so that I can track follow-ups. | Could |
| AR-04 | ~~As a student, I want to be told kindly when my engagement drops.~~ **Removed in version 2:** v3 says students must never be notified automatically. | Won't |
| AR-05 | As an **administrator**, I want a summary of flagged students across all courses so that I can direct support services where they are needed. | Could |
| AR-06 | As an **administrator**, I want to switch at-risk alerts on or off per course so that we control how AI is used. | Could |
| AR-07 | As a **lecturer**, I want to be told what the model can get wrong so that I review each flag instead of acting on it automatically. | Must · Demo |

### 3.2 Course chatbot (#123)

| ID | User story | Priority |
|---|---|---|
| CB-01 | As a **student**, I want to ask a chatbot questions about my unit so that I get answers at any time without waiting for my lecturer. | Must · Demo |
| CB-02 | As a **student**, I want the chatbot to tell me assessment requirements and due dates (for example "When is A3 due?") so that I don't miss work. | Must · Demo |
| CB-03 | As a **student**, I want every answer to name the document and section it came from so that I can trust it and read more. | Must · Demo |
| CB-04 | As a **lecturer**, I want the chatbot to answer only from approved unit documents so that students don't get wrong or invented information. | Must · Demo |
| CB-05 | As a **lecturer**, I want to see the most common questions students ask so that I can improve my materials. | Could |
| CB-06 | As an **administrator**, I want to turn the chatbot on or off per course and review flagged answers so that it is used safely. | Could |
| CB-07 | As a **student**, I want the chatbot to tell me when two documents disagree about a date so that I check the official Canvas page instead of trusting the wrong one. | Must · Demo |
| CB-08 | As a **student**, I want the chatbot to say "I cannot confirm" when the documents don't answer my question so that I am never given a guess as fact. | Must · Demo |

### 3.3 MAI600 five-student demo (#143)

| ID | User story | Priority |
|---|---|---|
| DM-01 | As a **demo student**, I want to sign in with a fictional account and open MAI600 so that I can show my own quiz marks and assignments. | Must · Demo |
| DM-02 | As the **demo lecturer**, I want to sign in and open MAI600 so that I can see all five students with their activity data and risk indicators. | Must · Demo |
| DM-03 | As the **demo lecturer**, I want to open one student and see exactly which inputs went to the model so that I can explain the result. | Must · Demo |
| DM-04 | As the **team lead**, I want to show the saved model file or the raw API response so that the audience can see nothing is hard-coded. | Must · Demo |
| DM-05 | As a **team member**, I want the demo to use only fictional data so that no real student grades, records or passwords are exposed. | Must · Demo |

### 3.4 Risk-model comparison (#120)

| ID | User story | Priority |
|---|---|---|
| MC-01 | As the **team lead**, I want logistic regression, a Decision Tree baseline and a small MLP trained and tested on the same data so that we can compare them fairly. | Must |
| MC-02 | As the **team lead**, I want each model's test accuracy, at-risk recall, precision and confusion matrix reported so that we can choose with evidence. | Must |
| MC-03 | As a **lecturer**, I want the live model chosen on at-risk recall so that as few struggling students as possible are missed. | Must |
| MC-04 | As the **team lead**, I want the chosen model saved, reloaded and used by the API so that the demo scores come from the real model. | Must · Demo |
| MC-05 | As an **assessor**, I want to see the training code, the test results and one inference example so that I can check the ML work. | Must |

---

## 4. Acceptance criteria

Written as **Given / When / Then** so they can be tested directly. The usability test scenarios for these screens are in [usability-test-scenarios.md](usability-test-scenarios.md).

### 4.1 At-risk alerts

**AR-01 See flagged students**
- Given I am a lecturer on a course, when I open the course's **Student support** page, then each student row shows **"Review recommended"** or **"Not flagged"** from the trained model.
- The list shows the date the prediction was made and the model version.
- I only see students in courses I teach. A student or another lecturer cannot open this view or call the risk API (returns "not authorised").
- If the model has no inputs for a student (for example a new enrolment), the student shows "Not enough data", not "Not flagged".
- The flags are whatever the model returns. The UI never adds, removes or edits a flag.

**AR-02 Inputs and reasons**
- Given a student is listed, when I open their entry, then I see the four inputs sent to the model (attendance, quiz average, missed assignments, weekly logins) with the class average for each, in plain English (for example "Attendance 58%, class average 79%").
- I see the reasons for the result: the measures that pushed most towards "Review recommended".
- The screen states that the flag is a learning-support prompt, not proof that a student will fail.

**AR-03 Record follow-up** (Could)
- Given I am viewing a flagged student, when I mark "Contacted" and add an optional note, then the date and my name are saved and shown on the list.
- Notes are visible only to lecturers on that course and administrators.

**AR-05 Admin summary** (Could)
- Given I am an administrator, when I open the AI insights report, then I see the number and percentage of flagged students per course, and can export it as CSV.

**AR-06 Turn on or off** (Could)
- Given I am an administrator, when I switch at-risk alerts off for a course, then lecturers on that course no longer see the indicator and no new predictions are made for it.

**AR-07 Limitations**
- The at-risk screens include a short limitations note: the model can miss a struggling student (false negative) or flag one who is fine (false positive); it was trained on a small fictional dataset; and the threshold used.
- No flag triggers a notification, penalty, grade change or loss of access.

### 4.2 Course chatbot

**CB-01 Ask a question**
- Given I am a student enrolled in a course, when I type a question in the course chatbot, then I get an answer within 10 seconds.
- The chatbot only uses courses I am enrolled in.
- **As built:** the first question after a quiet period can take up to a minute while the model starts on Modal; later answers are faster. Warm the model before the demo.

**CB-02 Assessment requirements and due dates**
- Given the MAI600 unit documents are uploaded, the chatbot correctly answers the three questions the brief requires:
  1. "What is MAI600 about?"
  2. "What is required for A3?"
  3. "When is A3 due?"
- Due dates match the uploaded documents exactly. The chatbot never invents or estimates a date.

**CB-03 Source citation**
- Every answer based on course content names its source: the document title and, where the document has one, the section or page. For example: "Source: MAI600 Unit Guide, section 4 Assessment".
- The source names a document that really is uploaded to that course. An answer whose source can't be checked is replaced by "I cannot confirm" (CB-08).
- Where the LMS holds the document, the source links to it.

**CB-04 Approved documents only**
- The chatbot answers only from documents the lecturer has uploaded or approved for that course. It does not use general knowledge, unpublished content or other courses' content.
- No personal student records (names, grades, activity data) are ever sent to the chatbot or its AI provider.
- It refuses to write graded assessments for the student and reminds them of the academic integrity policy.
- **As built (1 Dec):** no explicit refusal for writing assessments was found in the assistant; to check in rehearsal (scenario C5) and add after the demo if missing.

**CB-05 Common questions** (Could)
- Given I am a lecturer, when I open chatbot insights, then I see the top 10 question topics for my course over the last 30 days, with no student names attached.

**CB-06 Admin control** (Could)
- Given I am an administrator, I can enable or disable the chatbot per course.
- Students can flag an answer as wrong or inappropriate, and flagged answers appear in an admin review list.

**CB-07 Conflicting documents**
- Given two uploaded documents, or two parts of one document, give different information about the same thing (for example the A3 due date), when I ask about it, then the chatbot says the documents disagree, shows both dates with their sources, and tells me to check the current official Canvas page.
- It does not pick one of the dates for me.
- **As built:** the demo uses the MAI600 PDF's own late-penalty contradiction (page 12 against page 15), shown in a "Conflicting sources" banner.

**CB-08 "I cannot confirm"**
- Given the documents don't contain the answer, when I ask, then the chatbot says it cannot confirm the answer from the unit documents and suggests asking my lecturer. It does not guess.

### 4.3 MAI600 five-student demo

The demo class is MAI600 with these five fictional students, with the values exactly as given in the [v3 brief](../requirements/v3.md):

| Student | Attendance | Quiz 1 / Quiz 2 | Quiz average (model input) | Missed work | Weekly logins |
|---|---|---|---|---|---|
| Emma Park | 96% | 88 / 92 | 90 | 0 | 10 |
| Arjun Patel | 58% | 42 / 36 | 39 | 2 | 1 |
| Mia Nguyen | 87% | 76 / 80 | 78 | 0 | 7 |
| Daniel Okafor | 61% | 47 / 51 | 49 | 1 | 2 |
| Sofia Garcia | 93% | 82 / 88 | 85 | 0 | 8 |

**DM-01 Student sign-in**
- Given I sign in as one of the five fictional students (from the "Demo students" list on the sign-in page, shown only while demo mode is on), when I open MAI600, then I see my Quiz 1 and Quiz 2 marks and my assignments, and nothing about any other student.
- I can open the course assistant from MAI600 (the **Assistant** tab).
- I never see a risk indicator, my own or anyone else's.

**DM-02 Lecturer class view**
- Given I sign in as the MAI600 demo lecturer, when I open MAI600, then I see all five students with attendance, quiz marks, missed work, weekly logins and a risk indicator.
- I see only the classes I am assigned to.

**DM-03 Inputs for one student**
- Given I open one student, then I see the exact four input values sent to the model, matching the table above, and the label and probability the model returned.

**DM-04 Proof the result is real**
- The team can show the saved model file and the raw API response for the class.
- Changing a student's input values (for example in a test environment) changes the model's output, which shows the result is not hard-coded.
- The number of students flagged is whatever the model returns. The brief expects about one or two; if the model flags none, or more, the team reports that honestly and explains it. Results are never changed to match expectations.
- **As built:** the saved model flags Arjun Patel (probability 0.956) and Daniel Okafor (0.886) for review; the other three are not flagged.

**DM-05 Fictional data only**
- Only the five fictional students and the demo lecturer are used. No real student grades, records or passwords. Team members' own test accounts may be used instead.

### 4.4 Risk-model comparison

**MC-01 Same data, three models**
- Logistic regression, a Decision Tree and a small MLP are trained on the same stratified train/test split of the 400 records, with a fixed random seed, using the same four inputs.

**MC-02 Results reported**
- For each model the team reports, on the test set only: accuracy, at-risk recall, at-risk precision and a confusion matrix, in one comparison table like this:

  | Model | Accuracy | At-risk recall | At-risk precision | Confusion matrix |
  |---|---|---|---|---|
  | Logistic regression (v2) | 77.5% | 69.6% | 59.3% | [[46, 11], [7, 16]] |
  | Decision Tree (baseline) | 65.0% | 60.9% | 42.4% | [[38, 19], [9, 14]] |
  | Small MLP (chosen) | 70.0% | 65.2% | 48.4% | [[41, 16], [8, 15]] |

  Results as built, on 80 held-out students (23 at risk), from [`ml/at-risk/README.md`](../../ml/at-risk/README.md). Matrices read [[TN, FP], [FN, TP]].

**MC-03 Choosing the model**
- The chosen model is the one with the best at-risk recall, with a written reason. If two tie, logistic regression is chosen because it is stable and easy to explain ([ai-features-plan.md](../Product%20Build/ai-features-plan.md)).
- Target: at-risk recall of **80% or more** and precision of **70% or more** on the test set. If no model reaches the target, the team reports the best result honestly and lists what it tried (class weighting, oversampling, threshold choice).
- **As built:** the MLP was chosen on cross-validated recall (0.726) before the test set was used. No model reached the target, which the team reports as a limitation. Logistic regression did one student better on the test set; the team kept the MLP rather than choose on test results.

**MC-04 Save, load and serve**
- The chosen model is saved to a file with a model card (inputs, metrics, threshold, date), reloaded, and used by the risk API to score the five demo students.

**MC-05 Evidence**
- The evidence pack contains the dataset description (section 1), the training code or notebook, the comparison table, the saved model and one inference example.

### 4.5 Rules that apply to all AI features

- **Privacy:** Students see only their own data. Lecturers see only their courses. All access follows existing role permissions (FR-07). Personal student records never go to a public chatbot.
- **Human in the loop:** AI output supports staff and students. It never changes grades, enrolments or records, and never notifies or penalises students automatically.
- **Honesty:** Predictions and chatbot answers are never invented, edited or hard-coded.
- **Transparency:** Every AI screen shows a short note that the content is AI-generated.
- **Accessibility:** All new screens meet WCAG 2.2 AA (NFR-05).
- **Fairness:** Personal characteristics (age, gender, ethnicity and similar) are never used as model inputs.

---

## 5. Success measures

How we will know each feature is working, for the demo on Wed 2 Dec and after launch.

| Feature | Measure | Target (demo) | Target (after launch) |
|---|---|---|---|
| At-risk alerts | At-risk recall on the test set | 80% or more | 80% or more |
| At-risk alerts | At-risk precision on the test set | 70% or more | 70% or more |
| At-risk alerts | Lecturer demo steps 1 to 6 work in the live app | All six | n/a |
| At-risk alerts | Lecturers who open the at-risk view each week | n/a | 60% of lecturers |
| At-risk alerts | Flagged students contacted within 7 days | n/a | 50% |
| Chatbot | The three required questions answered correctly, with a source | 3 of 3 | n/a |
| Chatbot | Questions not in the documents answered with "I cannot confirm" | 100% of test questions | 100% |
| Chatbot | A3 date conflict reported, not resolved by guessing | Yes | Yes |
| Chatbot | Answers with a source | 100% of content answers | 100% |
| Chatbot | Answer time | Under 10 seconds | Under 5 seconds |
| Chatbot | Answers rated helpful by students | n/a | 75% helpful |
| Demo | Student demo steps 1 to 4 work in the live app | All four | n/a |

Why recall comes first for at-risk alerts: missing a struggling student costs more than a lecturer checking on a student who turns out to be fine.

---

## 6. How the stories map to the build

| Issue | Stories | Backend needs | Frontend needs |
|---|---|---|---|
| [#120](https://github.com/Red-dish/PerceptionLMS/issues/120) At-risk prediction | AR-01, AR-02, AR-07, MC-01 to MC-05 (AR-03, AR-05, AR-06 later) | Training script comparing three models; saved model and model card; risk API per course and student with inputs, label, probability and reasons; lecturer and admin only | Risk column in the lecturer class list; student detail with inputs and reasons; limitations note |
| [#123](https://github.com/Red-dish/PerceptionLMS/issues/123) Course chatbot | CB-01 to CB-04, CB-07, CB-08 (CB-05, CB-06 later) | Text extraction from uploaded unit documents; chat API limited to the course's approved documents; answer with sources, conflict and "cannot confirm" fields; rate limit | Chat panel in the course; source shown under each answer; clear conflict and "cannot confirm" messages |
| [#143](https://github.com/Red-dish/PerceptionLMS/issues/143) MAI600 demo class | DM-01 to DM-05 | Demo sign-in; seed script for MAI600 (lecturer, five students, Quiz 1 and Quiz 2 marks, activity data, unit documents) | Student and lecturer sign-in for the demo accounts |
| ~~[#124](https://github.com/Red-dish/PerceptionLMS/issues/124) Study recommendations~~ | Removed in version 2 | n/a | n/a |

**Build status (1 Dec):** #120, #143 and #123 are closed and live. Design polish of the assistant and demo sign-in is #176.

---

## 7. Assumptions and open questions for Doctor Mo

Status as of 1 Dec. v3 answers some of the original questions; the rest are still open.

| ID | Question | Why it matters | Status |
|---|---|---|---|
| A1 | Will attendance be recorded in the LMS, imported from another system, or left out? | It is one of the strongest predictors, but the LMS doesn't track it. | **Open for real use.** For the demo, v3 gives attendance values, so we pre-fill them |
| A2 | Should students ever see their own at-risk status? | Decides whether students get any AI risk message. | **Answered by v3: no.** Students are never notified automatically. AR-04 removed |
| A3 | How is "at risk" defined in the real data (fail, withdraw, below a grade)? | The model can only be as good as the label it learns from. | Open |
| A4 | Can we use real (anonymised) student data to train the model, and has consent been given? | Needed for the DPIA and privacy compliance. | **Answered for the demo: no**, fictional data only. Open for any real rollout |
| A5 | Which AI provider is approved for the chatbot, and can course content be sent to it? | Affects cost, privacy and data residency. | **Partly answered:** any tool is fine if the end requirements are met, and no personal student records go to a public bot. Still to confirm: can MAI600 unit documents be sent to a hosted AI service? |
| A6 | Who acts on an at-risk flag: the lecturer, student support, or both? | Decides who gets access to AR-01 and AR-05. | **Answered for the demo: the lecturer reviews.** Open for real rollout |
| A7 | Is it acceptable to train without "days since login", since the five demo students have no value for it? | Using it would mean inventing data for the demo students. | **New, open.** We assume yes and train on four inputs |
| A8 | Are the official MAI600 unit documents coming, beyond the brief's PDF? | The assistant answers only from what is uploaded. | **New, partly resolved:** the demo uses the MAI600 PDF and its own late-penalty contradiction for CB-07. Open for the official documents |

---

**Next step:** Amora to confirm the "As built" notes match the live demo. Apeksha to send the open questions (A1, A3, A5, A7, A8) to Doctor Mo.
