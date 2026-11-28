# PlaceMentor AI

PlaceMentor AI is an AI-powered placement management and career-readiness platform for students and Training and Placement Officers (TPOs). It combines placement drives, resume analysis, voice auditing, mock interviews, group discussions, aptitude practice, notifications, and readiness scoring in one application.

## Technology Stack

### Frontend

- React 19
- Vite
- React Router
- Tailwind CSS
- Axios
- Lucide React icons
- Recharts
- Browser Web Speech API for speech recognition and text-to-speech

### Backend

- Python
- FastAPI
- Uvicorn
- SQLAlchemy
- SQLite for local development, or Supabase PostgreSQL
- Pydantic
- JWT authentication
- Passlib and Bcrypt password hashing

### Machine Learning

- spaCy for resume entity and skill extraction
- scikit-learn for TF-IDF similarity and keyword analysis
- pdfplumber for PDF text extraction
- python-docx for DOCX text extraction
- language-tool-python for grammar analysis
- Sentence Transformers when available for semantic similarity
- Ollama for optional local LLM generation
- Llama 3 or another Ollama-compatible local model

The application is designed to work without cloud API keys. Ollama is optional because deterministic fallback logic is included.

## Architecture

```mermaid
flowchart TD
    Browser[React Frontend] --> Axios[Axios API Client]
    Axios --> FastAPI[FastAPI Backend]
    FastAPI --> Auth[JWT Authentication]
    FastAPI --> Database[(SQLite or Supabase PostgreSQL)]
    FastAPI --> ResumeML[Resume ML Pipeline]
    FastAPI --> GDML[GD and Ollama Pipeline]
    FastAPI --> InterviewML[Interview Scoring Pipeline]
    ResumeML --> Files[Uploaded Resume Files]
    GDML --> Ollama[Local Ollama Model]
    InterviewML --> Ollama
```

## User Roles

### Student

Students can:

- View their career-readiness dashboard
- Upload and analyze resumes
- Use the Voice Resume Auditor
- Practice mock interviews
- Practice group discussions
- Generate GD topics from a company name
- Study aptitude topics with downloadable practice PDFs
- Browse and apply to placement drives
- View notifications
- Manage their profile

### TPO

TPO users can:

- View placement statistics
- Manage companies
- Create placement drives
- Define eligibility criteria
- View student registrations and reports

## Project Structure

```text
Capston/
├── README.md
├── backend/
│   ├── app/
│   │   ├── api/routes/       FastAPI endpoints
│   │   ├── core/             Configuration, database, security
│   │   ├── ml/               Resume, interview, and GD pipelines
│   │   ├── models/           SQLAlchemy models
│   │   └── schemas/          Pydantic request and response schemas
│   ├── data/                 Question and GD topic banks
│   ├── uploads/              Uploaded resume files
│   ├── placementor.db        SQLite database
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/              Axios client
    │   ├── components/       Sidebar, top bar, route protection
    │   ├── context/          Authentication context
    │   ├── layouts/          Student and TPO layouts
    │   └── pages/            Public, student, and TPO pages
    ├── package.json
    └── vite.config.js
```

## Main Frontend Routes

```text
/                       Landing page
/login                  Login
/signup                 Signup

/student/dashboard      Student dashboard
/student/drives         Placement drives
/student/applications   Student applications
/student/resume         Resume Analyzer and Voice Resume Auditor
/student/interview      AI Mock Interview
/student/gd             GD Simulator and company-based GD generation
/student/aptitude       Aptitude practice
/student/notifications  Notifications
/student/profile        Student profile

/tpo/dashboard          TPO dashboard
/tpo/companies          Company management
/tpo/drives             Placement drive management
/tpo/reports            Reports
```

Route configuration is in `frontend/src/App.jsx`.

## Desktop and Android App

The frontend is responsive and installable as a Progressive Web App (PWA). Serve it
over HTTPS (or localhost during development), then use the browser's **Install app**
or **Add to Home screen** option on Android and desktop. The installed app uses a
standalone window and caches the application shell for offline launch; sign-in,
database-backed features, and other API operations still require a network connection.

The PWA manifest, app icon, and service worker are in `frontend/public/`.

## Implemented Features

### Authentication

The authentication flow is:

1. The frontend sends credentials to `/api/auth/login`.
2. FastAPI verifies the password using Bcrypt.
3. The backend returns a JWT token.
4. The frontend stores the token in local storage.
5. Axios attaches the token to later API requests.
6. Protected routes validate authentication and user roles.

