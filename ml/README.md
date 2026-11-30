# v3 AI demo: deploy and run

How to set up, deploy and run the two AI features from the ASA Smart LMS brief ([requirements v3](../docs/requirements/v3.md)):

- **Course assistant (Feature A):** students ask questions about MAI600. Answers come only from the unit documents, each with a source. If the documents don't say, it replies "I cannot confirm".
- **At-risk indicator (Feature B):** the lecturer's **Student support** tab shows "Review recommended" or "Not flagged" for each student. The label comes from the saved ML model.

Commands are for PowerShell on Windows. Run each one from the folder named above it.

## How it fits together

```
Browser (React, perceptionlms.com)
   │  sign in: Google, or the "Demo students" picker while DEMO_MODE is on
   ▼
API (FastAPI on AWS Lambda) ── DynamoDB (users, MAI600, marks, activity, document chunks)
   │                        └─ S3 (the unit PDF)
   ├─ Risk: loads backend/app/ml/at_risk_model.joblib and scores students on request
   └─ Assistant: picks matching pages of the unit PDF ──HTTPS + proxy token──▶ Modal
                                                       Qwen/Qwen3.5-4B on one GPU (vLLM)
```

| Part | Where | What it is |
|---|---|---|
| Model training and evidence | [ml/at-risk/](at-risk/README.md) | `train.py`; results, confusion matrices, saved model |
| Chat model service | [ml/chatbot-modal/serve.py](chatbot-modal/serve.py) | The Modal app `mai600-assistant` |
| Unit document | `ml/knowledge/MAI600_knowledge.pdf` | Kept **out of git**, because the repo is public. Keep a copy on the computer that runs the seed |
| API code | `backend/app/risk.py`, `backend/app/chat.py`, `backend/app/routers/` | Risk, activity, assistant and demo sign-in endpoints |
| Seed and evidence scripts | `backend/scripts/seed_mai600.py`, `backend/scripts/chat_eval.py` | Creates the demo class; asks the test questions |
| Website pages | `frontend/src/pages/course/Assistant.jsx`, `StudentSupport.jsx`, `pages/Login.jsx` | Assistant tab, Student support tab, demo picker |

## What you need

