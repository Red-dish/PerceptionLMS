# Perception LMS API

The backend for Perception LMS: a Python 3.14 FastAPI app that runs on AWS Lambda.

- **Sign-in:** Google ("Sign in with Google"). Only people an admin has added can get in. For the v3 demo, `test-student` accounts (fictional students with no Google account) sign in from a "Demo students" picker, but only while `DEMO_MODE` is on.
- **AI (requirements v3):**
  - An **at-risk indicator** for lecturers. It comes from a scikit-learn model saved in `app/ml/` and trained in [ml/at-risk/](../ml/at-risk/README.md).
  - A **course assistant** that answers from approved unit documents, using Qwen on Modal. Setup, deploy and demo steps: [ml/README.md](../ml/README.md).
- **Data:** one DynamoDB table.
- **Files:** course materials and assignment submissions are stored in a private S3 bucket. Browsers upload and download them directly with short-lived signed links.
- **Containers:** Podman builds the Lambda image and runs local stand-ins for DynamoDB and S3.
- **Infrastructure:** Terraform creates everything in AWS.

How it fits together, the table layout and who can do what: [system-design.md](../docs/Product%20Build/system-design.md).

## What you need

| Tool | Install (Windows) | Check |
| --- | --- | --- |
| uv (Python 3.14 and packages) | `winget install astral-sh.uv` | `uv --version` |
| Podman | `winget install RedHat.Podman`, then `podman machine init` and `podman machine start` | `podman info` |
| Terraform 1.10+ | `winget install Hashicorp.Terraform` | `terraform version` |
| AWS CLI v2 (deploying only) | `winget install Amazon.AWSCLI`, then `aws configure` or `aws sso login` | `aws sts get-caller-identity` |

You also need a **Google OAuth client ID**:

