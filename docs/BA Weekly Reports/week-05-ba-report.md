# Business Analyst Weekly Report: Week 5

**Project week:** 5 (23–29 Nov 2026) · **Report date:** Tue 1 Dec 2026 (status checked 1 Dec)
**Prepared by:** Apeksha, Business Analyst
**Deliverable this week:** progress checkpoint and "everything else on the epics", due Wed 25 Nov (listed as the "Week 4 deliverable" in [tasks.md](../Product%20Build/tasks.md), which counts from 2 Nov). Next: **final demo, Wed 2 Dec** (moved from Thu 3 Dec), and progress report 2 on Thu 3 Dec

## 1. Summary

The week started behind and finished almost complete. On the 25 Nov checkpoint the backends for pages, files, rubrics and all four communication features merged, along with the quiz screens. But the screens for most features and all of the v3 AI work were still missing. Over the weekend the team caught up. Amora merged the v3 AI demo on 29 Nov: the risk-model comparison, the risk API, the lecturer **Student support** page, the student course assistant and the MAI600 demo sign-in (PRs #167 to #172). On 30 Nov, just after the week closed, Dipesh merged every remaining screen for Epics 1 to 5 (PRs #181 and #186), and the AI went live on perceptionlms.com.

As business analyst, I updated the AI user stories for requirements v3, wrote usability test scenarios for the quiz flow, gradebook, lecturer at-risk view and course assistant, and reviewed the quiz and gradebook screens against the user stories.

**Overall status:** Green for the demo, with two watch items: the live API is still an older build (KAN-72), and the demo hasn't been rehearsed on the live site yet.

## 2. My work this week

| Task | Ticket | Status | Notes |
|---|---|---|---|
| Update the AI user stories for requirements v3 | #121 · KAN-84 | Done, PR open | Removed study recommendations (#124) and the student nudge (v3 says students are never notified). Added chatbot source citation, date conflicts and "I cannot confirm" (CB-03, CB-07, CB-08), the five-student MAI600 demo (DM-01 to DM-05) and the logistic regression / Decision Tree / MLP comparison (MC-01 to MC-05), with the results as built |
| Usability test scenarios for the quiz flow, gradebook, lecturer at-risk view and course assistant | n/a | Done, PR open | `docs/Product Management/usability-test-scenarios.md`, with a results template. The demo scenarios double as the rehearsal checklist for 2 Dec |
| Review of the quiz and gradebook screens against the user stories | PRs #147, #160, #161 | Done | Still open from the review: multiple-choice questions don't say whether to pick one answer or several, and the quiz timer isn't announced to screen-reader users (see R3) |
| Open questions for Doctor Mo | #121 | Drafted | v3 answers A2, and A4 and A6 for the demo. Still open: A1, A3 and A5, plus A7 (training without "days since login") and A8 (unit documents; the team used the MAI600 PDF's own late-penalty contradiction for the conflict demo) |
| Group report section 2.3, Market and business analysis | A3 | Drafted 1 Dec | Market options, business case and cost against Canvas, stakeholders, and the AI user stories |
| Progress tracking across all epics | n/a | Ongoing | See section 3 |
| Progress report 2 | KAN-115 | Due Thu 3 Dec | |

## 3. Epic progress (as of 1 Dec)

Counts are closed feature issues against all feature issues in each epic. Epics 1 to 5 stay open until `dev` is merged into `main` and the current API is deployed, which is their "works end to end on the main branch" condition.

| Epic | Closed | Week 4 report (18 Nov) | Status |
|---|---|---|---|
| [#27](https://github.com/Red-dish/PerceptionLMS/issues/27) Identity, Roles & Administration | 5 of 5 | 4 of 5 | Profile (#32) built in PR #181. Waiting for the API deploy |
| [#33](https://github.com/Red-dish/PerceptionLMS/issues/33) Courses & Content | 6 of 6 | 4 of 6 | Pages and files: APIs 25 Nov, screens 30 Nov. Waiting for the API deploy |
| [#40](https://github.com/Red-dish/PerceptionLMS/issues/40) Assignments & Submissions | 5 of 5 | 4 of 5 | Rubrics: API 25 Nov (fix PR #165), screens 30 Nov. Waiting for the API deploy |
| [#46](https://github.com/Red-dish/PerceptionLMS/issues/46) Quizzes & Gradebook | 5 of 5 | 1 of 5 | Quiz screens 25 Nov; gradebook, CSV and short-answer marking 30 Nov. The CSV still needs checking in Google Sheets (KAN-95) |
| [#52](https://github.com/Red-dish/PerceptionLMS/issues/52) Communication & Dashboard | 6 of 6 | 2 of 6 | Backends 25 Nov (PR #148), screens 30 Nov. Waiting for the API deploy |
| [#118](https://github.com/Red-dish/PerceptionLMS/issues/118) AI & Insights | 7 of 8 | 1 of 6 | #120, #123 and #143 closed 30 Nov; #124 dropped by v3. Open: #176, Bishu's design polish of the assistant and demo sign-in, due 1 Dec. Closes after the demo |

**Total:** 34 of 35 features closed (97%), up from 16 of 33 (48%) in the Week 4 report.

## 4. Team progress this week

**Business team**
- Me (Business Analyst): AI user stories updated for v3, usability test scenarios, screen review and epic tracking. Details in section 2.
- Yogesh: security requirements update (PR #141, #150) still open, waiting for review since 19 Nov.

**Technical team**
- Amora: the v3 AI demo, merged 29 Nov and live 30 Nov. Three models were compared and the MLP chosen (`ml/at-risk/README.md`). The risk API and the Student support page show the model's inputs and label. The course assistant runs on Qwen3.5-4B via Modal, with quoted sources, conflict and "cannot confirm" states. Amora also built the MAI600 demo seed and sign-in, and merged and deployed `dev` to `main`.
- Roshan: pages (#36), page files (#37) and rubrics (#45) APIs merged 25 Nov.
- Dipesh: quiz screens (PR #147) and communication backends (PR #148) on 25 Nov; gradebook (PR #160), CSV export (PR #161) and attempt history (PR #159). After the week closed, every remaining screen for Epics 1 to 5 (PRs #181, #186, 30 Nov).
- Bishu: dashboard and navigation redesign (KAN-65, PR #158). Design polish of the assistant and demo sign-in (#176) due 1 Dec.

## 5. At-risk model results (from `ml/at-risk/README.md`)

| Model | Test accuracy | At-risk recall | Precision |
|---|---|---|---|
| Logistic regression (v2) | 77.5% | 69.6% | 59.3% |
| Decision Tree (baseline) | 65.0% | 60.9% | 42.4% |
| **MLP (chosen)** | 70.0% | 65.2% | 48.4% |

The MLP was chosen on cross-validated recall before the test set was used. All three fall short of the 80% recall and 70% precision targets in the AI user stories. The team reports this as it came out rather than tuning on the test set. It should be explained in the demo as a limitation. On the five demo students, the saved model flags **Arjun Patel** and **Daniel Okafor** for review, which matches the brief's "about one or two".

## 6. Risks, issues and open questions

| ID | Risk or issue | Impact | Owner | Action |
|---|---|---|---|---|
| R1 | The live API is an older build: the screens merged on 30 Nov are live, but routes such as file links and user import aren't, so some new screens fail (KAN-72) | Parts of the LMS fail in front of the lecturer | Amora | Redeploy the API from `main` before the demo; avoid those screens if it isn't done |
| R2 | The demo hasn't been rehearsed on the live site, and the assistant's first answer can take up to a minute while the model starts | A slow or failed live demo | Amora, everyone | Rehearse 1 Dec using the demo scenarios; warm the model before presenting; practise as Mia or Sofia, not Emma (30 questions per account per day) |
| R3 | From my screen review: multiple-choice questions don't say whether to tick one answer or several, and the quiz timer isn't announced to screen-reader users | Wrong answers; WCAG 2.2.1 risk | Dipesh | Raise as follow-ups after the demo |
| R4 | At-risk recall (65%) is below the 80% target | The model misses about a third of at-risk test students | Amora | Present it honestly as a limitation; lecturers review rather than rely on the flag |
| R5 | Group report (A3) sections still to write: 2.3 (Apeksha), 6.2 (Nancy), 6.3 and 7.3 (Yogesh) | Report incomplete | Business team | 2.3 written 1 Dec |

**Open questions for Doctor Mo** (section 7 of the [AI requirements](../Product%20Management/ai-insights-user-stories.md)): A1 (attendance in a real rollout), A3 (definition of "at risk"), A5 (sending unit documents to an AI provider), A7 (training without "days since login") and A8 (official unit documents).

## 7. Decisions this week

- Study recommendations (#124) are out of scope, following v3. Their user stories are removed.
- The student nudge (AR-04) is removed: v3 says students are never notified automatically.
- The risk label uses the v3 wording, "Review recommended" or "Not flagged".
- The models train on four inputs; "days since login" is left out because the demo students have no value for it.
- The MLP is the live model, chosen on cross-validated at-risk recall (Amora, 29 Nov).
- The course assistant runs on an open-source model (Qwen3.5-4B) on Modal, which only costs money while it's in use.
- The final demo moved to Wed 2 Dec.

## 8. My plan for next week (30 Nov–6 Dec)

As business analyst, next week I will:

- Rehearse the demo with the team on the live site, using the demo scenarios (Q, R and C tasks) as the checklist.
- Present my part of the final demo and presentation on Wed 2 Dec.
- Run the quiz, gradebook and at-risk usability tests with classmates after the demo, and log findings as issues.
- Finish section 2.3 of the group report with Amora's feedback.
- Follow up Doctor Mo's answers and update the AI requirements.
- Submit progress report 2 (KAN-115) on Thu 3 Dec.
