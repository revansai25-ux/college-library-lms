# Free Deployment Guide (Rs. 0 / $0 — No Credit Card Required)

Deploy your **College Library Management System** publicly so classmates, faculty, and AAT examiners can access it from any phone or laptop using **one single HTTPS link**.

## Free Stack Used
- **PostgreSQL Database (Free Forever)**: [Neon.tech](https://neon.tech) (0.5 GB serverless PostgreSQL, never expires) — or [Supabase](https://supabase.com) (500 MB free PostgreSQL).
- **Full-Stack Web Server (Free Forever)**: [Render.com](https://render.com) Free Web Service serving **both** the Express API (`/api/*`) and the compiled React app (`frontend/dist`) from one URL (`https://<your-app>.onrender.com`).

> **Automatic Setup**: On first boot against an empty Neon/Supabase database, `backend/src/server.js` automatically runs `01_schema.sql`, `02_views_and_triggers.sql`, `03_seed_data.sql`, and `04_schema_modification.sql` so all 16 tables, views, triggers, stored procedures, GIN index, and sample data are created automatically!

---

## Step 1: Create a Free PostgreSQL Database (2 minutes)

### Option A: Neon.tech (Fastest, Recommended)
1. Sign up free at **https://neon.tech** (using GitHub or Google — no credit card required).
2. Click **Create Project** → Name it `lms-db` → Select PostgreSQL 17/18 → Region: Singapore (`ap-southeast-1`, lowest latency from India).
3. Copy the **Connection String** (`DATABASE_URL`), which looks like:
   ```text
   postgresql://neondb_owner:xxxxxxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

### Option B: Supabase (Alternative)
1. Sign up free at **https://supabase.com** → **New Project** → Name `lms-db`.
2. Go to **Connect → Connection String → Transaction / Session Pooler (URI)** and copy the `postgresql://...` URL (replace `[YOUR-PASSWORD]` with your project DB password).

---

## Step 2: Upload the Project to GitHub (2 minutes)

`.gitignore` is already configured so `backend/.env` (your local Postgres password) and `node_modules/` are **never** uploaded.

1. Create a new repository on **https://github.com/new** named `college-library-lms` (Public or Private).
2. If you have **Git** installed, run in PowerShell:
   ```powershell
   cd C:\Users\revan\OneDrive\Desktop\lms
   git init
   git add .
   git commit -m "Deployable College Library Management System (DBMS Project)"
   git branch -M main
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/college-library-lms.git
   git push -u origin main
   ```
   *(If Git is not installed on your PC, you can install it from https://git-scm.com/download/win or upload the project folder via GitHub Desktop.)*

---

## Step 3: Deploy Free on Render.com (3 minutes)

1. Sign up free at **https://render.com** with your GitHub account (no credit card required).
2. Click **New + → Web Service** (or **Blueprint** to auto-read `render.yaml`) and select your `college-library-lms` repository.
3. Verify these settings:
   - **Runtime**: `Node`
   - **Instance Type**: `Free ($0/month)`
   - **Build Command**: `npm run render-build`
   - **Start Command**: `npm start`
4. Under **Environment Variables**, click **Add Environment Variable**:
   - **Key**: `DATABASE_URL`
   - **Value**: *(paste the `postgresql://...` connection string from Step 1)*
5. Click **Create Web Service**.

Render will install dependencies, compile `frontend/dist`, start Express, auto-initialize your PostgreSQL schema + views + triggers + procedures + seed data, and give you a live HTTPS link such as:
```text
https://college-library-lms.onrender.com
```

> **Free Tier Note**: Render's free tier puts the web service to sleep after 15 minutes of inactivity. The first visitor after a break waits ~30–45 seconds while it wakes up; open the link 1 minute before your viva demo so it is warm and instant!
