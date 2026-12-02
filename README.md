<h1 align="center">&lt;/&gt; InterviewZ</h1>

<p align="center">Live coding interviews: problem, code editor, video call and chat in one room.</p>

![Demo App](/frontend/public/screenshot-for-readme.png)

✨ Highlights:

- 🧑‍💻 VSCode-Powered Code Editor
- 🔐 Authentication via Clerk
- 🎥 Video interview rooms: one interviewer (whoever creates the room) and 1–10 candidates
- 🖥️ Mandatory full-screen sharing for candidates; the interviewer sees every candidate's screen
- 🚩 Proctoring alerts: tab switches, leaving the window, stopped screen share and large pastes are flagged live and logged
- ⇄ Code sync toggle: one shared editor, or private editors the interviewer can watch per candidate
- 🧭 Dashboard with Live Stats
- 🔊 Mic & Camera Toggle
- 💬 Real-time Chat Messaging
- ⚙️ Secure Code Execution in Isolated Environment
- 🎯 Auto Feedback — Success / Fail based on test cases
- 🎉 Confetti on Success + Notifications on Fail
- 📚 51 problems (Easy / Medium / Hard) in JavaScript, Python and Java; the interviewer can switch problems mid-session
- 🧩 Practice Problems Page (solo coding mode)
- 🔒 Seat limit per room (set when the room is created)
- 🧠 Background Jobs with Inngest (async tasks)
- 🧰 REST API with Node.js & Express
- ⚡ Data Fetching & Caching via TanStack Query
- 🤖 CodeRabbit for PR Analysis & Code Optimization
- 🧑‍💻 Git & GitHub Workflow (branches, PRs, merges)
- 🚀 Deployment on Sevalla (free-tier friendly)

---

## 🧪 .env Setup

### Backend (`/backend`)

```bash
PORT=3000
NODE_ENV=development

DB_URL=your_mongodb_connection_url

INNGEST_EVENT_KEY=your_inngest_event_key
INNGEST_SIGNING_KEY=your_inngest_signing_key

STREAM_API_KEY=your_stream_api_key
STREAM_API_SECRET=your_stream_api_secret

CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key

CLIENT_URL=http://localhost:5173
```

### Frontend (`/frontend`)

```bash
VITE_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key

VITE_API_URL=http://localhost:3000/api

VITE_STREAM_API_KEY=your_stream_api_key

# optional: self-hosted Judge0 instance (defaults to https://ce.judge0.com)
# VITE_JUDGE0_URL=https://your-judge0-host
```

---

## 🔧 Run the Backend

```bash
cd backend
npm install
npm run dev
```

---

## 🔧 Run the Frontend

```bash
cd frontend
npm install
npm run dev
```
