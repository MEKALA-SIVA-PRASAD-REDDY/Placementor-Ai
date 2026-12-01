# PlaceMentor AI

PlaceMentor AI is an AI-powered placement management and career-readiness platform for students and Training and Placement Officers (TPOs). It combines placement drives, resume analysis, voice auditing, mock interviews, group discussions, aptitude practice, notifications, and readiness scoring in a single unified Node.js + Vite application.

## Technology Stack

- **Frontend**: React 19, Vite, React Router, Tailwind CSS v3, Axios, Lucide React, Recharts, Web Speech API
- **Backend**: Node.js, Express (`server.js` + `server/app.js`, Vercel serverless entry `api/index.js`)
- **AI Integrations**: Google Gemini (`@google/genai`, `gemini-2.5-flash` via `GEMINI_API_KEY`) and optional Ollama Cloud/local support (`OLLAMA_API_KEY`, `OLLAMA_URL`, `OLLAMA_MODEL`), with built-in deterministic fallbacks

## Project Structure

```text
.
├── api/index.js            Vercel serverless API entry
├── data/                   Question and GD topic banks
├── dist/                   Unified Vite production build output
├── frontend/
│   ├── index.html          App HTML entry
│   ├── public/             PWA manifest, icons, service worker, PDFs
│   └── src/                React application source
├── server/                 Express routes, auth, store, ML/AI helpers
├── server.js               Unified dev (Vite middleware) & production server (port 3000)
├── package.json            Single root dependency manifest and scripts
├── vite.config.js          Vite config outputting to ./dist
├── tailwind.config.js      Tailwind theme & content config
├── postcss.config.js       PostCSS config
└── vercel.json             Single-project Vercel deployment config
```

## Single-Deployment Setup & Running

Install dependencies once from the repository root:

```bash
npm install
```

Copy `.env.example` to `.env` (gitignored) and set any secrets you want to enable:

```env
SECRET_KEY=
GEMINI_API_KEY=
OLLAMA_API_KEY=
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_FROM_EMAIL=
RESEND_API_KEY=
RESEND_FROM_EMAIL=
```

Run locally (unified Express API + Vite frontend on `http://localhost:3000`):

```bash
npm run dev
```

Build and run in production mode:

```bash
npm run build
npm start
```

Lint frontend source:

```bash
npm run lint
```

## Vercel Single-Project Deployment

`vercel.json` builds the frontend via `npm run build` into `dist/` and routes `/api/*` to `api/index.js` on the same origin. Add `SECRET_KEY` and `GEMINI_API_KEY` (plus `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` for TPO Mail, or optional `OLLAMA_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`) in Vercel Project Environment Variables before deploying.

## Seeded Test Accounts

- **TPO**: `tpo@placementor.ai` / `password123`
- **Students**: `rahul@example.com`, `priya@example.com`, `heyrock13@gmail.com`, `amit@example.com`, `neha@example.com`, `vikram@example.com` / `password123`