1. In [Google Cloud console](https://console.cloud.google.com/apis/credentials), create a project.
2. Go to **APIs & Services › Credentials › Create credentials › OAuth client ID**, with type **Web application**.
3. Under **Authorized JavaScript origins**, add `http://localhost:5173`, `https://perceptionlms.com` and `https://www.perceptionlms.com`. Each must be an exact match: `https://` for the real site, no trailing slash and no path. These are frontend addresses, so the API's address doesn't go here.
4. Copy the client ID. It ends in `.apps.googleusercontent.com`.

## Run it on your computer

All commands run from the `backend` folder.

**First time only:** create your `.env` from the template, then fill in `GOOGLE_CLIENT_ID`, `JWT_SECRET` and `ADMIN_EMAILS`. Skip this if you already have a `.env`, because copying again replaces your real values with the blank template.

```bash
cp .env.example .env
```

Then:

```bash
uv sync
podman run -d --name lms-aws -p 5000:5000 docker.io/motoserver/moto:5.2.5
uv run --env-file .env python scripts/local_setup.py
uv run --env-file .env uvicorn app.main:app --reload
```

- Open http://localhost:8000/docs to see every endpoint and try them out.
- `.env` is git-ignored, so your secrets stay on your computer. Never put real values in `.env.example`, because that file is committed.
- The `lms-aws` container is an in-memory stand-in for DynamoDB and S3. Its data disappears when the container stops. Run `podman start lms-aws` and `scripts/local_setup.py` again to get it back. `podman run` only works the first time; after that it fails with "name already in use", so use `podman start lms-aws`.
- Sign in from the frontend with the Google account listed in `ADMIN_EMAILS`. It becomes the first admin, who can then add everyone else.
- **v3 demo class:**
  - Set `DEMO_MODE=true` in `.env` to show the Demo students picker.
  - Add a lecturer on the Users page.
  - Run `uv run --env-file .env python scripts/seed_mai600.py --admin-email <your admin> --lecturer-email <lecturer>`.
  - For the course assistant, also set `MODAL_CHAT_URL`, `MODAL_KEY` and `MODAL_SECRET` (see [ml/README.md](../ml/README.md#3-settings)). Without them, everything else still works.
- **Dependency groups:** `uv sync` installs only what the API needs, which is also what goes into the Lambda image. The `ml` group (pandas, matplotlib) is only for retraining: `uv run --group ml python ../ml/at-risk/train.py`. The API must never import anything from that group.

## Run the tests

```bash
uv run pytest
```

The tests use fake AWS services, a fake Google key and a fake language model (`tests/test_ai_features.py` replaces `chat.ask_llm`). They need no internet access, Podman, Modal or AWS account.

## Deploy to AWS

1. Copy `infra/terraform.tfvars.example` to `infra/terraform.tfvars` and fill it in. Set `allowed_origins` to every frontend address: `["http://localhost:5173", "https://perceptionlms.com", "https://www.perceptionlms.com"]`. Like `.env`, `terraform.tfvars` is git-ignored.
2. Make sure Podman's machine is running and the AWS CLI is signed in.
3. Run:

   ```bash
   uv run python scripts/deploy.py
   ```

   This creates the image repository, builds the image with Podman and pushes it. It then shows the Terraform plan and asks before creating or changing anything. At the end it prints the API URL.

Run the same command again to deploy new code.

After deploying, verify that the API URL configured for the published frontend
serves the admin inbox route. Use the full API base URL, including any stage prefix.

```bash
curl -i "${LMS_API_URL%/}/inbox/direct/recipients"
```

An unauthenticated request should return `401` with `Sign in required`. A `404`
means the configured API does not serve this route. Deploy the backend from the
release that includes direct messaging and repeat the check. Then sign in as an
admin and verify that Inbox → New message loads recipients without requiring a course.

To remove everything from a `dev` environment, run `terraform destroy` in `infra/`. A `prod` environment has delete protection on the table and keeps its files.

**Terraform state** is saved in `infra/` on the computer that deployed, and it contains the token-signing secret. Only one person should deploy until the team moves state to S3. The commented `backend "s3"` block in `infra/versions.tf` shows how.

**Domain:** the site lives at `perceptionlms.com`, with DNS in Cloudflare. Terraform doesn't give the API a custom domain such as `api.perceptionlms.com` yet; for now, use the API URL that `deploy.py` prints. When you add one, set the AWS certificate validation records in Cloudflare to **DNS only** (gray cloud), or validation fails.

**Frontend:** Terraform creates a separate S3 website bucket named `perceptionlms.com`, which only Cloudflare's IPv4 addresses can read. It stays apart from the private files bucket, which must never be made public. To publish the React app, build it and upload the `dist` folder:

```bash
aws s3 sync dist s3://perceptionlms.com --delete
```

In Cloudflare, add a proxied CNAME from `perceptionlms.com` to the `frontend_website_endpoint` that `terraform output` prints. S3 websites only speak HTTP, so also add a Configuration Rule that sets SSL to **Flexible** for that hostname, and keep the zone's default on Full (strict). If Cloudflare changes its addresses, update `cloudflare_ipv4_ranges` in `infra/variables.tf`.

## Signing in from the frontend

```html
<script src="https://accounts.google.com/gsi/client" async></script>
<div id="g_id_onload" data-client_id="YOUR_CLIENT_ID" data-callback="onGoogleSignIn"></div>
<div class="g_id_signin" data-type="standard"></div>
<script>
  async function onGoogleSignIn({ credential }) {
    const response = await fetch(`${API_URL}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });
    const { access_token, user } = await response.json();
    // Send "Authorization: Bearer <access_token>" on every other request.
    // The token lasts 8 hours; sign in again after that.
  }