Relevant files:

- `backend/app/api/routes/auth.py`
- `backend/app/core/security.py`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/components/ProtectedRoute.jsx`

### Resume Analyzer

The Resume Analyzer accepts PDF, DOCX, DOC, and TXT files.

Processing flow:

1. The resume is uploaded to `/api/resume/analyze`.
2. The backend stores the file in `backend/uploads`.
3. Text is extracted with pdfplumber, python-docx, or text reading.
4. Skills are extracted with spaCy or keyword fallback.
5. Common resume sections are detected.
6. Formatting quality is scored.
7. Optional job-description similarity is calculated using TF-IDF.
8. Missing keywords are detected.
9. An ATS score is calculated and stored in the configured database.
10. The resume readiness score is updated.

Scoring formula:

```text
ATS Score =
40% TF-IDF similarity
+ 30% keyword coverage
+ 30% formatting quality
```

Relevant files:

- `frontend/src/pages/student/ResumeAnalyzer.jsx`
- `backend/app/api/routes/resume.py`
- `backend/app/ml/resume_pipeline.py`
- `backend/app/models/resume_score.py`

### Voice Resume Auditor

The Voice Resume Auditor is available after a successful resume analysis.

It:

- Uses only the extracted resume text
- Does not ask for a target role
- Asks one question at a time
- Focuses on projects, skills, responsibilities, and experience written in the resume
- Uses browser text-to-speech to speak questions
- Uses browser speech recognition for spoken answers
- Supports typed answers when microphone recognition is unavailable
- Uses local Ollama when available
- Uses deterministic questions when Ollama is offline

Endpoint:

```text
POST /api/resume/audit-question
```

### AI Mock Interview

The Mock Interview flow is available at `/student/interview`.

The student selects a practice role, receives questions, answers by typing or speaking, and receives a final report. Answers are evaluated for relevance, completeness, grammar, filler words, and overall quality.

Relevant files:

- `frontend/src/pages/student/MockInterview.jsx`
- `backend/app/api/routes/interview.py`
- `backend/app/ml/interview_pipeline.py`
- `backend/data/interview_questions.json`

### Group Discussion Simulator

The GD Simulator provides scripted AI participants and scores the student's discussion performance.

The normal flow is:

1. The student selects a topic.
2. AI participants open the discussion.
3. The student submits responses.
4. AI participants respond using topic talking points.
5. The transcript is stored.
6. The completed discussion is scored.

Scores include relevance, initiative, engagement, fluency, and overall performance.

Relevant files:

- `frontend/src/pages/student/GDSimulator.jsx`
- `backend/app/api/routes/gd.py`
- `backend/app/ml/gd_pipeline.py`
- `backend/data/gd_topics.json`

### Company-Based GD Generation

The GD Simulator also accepts a company name and generates a discussion topic with exactly three technical or collaboration points.

Example request:

```json
{
  "company_name": "TechCorp"
}
```

Example response:

```json
{
  "company_name": "TechCorp",
  "topic": "How should teams prepare for technical collaboration at TechCorp?",
  "points": [
    "Design clear ownership and communication across engineering teams.",
    "Balance delivery speed with security, testing, and reliability.",
    "Use measurable feedback to improve collaboration and product outcomes."
  ],
  "local_model": false,
  "model": "llama3"
}
```

Endpoint:

```text
POST /api/gd/analyze-company
```

The endpoint asks Ollama for JSON, safely handles markdown-wrapped or invalid output, and returns an offline fallback when Ollama is unavailable. The generated topic can then start a normal GD session.

### Aptitude Preparation

The authenticated student aptitude page includes four searchable subject catalogs, topic/subtopic outlines, starter concepts, formulas where curated, worked examples from the question bank, immediate-feedback practice, timed tests, question navigation, review flags, bookmarks, retry of incorrect answers, attempt history, evidence-based weak-topic recommendations, and persisted per-student progress and reading time.

The extendable topic catalog and lesson content are in `backend/app/aptitude_learning.py`; original practice questions are in `backend/data/aptitude_questions.json`. Current coverage is intentionally reported from the actual bank rather than estimated: some catalog topics have no questions yet, and company-specific exam filters remain empty until questions with verified provenance are added. Existing project questions are labeled original/general practice, not previous-year questions.

Learning attempt, bookmark, and reading-time data is persisted in the `aptitude_learning_attempts`, `aptitude_question_bookmarks`, and `aptitude_study_logs` tables. The backend creates these new tables on startup. A topic is marked complete only after at least five attempted questions and 70% accuracy. Weak-topic guidance requires at least five attempts. A test stores a unique submission token to prevent refresh/retry duplicates; correct answers are not returned by the question API in test mode.

Learning API routes (all require an authenticated student):

```text
GET    /api/aptitude/learning/catalog
GET    /api/aptitude/learning/topics/{topic_id}
GET    /api/aptitude/learning/questions
POST   /api/aptitude/learning/attempts
GET    /api/aptitude/learning/attempts
GET    /api/aptitude/learning/progress
POST   /api/aptitude/learning/study-time
GET    /api/aptitude/learning/bookmarks
POST   /api/aptitude/learning/bookmarks
DELETE /api/aptitude/learning/bookmarks/{question_id}
```

Previous topic-wise PDFs remain available from the `frontend/public/aptitude-pdfs` directory. They can be regenerated from the question bank with `python generate_aptitude_pdfs.py` in the backend folder.

### Placement Management

Students can browse eligible placement drives and apply to them. TPO users can manage companies, create drives, define eligibility criteria, and view reports.

Relevant routes:

- `backend/app/api/routes/companies.py`
- `backend/app/api/routes/drives.py`
- `backend/app/api/routes/reports.py`

### Readiness Score

The readiness score combines the main assessment areas:

```text
30% Resume
30% Interview
20% Group Discussion
20% Aptitude
```

The score is updated when a student completes an assessment.

## Local Ollama Configuration

Configuration is defined in `backend/app/core/config.py`.

Default values:

```text
OLLAMA_URL=http://127.0.0.1:11434
OLLAMA_MODEL=llama3
```

You can override them with environment variables:

```powershell
$env:OLLAMA_URL = "http://127.0.0.1:11434"
$env:OLLAMA_MODEL = "llama3"
```

Start Ollama and download a model:

```powershell
ollama serve
ollama pull llama3
```

Ollama is optional. Resume scoring, fallback interview coaching, fallback resume questions, and fallback GD generation continue to work without it.

## TPO Email with Resend

The TPO sidebar's **Email Students** page supports custom messages and placement-drive announcements sent to students selected from the database. TPOs can search by name/email, filter by branch and minimum CGPA, and select matching students. Each student receives an individual email so recipient addresses are not exposed to other students. The current student schema does not store Grade 10, Grade 12, or undergraduate percentage values, so those filters are not available.

Configure these values in `backend/.env` or as deployment secrets:

```text
RESEND_API_KEY=your-resend-api-key
RESEND_FROM_EMAIL=PlaceMentor <no-reply@your-verified-domain.com>
```

Verify the sender domain in Resend before sending. The API key may use the existing `resend.api_key` setting name or `RESEND_API_KEY`; the sender address must be configured as `RESEND_FROM_EMAIL`. Without both settings, the send endpoint returns a configuration error rather than reporting false success.

TPO-only API routes:

```text
GET  /api/mail/drives
GET  /api/mail/students
POST /api/mail/send
```

## Deployment

The backend has optional spaCy, scikit-learn, and LanguageTool integrations with
in-code fallbacks. The root `vercel.json` configures the frontend and backend as
Vercel services in one project. The Vercel backend uses `backend/requirements.txt`,
which intentionally excludes optional heavy ML packages to stay under the serverless
function size limit. Resume analysis uses its built-in keyword/scoring fallback and
interview grammar uses basic checks in this deployment.

Configure these project environment variables before deployment:

```text
DATABASE_URL=<your PostgreSQL connection string>
SECRET_KEY=<a long random secret>
RESEND_API_KEY=<optional Resend API key>
RESEND_FROM_EMAIL=<optional sender on a Resend-verified domain>
```

The top-level `/api/*` rewrite exposes the backend API on the same origin; all
other paths are served by the frontend. The browser client uses `/api` in production
and `http://localhost:8000/api` in local Vite development. No service binding is
needed because the frontend calls the public same-origin API route from the browser,
not the backend from a server-side runtime. Uploaded resumes use temporary
serverless storage and will not persist; configure object storage before relying
on resume uploads in production.

Alternatively, deploy the full optional ML environment to Render using the
repository-root `render.yaml` Blueprint; it installs `backend/requirements-ml.txt`.

For Render:

1. Create a Blueprint from this repository and provide `DATABASE_URL`
   using the PostgreSQL connection string in Render's environment settings.
2. Render generates `SECRET_KEY`. Set `CORS_ORIGINS` to the exact deployed frontend
   origin (for example, `https://your-project.vercel.app`, without a trailing slash).
3. If TPO email is enabled, set `RESEND_API_KEY` and a sender address verified with
   Resend as `RESEND_FROM_EMAIL`.
4. Deploy the frontend on Vercel from the `frontend` directory and set
   `VITE_API_URL=https://placementor-api.onrender.com/api` (replace the hostname
   with the Render service URL).
5. Redeploy both services after setting environment variables.

The free Render service may sleep when idle and take longer to respond on its first
request. Its local filesystem is ephemeral; uploaded resumes are not durable across
service restarts, so production resume storage should use persistent/object storage.

## Installation and Running

### Backend Setup

From the project root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-ml.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URLs:

```text
API: http://127.0.0.1:8000
Swagger documentation: http://127.0.0.1:8000/docs
Health check: http://127.0.0.1:8000/api/health
```

### Frontend Setup

Open another terminal:

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Frontend URL:

```text
http://127.0.0.1:5173
```

Production build:

```powershell
npm run build
```

## Seeded Test Accounts

The seed data is defined in `backend/app/seed.py`.

TPO account:

```text
Email: tpo@placementor.ai
Password: password123
```

Student accounts:

```text
rahul@example.com
priya@example.com
amit@example.com
neha@example.com
vikram@example.com
```

All seeded student accounts use:

```text
Password: password123
```

## Important API Endpoints

```text
POST /api/auth/login
POST /api/auth/signup
GET  /api/auth/me

POST /api/resume/analyze
GET  /api/resume/my-scores
POST /api/resume/audit-question

POST /api/interview/start
POST /api/interview/{session_id}/answer
GET  /api/interview/{session_id}/report
GET  /api/interview/local-status

GET  /api/gd/topics
POST /api/gd/analyze-company
POST /api/gd/start
POST /api/gd/{session_id}/turn
GET  /api/gd/{session_id}/report

GET  /api/aptitude/categories
GET  /api/aptitude/questions
POST /api/aptitude/submit

GET  /api/readiness/me
GET  /api/drives
POST /api/drives/{drive_id}/apply
```

## Database Models

The database stores:

- Users
- Students
- Companies
- Placement drives
- Registrations
- Resume scores
- Interview sessions
- GD sessions
- Aptitude results
- Notifications
- Readiness scores

Database setup is handled by `backend/app/core/database.py`. By default, the backend uses
`backend/placementor.db` for SQLite. To use Supabase:

1. Copy `backend/.env.example` to `backend/.env`.
2. Set `DATABASE_URL` to your Supabase PostgreSQL connection URI. Use the pooler values
   from Supabase, include `?sslmode=require`, and URL-encode special characters in the
   password. Keep `.env` private and never commit it.
3. Install backend requirements and run `python migrate_sqlite_to_postgres.py` from the
   `backend` directory. The migration copies the existing SQLite rows and stops if the
   Supabase database already contains application data.
4. Start the backend as usual. The same SQLAlchemy models and API are used with either
   database.

## Troubleshooting

### Resume analysis fails

Confirm both services are running and refresh the frontend. The backend health endpoint should return:

```json
{"status":"ok"}
```

The resume analyzer accepts `.pdf`, `.docx`, `.doc`, and `.txt` files up to 10 MB.

### Ollama is unavailable

The application still works with fallback logic. To enable local model generation:

```powershell
ollama serve
ollama pull llama3
```

The GD and interview pages show whether local model support is active.

### Microphone does not work

Use a Chromium-based browser such as Chrome or Edge and allow microphone access. Typed answer fields remain available when browser speech recognition is unavailable.

## Development Notes

- Keep frontend API calls in `frontend/src/api/client.js`.
- Keep backend route logic in `backend/app/api/routes`.
- Keep ML logic in `backend/app/ml`.
- Keep database models in `backend/app/models`.
- Keep request and response schemas in `backend/app/schemas`.
- Do not add cloud API keys for local-only AI features.
- Ollama failures should continue to use the existing fallback behavior.
