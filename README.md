# PulseWorks AI — Backend

Express + MongoDB + Socket.IO API for **PulseWorks AI**, a team workspace with authentication, role-based access control (Admin / Member), tasks, Cloudinary file attachments, live chat, real-time notifications, activity feed, and Gemini AI task summaries.

## Tech Stack

- **Runtime / Framework:** Node.js 20+, Express 5
- **Database:** MongoDB with Mongoose
- **Auth & Security:** JWT in HttpOnly cookies, bcrypt, Helmet, CORS, express-rate-limit, Zod validation
- **Real-time:** Socket.IO (authenticated with JWT cookie)
- **Uploads:** Multer + Cloudinary (authenticated uploads, PNG/JPG/WEBP/PDF up to 5 MB)
- **AI:** Google Gemini (`@google/genai`)
- **Logging & Testing:** Winston (`logs/`), Jest + Supertest

## Folder Structure

```text
backend/
├── .env.example
├── package.json
├── src/
│   ├── config/        # env, db, logger (Winston), cloudinary
│   ├── controllers/   # auth, user, task, ai, notification, chat, activity
│   ├── middleware/    # auth (JWT + roles), validate (Zod), rate limiters, upload, error handler
│   ├── models/        # User, Task, Message, Notification, Activity
│   ├── routes/        # API route modules
│   ├── sockets/       # Socket.IO server (JWT auth, presence, private messages)
│   ├── utils/         # AppError, realtime helpers
│   ├── validators/    # Zod schemas
│   ├── app.js         # Express app
│   └── server.js      # HTTP + Socket.IO entrypoint
└── tests/
    └── api.test.js    # Jest + Supertest API tests
```

## Setup

1. Ensure Node.js 20+ and MongoDB (local or Atlas) are available.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` from `.env.example` and fill in your values:
   ```bash
   copy .env.example .env
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   Or start in production mode:
   ```bash
   npm start
   ```
5. Run API tests:
   ```bash
   npm test
   ```

## Environment Variables (`.env`)

| Key | Example | Notes |
| --- | --- | --- |
| `PORT` | `5000` | API port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed origin for CORS and Socket.IO |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/pulseworks` | Local or Atlas MongoDB URI |
| `JWT_SECRET` | long random string | Signs login tokens |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | from Cloudinary dashboard | For task attachments |
| `GEMINI_API_KEY` | from Google AI Studio | For AI task summaries |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Optional |
| `NODE_ENV` | `development` | Use `production` for HTTPS-only cookies |

## API Endpoints (`/api`)

- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- **Users:** `GET /users`, `GET /users/:id`, `PATCH /users/:id`, `GET /users/:id/tasks`, `GET /users/directory`, `GET/PATCH /users/me/profile`, `PATCH /users/me/password`
- **Tasks:** `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`, `GET /tasks/stats`, `PATCH /tasks/:id/assign`, `GET /tasks/assigned`
- **Uploads:** `POST /tasks/:id/attachments`, `DELETE /tasks/:id/attachments/:attachmentId`
- **AI:** `POST /ai/tasks/:id/summary`
- **Notifications:** `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`
- **Chat & Activity:** `GET /chat/contacts`, `GET /chat/:userId`, `GET /activity`
