# Tasks

Our lecturer sets a deliverable each week, **due every Wednesday**. This file lists the current week's tasks, each with the person who owns it; tick them off as they land. The newest week goes at the top.

**How Jira is organised (from 15 Nov):** Jira mirrors the GitHub epics. Each GitHub epic has a Jira epic (KAN-76 to KAN-81), and each GitHub feature has one Jira task named "… (GitHub #N)". Close both together. Deadlines are GitHub milestones ("Deliverable 18 Nov", "Deliverable 25 Nov") and Jira due dates.

**Progress reports:** every team member submits a progress report every two weeks, on a Thursday: **Thu 19 Nov**, Thu 3 Dec, and Thu 17 Dec (the last one). Jira KAN-114, KAN-115, KAN-116.

> **Requirements extended on 18 Nov (v3):** the lecturer's *ASA Smart LMS* brief adds to the Session 4 AI tasks (v2), which still stand: a student course chatbot over unit documents, and lecturer risk labels from our trained model (logistic regression, compared with a Decision Tree baseline and a small MLP), demonstrated with a five-student MAI600 class. See [requirements/v3.md](../requirements/v3.md) and [ai-features-plan.md](ai-features-plan.md). Owner: Amora. Progress checkpoint Wed 25 Nov; final demo and presentation Thu 3 Dec.

