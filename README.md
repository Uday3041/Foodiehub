# FoodieHub — Online Food Ordering Management System

A beginner-friendly full-stack college DBMS mini project built with **HTML, CSS, Vanilla JavaScript (Vite)** on the frontend, **Node.js + Express** on the backend, and **Supabase PostgreSQL** as the relational database.

---

## Project Architecture

```text
Fodiehub/
├── index.html                  # Customer Website (Menu, Search, Cart, Checkout, Orders, Profile)
├── admin.html                  # Admin Panel (Dashboard, CRUD Food/Categories, Orders, Customers, Payments)
├── vite.config.js              # Vite multi-page build + /api proxy to Express (localhost:5000)
├── vercel.json                 # Vercel frontend deployment config
├── render.yaml                 # Render backend deployment blueprint
├── .env.example                # Frontend environment variable template
├── src/
│   ├── api.js                  # Fetch helper, JWT token storage, image fallbacks
│   ├── main.js                 # Customer Website logic
│   ├── admin.js                # Admin Panel logic
│   └── style.css               # Shared Zomato-inspired white & red styles
├── docs/
│   └── DBMS_DOCUMENTATION.md   # ER diagram, 3NF proof, SQL queries, Viva Q&A
└── backend/
    ├── server.js               # Express app, CORS, route mounting, health check
    ├── db.js                   # PostgreSQL connection pool (pg) + testConnection()
    ├── inspectSchema.js        # Read-only script to inspect table columns & constraints
    ├── .env.example            # Backend environment variable template
    ├── .gitignore              # Keeps .env and node_modules out of Git
    ├── middleware/
    │   ├── authMiddleware.js   # JWT verification + role-based requireAdmin guard
    │   └── errorMiddleware.js  # 404 & PostgreSQL error code handler
    ├── controllers/            # Business logic & parameterized SQL queries
    └── routes/                 # Express REST endpoints (/api/*)
```

---

## Database Tables (Supabase PostgreSQL)

1. `users` (`user_id` PK)
2. `categories` (`category_id` PK)
3. `food` (`food_id` PK, `category_id` FK)
4. `orders` (`order_id` PK, `user_id` FK)
5. `order_items` (`order_item_id` PK, `order_id` FK, `food_id` FK)
6. `payments` (`payment_id` PK, `order_id` FK UNIQUE)

See [docs/DBMS_DOCUMENTATION.md](docs/DBMS_DOCUMENTATION.md) for the complete ER diagram, normalization proof, SQL queries, and viva notes.

---

## Local Setup Instructions

### 1. Configure Backend Environment (`backend/.env`)
Create `backend/.env` from `backend/.env.example`:

```env
PORT=5000
CLIENT_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://postgres.<project-ref>:<DB_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
JWT_SECRET=your_long_random_secret_key
JWT_EXPIRES_IN=7d
```

> **Where to get `DATABASE_URL`:** Open Supabase Dashboard → **Connect** → **URI** (choose **Session pooler** for IPv4 compatibility) and replace `[YOUR-PASSWORD]` with your database password.

### 2. Install Dependencies & Test Database Connection
```bash
# Install frontend dependencies
npm install

# Install backend dependencies
npm install --prefix backend

# Test PostgreSQL connection and check all 6 tables
npm run test-db --prefix backend
```

### 3. Run Locally
Open two terminals:

**Terminal 1 (Express Backend on port 5000):**
```bash
npm start --prefix backend
```

**Terminal 2 (Vite Frontend on port 5173):**
```bash
npm run dev
```

- Customer Website: `http://localhost:5173/`
- Admin Panel: `http://localhost:5173/admin.html`

---

## Deployment Guide

### Backend on Render
1. Push this repository to GitHub (never commit `.env` or `backend/.env`).
2. In Render, create a **New Web Service** connected to your GitHub repo.
3. Set **Root Directory** to `backend`, **Build Command** to `npm install`, and **Start Command** to `npm start`.
4. Add environment variables in Render:
   - `DATABASE_URL` = your Supabase Session Pooler URI
   - `JWT_SECRET` = strong random secret
   - `CLIENT_ORIGIN` = your deployed Vercel URL (e.g. `https://foodiehub.vercel.app`)

### Frontend on Vercel
1. In Vercel, import the same GitHub repository (root directory).
2. Add environment variable:
   - `VITE_API_URL` = `https://your-render-backend.onrender.com/api`
3. Deploy — `vercel.json` builds `dist/` with both `index.html` and `admin.html`.

---

## GitHub Setup Commands

```bash
git init
git add .
git status   # Confirm backend/.env and node_modules/ are NOT listed
git commit -m "Initial FoodieHub DBMS full-stack project"
git branch -M main
git remote add origin https://github.com/<your-username>/foodiehub.git
git push -u origin main
```
