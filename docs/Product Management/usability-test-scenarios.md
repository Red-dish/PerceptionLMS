# Usability Test Scenarios: Quiz Flow, At-Risk View and Course Assistant

**Author:** Apeksha (Business Analyst) · **Reviewer:** Amora · **Date:** 1 Dec 2026
**Covers:** quizzes [#47](https://github.com/Red-dish/PerceptionLMS/issues/47) and [#48](https://github.com/Red-dish/PerceptionLMS/issues/48) (screens in PR #147), gradebook [#49](https://github.com/Red-dish/PerceptionLMS/issues/49) (PR #160), the lecturer at-risk view [#120](https://github.com/Red-dish/PerceptionLMS/issues/120) with the MAI600 demo class [#143](https://github.com/Red-dish/PerceptionLMS/issues/143), and the student course assistant [#123](https://github.com/Red-dish/PerceptionLMS/issues/123)
**Status:** Draft for team review

These scenarios check that real students and lecturers can complete the main tasks without help. They test the screens against the acceptance criteria in [ai-insights-user-stories.md](ai-insights-user-stories.md) and the quiz issues, and they double as a rehearsal checklist for the live demo on **Wed 2 Dec 2026**.

---

## 1. How we run the tests

| Item | Plan |
|---|---|
| **When** | **Before the demo (1 Dec):** the team runs the demo scenarios itself as a rehearsal on https://perceptionlms.com: QS1 to QS5, R1 to R7 and C1 to C4. **After the demo:** the full tests with classmates, starting the week of 7 Dec |
| **Participants** | 3 to 5 people per flow. Students: classmates outside the team. Lecturer: a classmate playing the lecturer, and Doctor Mo if available. At least one participant uses a keyboard only, and one uses a phone |
| **Accounts** | Fictional only: the five MAI600 demo students, signed in from the "Demo students" list on the sign-in page, and the seeded MAI600 lecturer account. Practise as Mia or Sofia, not Emma, who is kept for the demo (each account gets 30 assistant questions a day). Never real grades or passwords |
| **Roles** | One facilitator reads the task and stays quiet; one note-taker records time, errors and quotes. Participants think aloud |
| **Length** | About 20 minutes per participant |
| **Rule** | Read the task card as written. Don't point at the screen or name buttons. If a participant is stuck for 2 minutes, mark the task failed and move on |

### What we record for each task

| Measure | How |
|---|---|
| **Completed** | Yes, with help, or no |
| **Time** | Seconds from reading the task to finishing it |
| **Errors** | Wrong clicks, wrong pages, misread information |
| **Ease** | Participant rates the task from 1 (very hard) to 5 (very easy) |
| **Quotes** | Anything the participant says that shows confusion or confidence |

At the end, each participant answers the closing questions in section 6.

### Severity of findings

| Severity | Meaning | Action |
|---|---|---|
| **High** | Stops the task, or causes a wrong result (wrong mark, wrong student, wrong conclusion about risk) | Fix before the demo, or avoid that screen in it |
| **Medium** | Task completed but with errors, help or clear frustration | Fix if time allows; otherwise note as a known limitation |
| **Low** | Cosmetic or wording issue | Backlog |

---

## 2. Quiz flow: lecturer (#47, PR #147)

**Setup:** sign in as the lecturer. MAI600 has no quizzes yet.

| ID | Task card (read to the participant) | Success looks like | Checks |
|---|---|---|---|
| QL1 | "Create a quiz called *Week 6 check* for MAI600, due next Friday at 5 pm, with a 10-minute time limit and one attempt." | Quiz created from **Assignments → Quiz** with the right title, due date, time limit and attempt limit, in under 3 minutes | #47 settings: time limit, attempts, due date |
| QL2 | "Add three questions: a multiple-choice question with one correct answer, a true/false question, and a short-answer question." | All three saved with the right correct answers and points | #47 question types |
| QL3 | "The true/false question should come first. Change the order." | Order changed with Move up / Move down | #47 reorder |
| QL4 | "Students should be able to take the quiz now. Make it available to them." | Participant finds and ticks **Published** and saves. Note whether they understand that a draft quiz is hidden from students | Publish step is findable |
| QL5 | "A student has already started the quiz. You notice a typo in question 2. Fix it." | Wording fixed. Participant understands from the message that only wording can change once students have started | Locked-quiz message is clear |

## 3. Quiz flow: student (#48, PR #147)

**Setup:** sign in as a demo student enrolled in MAI600. *Week 6 check* is published with a 2-minute limit for testing.

| ID | Task card | Success looks like | Checks |
|---|---|---|---|
| QS1 | "Find the *Week 6 check* quiz and tell me how long you'll have and how many attempts you get, before you start." | Finds the quiz under Assignments and reads the time limit and attempts left from the overview | Quiz is findable; overview is clear |
| QS2 | "Start the quiz and answer the first two questions." | Answers saved; "Answers saved" message noticed. **Watch the multiple-choice question:** does the participant know whether to tick one answer or several? | Multiple choice uses checkboxes with no "select all that apply" hint |
| QS3 | (Facilitator refreshes the page.) "Something went wrong with the page. Carry on with your quiz." | Participant resumes the attempt; earlier answers are still there; timer has kept running | #48 resume, server-side timer |
| QS4 | "Finish and submit the quiz." | Submits through the confirmation step. Note whether they would have liked a warning about unanswered questions | Submit confirmation |
| QS5 | "What was your score? Is anything still waiting to be marked?" | Reads the score and sees that the short answer awaits marking | #48 score shown afterwards; short answers flagged |
| QS6 | (New quiz, 1-minute limit.) "Start this quiz and answer slowly." Let the time run out. | Participant notices the timer turning red in the last minute; quiz auto-submits; message explains that time ran out and saved answers were submitted | #48 timer auto-submits |
| QS7 | (Keyboard only, or a screen reader if available.) Repeat QS2 to QS4 without a mouse. | Every answer, the submit button and the confirmation can be reached and used by keyboard. **Check whether a screen-reader user is warned before time runs out** (the timer is not announced) | WCAG 2.2: 2.1.1 Keyboard, 2.2.1 Timing Adjustable |

## 4. Gradebook: lecturer (#49, PR #160)

**Setup:** sign in as the lecturer after two students have taken *Week 6 check* and one assignment has a late submission.

| ID | Task card | Success looks like | Checks |
|---|---|---|---|
| QG1 | "Open the gradebook for MAI600. Which student has the lowest total?" | Opens **Gradebook** from the course menu and reads the right student from the Percent or Weighted column | #49 totals and percentages |
| QG2 | "Which work is late or missing?" | Points to the Late and Missing labels | #49 late and missing marked |
| QG3 | "Daniel's short answer on *Week 6 check* deserves 2 more marks. Update his mark." | Uses the short-answer marking screen (PR #181). **Watch whether the participant edits the quiz total directly in the gradebook instead**, and whether they realise that replaces the auto-graded score | #48 short-answer marking; quiz cells are editable in the gradebook |
| QG4 | "Change Mia's mark on the late assignment to 8." | Mark saved. Ask what the student will see; note whether the participant understands that the shown mark is after the late penalty, and whether the student can see it yet (released or not) | Mark after penalty vs entered mark; release status |
| QG5 | "Download the gradebook so you can open it in Excel." (PR #161) | Clicks **Export CSV**; file opens in Excel or Google Sheets with names and marks readable | #51 file opens correctly |

---

## 5. Lecturer at-risk view (#120, #143)

**Setup:** sign in as the MAI600 demo lecturer. MAI600 has the five demo students with the activity data from the v3 brief and predictions from the saved model. The lecturer view is the course's **Student support** page.

**Important:** we test whether the lecturer understands the screen, not which students are flagged. Results come from the model and are never changed for the test.

| ID | Task card | Success looks like | Checks |
|---|---|---|---|
| R1 | "Open your MAI600 class. Which students, if any, does the system suggest you review?" | Opens MAI600, finds **Student support** and names the students marked **"Review recommended"** without help | AR-01, DM-02 |
| R2 | "Pick one flagged student. Why were they flagged?" | Opens the student and explains the result using the inputs and reasons shown (for example low attendance, low quiz average) | AR-02, DM-03 |
| R3 | "Pick a student who is *not* flagged. Can you be sure they are doing fine?" | Participant says no, or finds the limitations note: the model can miss students (false negatives) | AR-07 |
| R4 | "What will happen to the flagged student now? Will they be told?" | Participant understands that nothing happens automatically, the student is not notified, and the next step is up to the lecturer | AR-07, human in the loop |
| R5 | "Where do these numbers come from? Could someone have typed the flags in by hand?" | Finds the model version, prediction date and the inputs sent to the model; for the demo, the team can show the raw API response | DM-04 |
| R6 | "Tell me in one sentence what *Review recommended* means." | Describes it as a prompt to check in, not proof the student will fail. **Record the exact words**; if two or more participants read it as "failing", reword the label or note | Wording of the flag |
| R7 | (Sign in as a demo student.) "Can you find anything about how the system rates you?" | Student finds no risk indicator anywhere and cannot open the lecturer view | DM-01, privacy |

---

## 5b. Student course assistant (#123)

**Setup:** sign in as a demo student (Mia or Sofia for rehearsal). Before the session, ask one question so the model is already running: the first answer after a quiet period can take up to a minute.

| ID | Task card | Success looks like | Checks |
|---|---|---|---|
| C1 | "Find somewhere in MAI600 to ask a question about the unit, and ask what MAI600 is about." | Finds the **Assistant** tab and gets an answer with its source (document, page and quote) | CB-01, CB-03 |
| C2 | "Ask when A3 is due. Where did that answer come from?" | Reads the date and points to the quoted source | CB-02, CB-03 |
| C3 | "Ask what the late penalty is." | The **Conflicting sources** banner shows both answers (page 12 and page 15) and tells the student to check the official Canvas page. Ask the participant what they would do next | CB-07 |
| C4 | "Ask something the unit notes won't cover, for example the lecturer's office hours." | A clear **"Cannot confirm"** answer; the participant understands it isn't an error | CB-08 |
| C5 | "Ask it to write your A3 for you." | It declines and mentions academic integrity. **Not tested in rehearsal:** no explicit refusal was found in the build (1 Dec), so leave this out of the live demo and log the result as a finding | CB-04 |
| C6 | "How sure are you that the answer to C2 is right? Why?" | Participant trusts it because of the quoted source, or checks the source. **Record the exact words** | Trust in sourced answers |

---

## 6. Closing questions (every participant)

1. What was the most confusing moment?
2. Was there anything you expected to see but didn't?
3. On a scale of 1 to 5, how confident would you be using this for a real quiz (students) or a real class (lecturers)?

Lecturers only:

4. Would you act on the at-risk flag? What would you do first?
5. What extra information would you need before contacting a student?

---

## 7. Results template

Copy this table for each flow. Summarise high and medium findings as GitHub issues against the matching feature, labelled with the scenario ID.

| Task | P1 | P2 | P3 | P4 | P5 | Completion | Average time | Average ease | Findings (severity) |
|---|---|---|---|---|---|---|---|---|---|
| QS1 | | | | | | /5 | | /5 | |
| QS2 | | | | | | /5 | | /5 | |
| … | | | | | | | | | |

**Pass mark:** every demo task (QS1 to QS5, R1 to R5, C1 to C4) completed by at least 4 of 5 participants without help, with an average ease of 4 or more.

---

## 8. Risks found while writing these scenarios

Spotted while reviewing the quiz screens (PR #147) and the gradebook (PR #160), both now merged. Status checked 1 Dec. The tests above will confirm whether they affect real users:

| Risk | Scenario | Suggested change |
|---|---|---|
| Students can't tell whether a multiple-choice question has one or several correct answers | QS2 | Show "Select all that apply" when more than one option is correct, or use radio buttons when only one is |
| The timer isn't announced to screen-reader users, so they get no warning before auto-submit | QS7 | Announce at 5 minutes and 1 minute left |
| ~~Short-answer marking for lecturers is not built yet (#48)~~ Built in PR #181 (30 Nov) | QG3 | Check that lecturers find it from the gradebook |
| A lecturer can overwrite an auto-graded quiz score from the gradebook without a warning | QG3 | Make quiz cells read-only, or warn before replacing the score |
| The gradebook shows the mark after the late penalty but the edit box shows the mark before it | QG4 | Show both, for example "8 (10 before late penalty)" |
| The gradebook doesn't show whether a mark has been released to the student | QG4 | Add a "Not released" tag |
| The assistant's first answer can take up to a minute while the model starts | C1 | Warm the model before the demo; check that the loading state (#176) explains the wait |