## Final demo: v3 AI features
Due **Wed 2 Dec** (moved from Thu 3 Dec). Built by Amora (PRs #167–#173); merged to `main`, deployed and seeded live on 30 Nov.

- [x] At-risk model: logistic regression, Decision Tree baseline and MLP compared; MLP chosen; evidence in `ml/at-risk/README.md` · #120 · KAN-83
- [x] Risk API and lecturer **Student support** page · #120
- [x] `test-student` role, demo-student sign-in and MAI600 seed script · #143 · KAN-117
- [x] Student course assistant: Qwen3.5-4B on Modal, sources, "I cannot confirm", and the conflict check (using the PDF's own late-penalty contradiction) · #123 · KAN-86
- [x] Merge to `main` and deploy (KAN-72), seed the live MAI600 class (Amora, 30 Nov)
- [ ] Rehearse both demos on the live site (Amora)
- [ ] Presentation and progress report 2 (everyone speaks)

**Epics 1–5 finished (30 Nov):** Dipesh built every remaining screen: pages, files, rubrics, short-answer marking, discussions, inbox, calendar, notifications and profile (PR #181). He also built the parts still unticked on closed features, such as course settings, CSV imports and late and missing reports (PR #186). Both are merged into `main`. **Not live yet:** they still need deploying (Amora, KAN-72). Left: check the CSV export in Google Sheets (#51, KAN-95), and Bishu's check of the new screens on the live site.

## Week 3 deliverable: AI at-risk prediction and quiz backend
Due **Wed 18 Nov**. New requirement from the client (Session 4): make the LMS smarter with AI. See [Epic 6 #118](https://github.com/Red-dish/PerceptionLMS/issues/118).

### Technical team
- [x] Explore the student dataset, AI Task 1, GitHub #119 (Amora) · KAN-82. Closed 19 Nov; the answers go in the ML evidence
- [ ] At-risk prediction, AI Task 2 and v3 Feature B (logistic regression vs a Decision Tree baseline and an MLP), GitHub #120 (Amora) · KAN-83. Moved to the 25 Nov checkpoint
  - Test the model (from the brief): run the program, check it trained, find the accuracy score, and test it on one new fictional student. Save the trained model
  - Answer: 1. the algorithm's name; 2. what training a model means; 3. training data vs testing data; 4. the accuracy achieved
  - Expected outcome: a trained, saved model, and we can explain what it predicts and how its accuracy was measured
- [x] Quiz builder backend, GitHub #47, handed over to Dipesh and Bishu (Roshan, PR #129, merged 16 Nov) · KAN-92
- [x] Quiz taking and auto-grading backend, GitHub #48, handed over to Dipesh and Bishu (Roshan, PR #130, merged 16 Nov; 61 tests pass) · KAN-93
- [x] Deploy the coursework and quiz API: gradebook, CSV, files and late work (PR #85) and quizzes (PRs #129, #130) (Amora, live 30 Nov) · KAN-72

### Business team
- [x] AI requirement analysis: user stories and acceptance criteria for the AI features, GitHub #121 (Apeksha, PR #135) · KAN-84
- [x] Ethics and privacy note for AI at-risk prediction, in `docs/Compliance/ai-ethics-and-privacy.md`, GitHub #122 (Nancy, PR #139, merged 18 Nov) · KAN-85
- [x] Compliance docs: privacy policy and terms, copyright, DPIA, data retention, now in `docs/Compliance/` (Yogesh) · KAN-33 to KAN-36
- [x] WCAG 2.2 accessibility audit, in `docs/Compliance/accessibility-audit.md`, GitHub #102 (Yogesh, PR #131, merged 16 Nov). Its findings go to Dipesh and Bishu · KAN-37
- [x] DPIA system-design link fixed (Yogesh, PR #132) · KAN-35

### Everyone
- [ ] Progress report 1 by Thu 19 Nov (all seven) · KAN-114

## Week 4 deliverable: everything else on the epics
Due **Wed 25 Nov**. Milestone "Deliverable 25 Nov" on GitHub.

- Screens for the gradebook (#49), CSV export (#51), files (#37), quizzes (#47, #48) and everything below (Dipesh and Bishu). Quiz screens: Bishu's design is done, and Dipesh is wiring them to the API
- v3 checkpoint: logistic regression, Decision Tree and MLP trained, compared and saved, risk API (#120), MAI600 seed data (#143), chatbot provider chosen (#123) (Amora)
- Backend for pages (#36), rubrics (#45), discussions (#55), inbox (#56), calendar (#57) and notifications (#58) (Roshan)
- User profile and settings (#32) (Amora)
- Study recommendations (#124) are dropped: v3 doesn't include them. The course chatbot (#123) is v3 Feature A, due Wed 2 Dec (Amora)

## Week 2 deliverable: coursework API and grading view · KAN-68
Due Wed 11 Nov. Closed on 15 Nov.

### Technical team
- [x] Coursework backend: files, late and missing work, resubmissions and extensions, gradebook and CSV export, scheduled announcements, with 48 tests passing (Roshan, PR #85) · KAN-69
- [x] Lecturer grading view screens, GitHub #44 (Dipesh, PR #97) · KAN-70
- [x] Merge the grading view PR into `frontend` (merged by Amora; assigned to Bishu) · KAN-71
- Deploy the coursework API (Amora) · KAN-72: moved to Week 3
- Backend split (Amora KAN-73, Roshan KAN-75): replaced on 15 Nov by one Jira task per GitHub feature
- [x] Docs: who built what, the frontend handover, and the new roles (Amora) · KAN-74
- [x] Visual design: colours, type, layout, and designs for new screens (Bishu; marked Done in Jira) · KAN-65

### Business team
- [x] Design review for the three roles (Apeksha; marked Done in Jira) · KAN-66

## Week 1 deliverable: sign-in, roles and dashboard · KAN-54
Due Fri 6 Nov. A working dashboard, three access roles (student, staff, admin) and a sign-in page, plus the team presentation.

### Technical team
The name in brackets is who did the work. Where that's different from who it was assigned to, the assignee follows.

- [x] Deploy the backend to AWS Lambda and DynamoDB (Amora; assigned to Roshan and Amora) · KAN-55
- [x] Sign in with Google and user roles: student, staff, admin (Amora) · KAN-41
- [x] Set up the React app, which the two pages below are built on (Amora; assigned to Dipesh) · KAN-64
- [x] Build the sign-in page, which sends each role to its dashboard (Amora; assigned to Dipesh and Bishu) · KAN-57
- [x] Point our domain name at the app (Amora; assigned to Dipesh and Amora) · KAN-56
- [x] Dashboard, frontend, for each role, with live data (Amora; assigned to Bishu) · KAN-58
- Shared layout and visual design (Bishu) · KAN-65: moved to Week 2. Amora built the shared navigation and phone layout; the final design hasn't started

### Business team
- [x] Set up the shared presentation deck, with empty "Technical description" slides (Nancy) · KAN-59
- [x] Slides: business analysis and the future of the product (Apeksha) · KAN-60
- [x] Slides: marketing and sales (Nancy) · KAN-61
- [x] Slides: stakeholder and competitor analysis (Yoodem) · KAN-62
- Design review for the three roles (Apeksha) · KAN-66: moved to Week 2

### Everyone
- [ ] Submit your individual report on Canvas under Session 2 by Sun 8 Nov, then comment "Submitted" on the Jira task (all seven) · KAN-67

## Later (not in the MVP)
- Attendance tracking
- Calendar and timetable
- Departments, Super Admin role and audit log
- Notifications and reminders
- Online quizzes
- Reporting and learning analytics
- Discussion forums
- Single sign-on with college accounts
- Canvas data migration