</script>
```

**Uploading a file** happens in two steps. First call the API, for example `POST /courses/{id}/modules/{id}/materials`. It returns `upload.url` and `upload.fields`. Then POST the file straight to S3 as `multipart/form-data`: add every entry in `fields` first, then the file as `file`. Files can be up to 20 MB, and must be a document, image, audio or video, archive or code file (`storage.ALLOWED_EXTENSIONS`); programs such as `.exe` are refused.

## Endpoints

| Area | Endpoints | Who |
| --- | --- | --- |
| Sign-in | `POST /auth/google` | Anyone with an account (not test students) |
| Demo sign-in | `GET /auth/demo-accounts`, `POST /auth/demo` | Test students only, and only while `DEMO_MODE` is on (404 otherwise) |
| Me | `GET /me`, `GET /me/dashboard`, `GET /me/grades` | Signed in |
| Users | `GET/POST /admin/users`, `PATCH /admin/users/{id}` | Admin |
| Courses and enrolments | `GET/POST /admin/courses`, `GET /admin/courses/{id}/members`, `PUT/DELETE /admin/courses/{id}/members/{userId}` | Admin |
| Course content and files | `GET /courses`, `GET /courses/{id}`, `GET /courses/{id}/files?folder=`, `POST/PATCH/DELETE …/modules`, `PUT …/modules/order`, `POST/PATCH/DELETE …/materials`, `POST …/materials/{id}/file` (replace), `GET …/materials/{id}/download` | Enrolled (changes: lecturer) |
| Pages | `GET/POST /courses/{id}/pages` (`?module_id=` for one module), `GET/PATCH/DELETE …/pages/{pageId}` | Enrolled (changes: lecturer) |
| Assignments and quizzes | `GET/POST /courses/{id}/assignments`, `GET/PATCH/DELETE …/{assignmentId}`, `POST …/{assignmentId}/release` | Enrolled (changes: lecturer) |
| Submissions | `POST …/{assignmentId}/submission` (student), `GET …/submissions`, `PUT/DELETE …/submissions/{studentId}/grade` (lecturer), `GET …/submissions/{studentId}/download`, `GET …/submissions/{studentId}/attempts/{n}/download` | As shown |
| Rubrics | `GET/POST /courses/{id}/rubrics`, `GET/PATCH/DELETE …/rubrics/{rubricId}`, `PUT …/assignments/{assignmentId}/submissions/{studentId}/rubric-grade` | Lecturer |
| Resubmissions and extensions | `GET …/{assignmentId}/resubmissions`, `PUT/DELETE …/submissions/{studentId}/resubmission` | Lecturer |
| Quiz builder | `GET /courses/{id}/quizzes/{quizId}`, `GET/POST …/questions`, `PATCH/DELETE …/questions/{questionId}`, `PUT …/questions/order` | Enrolled (questions: lecturer) |
| Taking a quiz | `POST …/quizzes/{quizId}/attempts` (start or resume), `PUT …/attempts/{attemptId}/answers`, `POST …/attempts/{attemptId}/submit` (student), `GET …/attempts?student_id=&needs_marking=`, `GET …/attempts/{attemptId}`, `PUT …/attempts/{attemptId}/marks` (lecturer) | As shown |
| Gradebook | `GET /courses/{id}/gradebook`, `GET /courses/{id}/gradebook.csv` | Lecturer |
| Late and missing work | `GET /courses/{id}/late-missing?status=` (lecturer), `GET /admin/late-missing?status=` (admin, every course) | As shown |
| Announcements | `GET/POST /courses/{id}/announcements`, `PATCH/DELETE …/{announcementId}` | Enrolled (changes: lecturer) |
| At-risk indicator | `GET /courses/{id}/risk`, `GET /courses/{id}/risk/{studentId}` | Lecturer and admin (students get 403) |
| Activity data | `GET/PUT /courses/{id}/activity/{studentId}` (attendance %, missed work, weekly logins) | Lecturer and admin |
| Course assistant | `POST /courses/{id}/chat`, `GET /courses/{id}/assistant/documents`, `POST /courses/{id}/modules/{moduleId}/materials/{materialId}/ingest` (lecturer) | Enrolled |

**At-risk indicator:**
- The API scores each enrolled student with the saved model (`app/risk.py`), on every request. The label is never stored.
- **Inputs:**
  - `quiz_average` is the mean percent of the course's marked quizzes;
  - attendance, missed work and weekly logins come from the student's activity record.
- **Each row returns:** the label ("Review recommended" or "Not flagged"), the probability, the exact `inputs`, the model's name and version, and each input next to the training averages.
- A student with no quiz mark or no activity record shows "Not enough data".
- Nothing is sent to students, and no one is notified.

**Course assistant** (`app/chat.py`):
1. A lecturer chooses which course files (PDF, TXT, MD) it may use. `…/ingest` stores their text one page per chunk.
2. A question picks the 6 best-matching pages by keyword, then the model (`MODAL_CHAT_URL`) is asked to answer only from them, citing a word-for-word quote.
3. Every quote is checked against the stored text. If no quote is valid, the answer becomes "I cannot confirm".
4. A second, narrow pass asks the model whether another page gives a different number or date for the same thing. If its quote checks out, the answer adds that version and tells the student to check Canvas, with `conflict: true`. For MAI600, this is how the PDF's two late-penalty rules (page 12 against page 15) get flagged.
5. Only the question and document text go to Modal. Each user can ask 30 questions a day (`CHAT_DAILY_LIMIT`). A cold or failed model call returns 503, "The assistant is waking up".

**Rubrics** are criteria with rating levels, each rating worth some points. A rubric belongs to a course and any of its assignments can use it (`rubric_id`). Grading with `…/rubric-grade` takes one rating per criterion (plus optional comments), adds up the points and scales them to the assignment's `max_mark`, rounding to the nearest whole mark. The completed rubric is saved with the grade as `rubric_assessment`, a snapshot that later edits to the rubric don't change, and students see it with their grade once it's released (on the assignment and in `GET /me/grades`). A plain `…/grade` replaces it. A rubric in use can't be deleted.
**Pages** are rich-text content written in the frontend's editor and sent as HTML. The API sanitises it on every save (`app/rich_text.py`, using nh3): headings, paragraphs, lists, quotes, code, tables, links (http, https, mailto), https images and videos, and YouTube or Vimeo embeds are kept; scripts, styles, event handlers such as `onclick`, `javascript:` and `data:` links, forms and other iframes are removed. A page can belong to a module (`module_id`), and `GET /courses/{id}` lists each module's pages. Students only see a page when it is published and its module (if any) is published. Deleting a module keeps its pages, moved out of the module and unpublished. A page can link course files with `file_ids`; reading the page returns them as `files`, each with a `download_path`. Students only get linked files in published modules, and deleting a file unlinks it from every page.

**Quizzes** are assignments with `kind: "quiz"`. Create one with `POST /courses/{id}/assignments`, which also takes the quiz settings: `time_limit_minutes`, `max_attempts`, `due_at`, `shuffle_answers`, `show_score` and `show_correct_answers`. Then add questions: `multiple_choice` (2 to 10 `options`, each with `correct`), `true_false` (`answer`) or `short_answer` (optional `accepted_answers`). A quiz's `max_mark` is always the total of its questions' points. Once a student has started the quiz, only a question's wording can change.

**Taking a quiz:** the student starts an attempt and gets the questions (in a shuffled order of options if the quiz says so) with a `deadline` and `seconds_left`. The server enforces the time limit: answers saved with `PUT …/answers` count until the deadline plus 30 seconds' grace, and an attempt left open after that is submitted with the answers saved in time. Multiple choice and true/false are marked straight away; short answers that match an accepted answer are too, and the rest wait for the lecturer (`needs_marking`). The student's best fully marked attempt is saved as their submission, so it appears in the gradebook, the CSV, the late and missing report and `GET /me/grades`. A new attempt replaces any mark the lecturer typed into the gradebook for that quiz.

## Communication API

Sign in as an enrolled lecturer or student, then authorize your session in the local Swagger UI at `/docs`. Use `GET /courses` to find a course ID.

| Feature | Local test |
| --- | --- |
| Discussions | `POST /courses/{course_id}/discussions` with a title and body, then add a reply at `/{topic_id}/replies`. Pass a reply ID as `parent_id` to nest a reply. Lecturers can lock the topic with `PATCH /{topic_id}` or delete topics and replies. |
| Inbox | `GET /inbox/courses/{course_id}/recipients` lists active members you can message. `POST /inbox/courses/{course_id}/conversations` accepts `recipient_ids` and `body`. Use `GET /inbox/conversations` to see unread counts. Inside a conversation, `PUT /read` accepts the last displayed `message_id`. |
| Calendar | As a lecturer, create an event at `POST /courses/{course_id}/events` with a title and timezone-aware `starts_at` and `ends_at`. As a student, check `GET /me/calendar` for both course events and visible coursework. Supply optional `start` and `end` timestamps to filter. |
| Notifications | Publish an announcement or send the student a message, then check their `GET /me/notifications`. Released grades and visible unsubmitted work due in the next 24 hours also appear. Use `PUT /me/notifications/{notification_id}/read` to mark an item read and `PUT /me/notification-preferences` to set the four category switches. |

## Folder layout

```
app/
  main.py          FastAPI app and the Lambda handler
  config.py        settings from environment variables
  auth.py          Google sign-in, session tokens, admin check
  access.py        course roles: who can see and change a course
  db.py            DynamoDB keys and helpers
  storage.py       S3 signed upload and download links
  models.py        request and response shapes
  risk.py          at-risk scoring with the saved model
  chat.py          course assistant: ingest, page picking, prompt, quote and conflict checks
  ml/              the saved at-risk model and its model card (from ml/at-risk/train.py)
  routers/         one file per area of the API
tests/             pytest tests with fake AWS, Google and language model
scripts/           local_setup.py (local table and bucket), deploy.py (Podman + Terraform),
                   seed_mai600.py (v3 demo class), chat_eval.py (chatbot evidence)
infra/             Terraform for AWS
Containerfile      the Lambda image Podman builds
```