- Everything in [backend/README.md](../backend/README.md#what-you-need): uv, Podman, Terraform and the AWS CLI. Plus Node.js for the website.
- A Modal account (the Starter plan's $30 of monthly credit is plenty) and the Modal CLI:

  ```powershell
  uv tool install modal
  ```
  ```powershell
  modal setup
  ```

  `modal setup` opens a browser so you can sign in.

## 1. Retrain the risk model (only if you change it)

The trained model is already committed in `backend/app/ml/`. To retrain it, run from `backend/`:

```powershell
uv run --group ml python ../ml/at-risk/train.py
```

This rewrites `ml/at-risk/outputs/` and copies the model into `backend/app/ml/`. Commit both. Labels are never edited by hand.

## 2. Deploy the chat model on Modal (once)

From `ml/chatbot-modal/`:

1. Copy the model weights into the Modal Volume `mai600-qwen`. This takes a few minutes and is only needed once:
   ```powershell
   modal run serve.py::download
   ```
2. Deploy the service. It prints the endpoint URL, which ends in `...-assistant-chat.modal.run`:
   ```powershell
   modal deploy serve.py
   ```
   If it fails with `'charmap' codec can't encode character`, run `$env:PYTHONUTF8 = "1"` first. That's a Windows console problem, not a code problem.
3. In the Modal dashboard, open **Settings → Proxy Auth Tokens** and create a token. It has an ID (`wk-…`) and a secret (`ws-…`). Calls without them get `401`.
4. In the Modal dashboard, **set a workspace spending limit** as a backstop.

**Costs:**
- The service uses an L4 GPU (about $0.80/h). If Modal has no L4 free, it falls back to an A10 (about $1.10/h), then an L40S.
- It only costs money while a container is running. It shuts down 5 minutes after the last question.

## 3. Settings

### API on AWS: `backend/infra/terraform.tfvars`

This file is git-ignored. Never commit it. Add:

```hcl
demo_mode      = true                                           # shows the Demo students picker
modal_chat_url = "https://<workspace>--mai600-assistant-assistant-chat.<region>.modal.run"
modal_key      = "wk-..."
modal_secret   = "ws-..."
```

Names use **underscores**. With `modal-key`, Terraform ignores the value and the assistant gets `401` from Modal. Check the file with:

```powershell
terraform validate
```

### Local API: `backend/.env`

To use the assistant locally, add the same values:

```
DEMO_MODE=true
MODAL_CHAT_URL=https://...modal.run
MODAL_KEY=wk-...
MODAL_SECRET=ws-...
```

Without the Modal values, the assistant says "The course assistant isn't connected yet", and everything else still works.

## 4. Run it on your computer

From `backend/`, with the local AWS stand-in running (see [backend/README.md](../backend/README.md#run-it-on-your-computer)):

```powershell
podman start lms-aws
```
```powershell
uv run --env-file .env python scripts/local_setup.py
```

The local stand-in keeps its data in memory only. **Each time `lms-aws` restarts (for example after a reboot), the local MAI600 class and all users are gone.** Run `local_setup.py`, sign in again, re-add the lecturer and re-run the seed.

Seed the demo class. Both emails must already be users: your admin email, and a lecturer you added on the Users page.

```powershell
uv run --env-file .env python scripts/seed_mai600.py --admin-email you@example.com --lecturer-email lecturer@example.com
```

Start the API and the website, each in its own terminal:

```powershell
uv run --env-file .env uvicorn app.main:app --reload
```

The second command runs from `frontend/`, and needs `VITE_API_URL=http://localhost:8000` in `.env.local`:

```powershell
npm run dev
```

Open `http://localhost:5173`:
- The sign-in page lists **Demo students**. Click one to sign in.
- MAI600 shows the **Assistant** tab.
- Signed in as the lecturer or admin, MAI600 also shows **Student support**.

Run the tests from `backend/`:

```powershell
uv run pytest
```

## 5. Deploy to AWS

Only Amora deploys, because the Terraform state lives on her computer (see [backend/README.md](../backend/README.md#deploy-to-aws)).

1. Merge the work into `main` (`feat/v3-ai-demo` → `dev` → `main`), and deploy from an up-to-date `main`.
2. From `backend/`, run the deploy. It shows the Terraform plan and asks before applying:
   ```powershell
   uv run python scripts/deploy.py
   ```
   Check the plan for these changes:
   - the Lambda timeout goes from 15 s to 29 s;
   - new environment variables: `DEMO_MODE`, `MODAL_CHAT_URL`, `MODAL_KEY` and `MODAL_SECRET`;
   - a new image with scikit-learn and pypdf.
3. Check that the new routes are live. The output should show `/auth/demo`, `/risk` and `/chat` routes:
   ```powershell
   (Invoke-RestMethod https://p4r5x8qd32.execute-api.ap-southeast-2.amazonaws.com/openapi.json).paths.PSObject.Properties.Name | Select-String "demo|risk|chat"
   ```
4. Publish the website from `frontend/`. The build takes the API address from `.env.production.local`, which points at the **live** API, so `.env.local` can stay on `http://localhost:8000`. Without `.env.production.local`, check that `.env.local` points at the live API first. See [frontend/README.md](../frontend/README.md#publishing).
   ```powershell
   npm run build
   ```
   ```powershell
   aws s3 sync dist s3://perceptionlms.com --delete
   ```

## 6. Seed the live demo class

The seed script runs the API code on your computer, but against the live DynamoDB table and S3 bucket.

1. Sign in on the live site once, so your admin account exists.
2. On the Users page, add the team member who plays the lecturer, with role **Lecturer** and their Google email.
3. From `backend/`, point the script at the live resources (the bucket name has a random suffix, so read both names from Terraform):
   ```powershell
   $env:TABLE_NAME = terraform -chdir=infra output -raw table_name
   ```
   ```powershell
   $env:BUCKET_NAME = terraform -chdir=infra output -raw bucket_name
   ```
   ```powershell
   $env:AWS_DEFAULT_REGION = "ap-southeast-2"
   ```
   ```powershell
   Remove-Item Env:AWS_ENDPOINT_URL -ErrorAction SilentlyContinue
   ```
4. Run the seed **without** `--env-file`. The local `.env` points at the local stand-in:
   ```powershell
   uv run python scripts/seed_mai600.py --admin-email you@example.com --lecturer-email lecturer@example.com
   ```

The script is safe to run again. It creates or updates:
- the MAI600 course and its lecturer;
- the 5 test students (`emma.park@example.com` and the other four);
- Quiz 1 and Quiz 2 with the brief's marks;
- each student's attendance, missed work and weekly logins;
- the unit PDF, prepared for the assistant.

It never stores a risk label: labels are computed by the model when the page is opened.

Close that PowerShell window afterwards, so later commands don't hit the live table by accident.

## 7. Chatbot evidence

Wake the model first (step 8). The script needs two things: the Modal settings, and the table with the seeded MAI600 class. It stops without saving anything if `MODAL_CHAT_URL` isn't set. Its first line says which table and which Modal endpoint it's using.

**Against your local class** (the usual way). From `backend/`, `--env-file .env` supplies the local table and the Modal values from `backend/.env`:

```powershell
uv run --env-file .env python scripts/chat_eval.py
```

**Against the live class.** Use the same PowerShell window as step 6, so `TABLE_NAME` and `BUCKET_NAME` already point at AWS. Don't use `--env-file .env`, because it points back at the local stand-in. First copy the Modal values from `terraform.tfvars` into the window:

```powershell
$env:MODAL_CHAT_URL = (Select-String infra/terraform.tfvars -Pattern '^modal_chat_url\s*=\s*"(.*)"').Matches.Groups[1].Value
```
```powershell
$env:MODAL_KEY = (Select-String infra/terraform.tfvars -Pattern '^modal_key\s*=\s*"(.*)"').Matches.Groups[1].Value
```
```powershell
$env:MODAL_SECRET = (Select-String infra/terraform.tfvars -Pattern '^modal_secret\s*=\s*"(.*)"').Matches.Groups[1].Value
```
```powershell
uv run python scripts/chat_eval.py
```

It asks the brief's questions, the late-penalty conflict question and one that isn't in the notes, and saves the answers, sources and timings to `ml/chatbot-modal/evidence/chat_eval.json`. Take screenshots in the app as well.

## 8. Demo day checklist

1. **About 5 minutes before**, from `ml/chatbot-modal/`, wake the model:
   ```powershell
   modal run serve.py::warm
   ```
   Wait for `Model says: ready`. A cold start takes 2–3 minutes, which is longer than the API's 29 s limit. So without this, the first question shows "The assistant is waking up". The model then stays up until 5 minutes after the last question, so warm it again after any long pause.
2. **Demo 1 (student):**
   1. Sign in from the **Demo students** picker, for example Emma Park.
   2. Open **Grades** to show the quiz marks.
   3. Open **MAI600 → Assistant**.
   4. Ask "When is A3 due?" (expect Week 6, Thursday 11:59pm, page 7).
   5. Ask "What is the late submission penalty?". This is the **conflicting sources** test. The answer gives 5% per day (page 15), then adds "However, the unit documents disagree…", quoting page 12's 5%-then-10%-per-working-day rule. It shows the **Conflicting sources** banner and tells the student to check Canvas.
   6. Ask something that isn't in the notes, for example "What room is the class in?" (expect "I cannot confirm").
   7. If time allows, ask "What is required for A3?" (page 20).
3. **Demo 2 (lecturer):**
   1. Sign out, then sign in with the lecturer's Google account.
   2. Open **MAI600 → Student support** to show the five students with their activity data and indicators.
   3. Open **Details** on one student to show the inputs sent to the model, the training averages and **Show raw API response**.
   4. Open **About the model and its limits** to explain false negatives.
4. **Afterwards**, turn demo sign-in off: set `demo_mode = false` in `terraform.tfvars`, then run `uv run python scripts/deploy.py`.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| "The assistant is waking up. Please try again in a minute." | The Modal model was asleep or still starting. Run `modal run serve.py::warm`, then ask again |
| "The course assistant isn't connected yet" | `MODAL_CHAT_URL` isn't set (`.env` locally, `terraform.tfvars` live) |
| Every answer is "I cannot confirm" | The unit PDF isn't prepared: as lecturer, open **Assistant → Documents** and click **Use for assistant**, or rerun the seed. Or the token is wrong (check the Modal logs for 401) |
| `modal app logs mai600-assistant` says "waiting to be scheduled on a GPU_L4 worker" | No GPU free on Modal. `serve.py` already falls back to an A10 or L40S. If all are busy, wait and run `warm` again |
| No "Demo students" list on the sign-in page | `DEMO_MODE` is off, or the seed hasn't created the test students |
| Student support shows "Not enough data" | The student has no quiz marks or no activity record. Add the activity in **Details**, or rerun the seed |
| The first Student support load is slow | Loading scikit-learn on a cold Lambda takes a few seconds; later loads are fast |

## Limits to mention in the presentation

- **Risk model:** about a third of at-risk test students were missed (false negatives). It was trained on 400 fictional records and uses 4 inputs. See [ml/at-risk/README.md](at-risk/README.md#limitations-for-the-lecturer).
- **Assistant:** it only knows the uploaded PDF and picks pages by keywords.
  - **How the conflict test is met:** the PDF itself disagrees about late penalties. Page 12 says 5% for the first working day, then 10% for each working day after, and zero after 10 working days. Pages 15, 18, 21 and 25 say 5% per day, and nothing accepted after a week.
    - The first answer usually quotes only page 15. So a second, narrow model call checks the shown pages for a different number or date on the same point.
    - The second call's quote is verified like any other. It flagged three different wordings of the question in testing, with no false alarms on the other test questions.
    - It's still a 4B model, so the check can miss a conflict. Students should treat Canvas as the final word.
  - A flagged answer takes about 6–7 s, because of the extra call.
  - Dates are given as "Week 6, Thursday", not calendar dates.
- **Privacy:** only the question and unit-document text are sent to Modal. No student records, marks or risk data are sent.
