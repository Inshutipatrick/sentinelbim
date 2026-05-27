# SentinelBIM — Launch & Deployment Guide

**Author:** T. Inshuti Abed Patrick · Nankai University  
**Reference:** "IoT-BIM Proximity Detection for Construction Safety" (2026)

---

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Option A — Open Directly (Quickest)](#option-a--open-directly-no-server-needed)
3. [Option B — Node.js Backend (Full Features)](#option-b--nodejs-backend-full-stack)
4. [Option C — Python FastAPI Backend](#option-c--python-fastapi-backend)
5. [Option D — Docker (Production)](#option-d--docker-full-production-stack)
6. [Setting Up Gemini AI](#setting-up-gemini-ai)
7. [Deploy to GitHub](#deploy-to-github)
8. [Deploy Frontend to GitHub Pages](#deploy-frontend-to-github-pages-free-hosting)
9. [Demo Credentials](#demo-credentials)
10. [Troubleshooting](#troubleshooting)

---

## Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Node.js | ≥ 20 | `node --version` |
| Python | ≥ 3.11 | `python3 --version` |
| Docker | ≥ 24 | `docker --version` |
| Git | any | `git --version` |

---

## Option A — Open Directly (No Server Needed)

This is the **fastest way** to run the full frontend with all Phase 1–8 features:

```bash
# 1. Download the HTML file
# (use the sentinelbim-final.html from the project zip)

# 2. Open in browser — double-click the file OR:
open frontend/public/index.html          # macOS
start frontend/public/index.html         # Windows
xdg-open frontend/public/index.html     # Linux

# 3. On the login screen, choose a role and click Sign In
#    (no password needed in demo mode)
```

**What works without a server:**  
✓ Full 3D Digital Twin · Crane simulation · Evacuation pathfinding  
✓ All dashboards, charts, maps, analytics  
✓ Gemini NLP assistant (after setting your API key in Settings)  
✓ OSHA 300/301 export (CSV + print)  
✓ All 8 phases with simulated data  

**What requires the backend:**  
— Real database (PostgreSQL) · Live sensor ingest · Multi-user auth

---

## Option B — Node.js Backend (Full Stack)

### Step 1 — Clone and configure

```bash
git clone https://github.com/Inshutipatrick/sentinelbim.git
cd sentinelbim

# Copy environment config
cp .env.example .env
```

Open `.env` and fill in:
```env
GEMINI_API_KEY=AIza...          # from aistudio.google.com (free)
DB_PASSWORD=your_db_password
JWT_SECRET=a_long_random_string_here
```

### Step 2 — Start database and Redis

```bash
# Using Docker for the database only (recommended):
docker run -d --name sentinelbim-db \
  -e POSTGRES_DB=sentinelbim \
  -e POSTGRES_USER=sentinel \
  -e POSTGRES_PASSWORD=your_db_password \
  -p 5432:5432 \
  postgis/postgis:15-3.3-alpine

docker run -d --name sentinelbim-redis \
  -p 6379:6379 \
  redis:7-alpine
```

### Step 3 — Run migrations and seed data

```bash
# Wait ~5 seconds for Postgres to start, then:
docker exec -i sentinelbim-db psql -U sentinel -d sentinelbim \
  < database/migrations/001_initial_schema.sql

docker exec -i sentinelbim-db psql -U sentinel -d sentinelbim \
  < database/seeds/dev_seed.sql
```

### Step 4 — Install and start the backend

```bash
cd backend
npm install
npm run dev
# API running at: http://localhost:4000
# Sensor ingest at TCP: :4001
```

### Step 5 — Open the frontend

```bash
# In a new terminal, from project root:
npx serve frontend/public -p 3000
# OR simply open frontend/public/index.html in your browser
```

**You now have:**  
- Frontend: http://localhost:3000  
- API: http://localhost:4000  
- Health check: http://localhost:4000/health  

### Step 6 (optional) — Run the sensor simulator

```bash
# Sends synthetic UWB position packets to the backend
node scripts/simulate-sensors.js --workers 15 --hz 2
```

---

## Option C — Python FastAPI Backend

Use this if you prefer Python or want to avoid Node.js.

### Step 1 — Install Python dependencies

```bash
pip install -r requirements.txt
```

### Step 2 — Configure environment

```bash
cp .env.example .env
# Fill in: GEMINI_API_KEY, DB_HOST, DB_PASSWORD, JWT_SECRET
```

### Step 3 — Start database (same as Option B Step 2)

### Step 4 — Run migrations (same as Option B Step 3)

### Step 5 — Start the FastAPI server

```bash
# From project root:
uvicorn main:app --host 0.0.0.0 --port 4000 --reload

# API docs auto-generated at:
# http://localhost:4000/docs        (Swagger UI)
# http://localhost:4000/redoc       (ReDoc)
```

### Step 6 — Open the frontend

```bash
open frontend/public/index.html
```

---

## Option D — Docker (Full Production Stack)

```bash
# 1. Copy and configure env
cp .env.example .env
# Fill in: GEMINI_API_KEY, DB_PASSWORD, JWT_SECRET

# 2. Build and start all services
docker compose -f docker/docker-compose.yml up --build

# Services started:
#   PostgreSQL   → localhost:5432
#   Redis        → localhost:6379
#   Backend API  → localhost:4000
#   Frontend     → localhost:3000  ← open this
```

To stop:
```bash
docker compose -f docker/docker-compose.yml down
```

To view logs:
```bash
docker compose -f docker/docker-compose.yml logs -f backend
```

---

## Setting Up Gemini AI

The NLP assistant uses **Google Gemini 1.5 Flash**, which has a **free tier**  
(15 requests/minute, no credit card required).

### Get your free API key:

1. Go to **https://aistudio.google.com/app/apikey**
2. Click **"Create API key"**
3. Copy the key (starts with `AIza...`)

### Add to the application:

**Method 1 — Settings page (easiest):**
1. Open SentinelBIM → log in → click **Settings** in the sidebar
2. Find the **"Google Gemini API Key"** card at the top
3. Paste your key → click **Save Key**
4. Key is saved in your browser's localStorage permanently

**Method 2 — Environment file (backend mode):**
```env
# In .env:
GEMINI_API_KEY=AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXX
```

**Method 3 — Direct in browser console (testing only):**
```javascript
window.GEMINI_API_KEY = 'AIzaSyXXXXXX';
localStorage.setItem('sentinelbim_gemini_key', 'AIzaSyXXXXXX');
```

---

## Deploy to GitHub

### Step 1 — Create a new repository

```bash
# On GitHub.com: click "New repository"
# Name it: sentinelbim
# Set to Public (for GitHub Pages) or Private
# Do NOT initialize with README (you already have one)
```

### Step 2 — Initialize and push

```bash
cd sentinelbim

# Initialize git
git init
git add .
git commit -m "feat: SentinelBIM Phase 8 — Digital Twin + Intelligence Capstone

IoT-BIM Safety Platform with:
- Three.js 3D Digital Twin with crane swing simulation
- Evacuation pathfinding (steering behaviour)
- Gemini NLP assistant with scene control
- OSHA 300/301 regulatory export
- Full RBAC (Admin / Safety Officer / Engineer)
- PostgreSQL + PostGIS spatial database
- Node.js + FastAPI dual backend

Author: T. Inshuti Abed Patrick · Nankai University
Reference: IoT-BIM Proximity Detection for Construction Safety (2026)"

# Add your GitHub remote (replace YOUR_USERNAME)
git remote add origin https://github.com/YOUR_USERNAME/sentinelbim.git

# Push
git branch -M main
git push -u origin main
```

### Step 3 — Add secrets (for CI/CD)

In your GitHub repo: **Settings → Secrets and variables → Actions → New secret**

| Secret name | Value |
|---|---|
| `GEMINI_API_KEY` | Your Gemini API key (from aistudio.google.com) |
| `DB_PASSWORD` | Your database password |
| `JWT_SECRET` | A long random string |

### Step 4 — Enable GitHub Actions

The CI/CD pipeline (`.github/workflows/ci.yml`) runs automatically on every push:
- Runs backend unit + integration tests
- Validates HTML structure
- Builds Docker images
- Deploys frontend to GitHub Pages

View pipeline status at: `https://github.com/YOUR_USERNAME/sentinelbim/actions`

---

## Deploy Frontend to GitHub Pages (Free Hosting)

GitHub Pages gives you a free public URL for the frontend.  
The CI workflow deploys it automatically on every push to `main`.

### Manual setup (one-time):

1. Go to your repo → **Settings → Pages**
2. Under **Source**, select **"GitHub Actions"**
3. Push to `main` — the workflow will deploy automatically

Your app will be live at:  
**`https://YOUR_USERNAME.github.io/sentinelbim/`**

### Manual deploy (without CI):

```bash
# From project root:
git subtree push --prefix frontend/public origin gh-pages
```

---

## Demo Credentials

| Role | Email | Password | Access |
|------|-------|----------|--------|
| Administrator | admin@sentinelbim.io | demo1234 | Full access · All modules |
| Safety Officer | safety@sentinelbim.io | demo1234 | Alerts, workers, analytics, OSHA |
| Engineer | engineer@sentinelbim.io | demo1234 | BIM, sensors, equipment, 3D twin |

> In standalone mode (no backend), just select the role on the login screen and click Sign In — no password needed.

---

## Troubleshooting

**The page is blank after opening:**  
→ Open browser DevTools (F12) → Console tab → check for errors  
→ Try a different browser (Chrome or Firefox recommended)

**NLP assistant says "API unavailable":**  
→ Add your Gemini API key in Settings → Gemini API Key card  
→ Check the key is correct at aistudio.google.com

**Backend won't start — "Cannot connect to database":**  
→ Make sure Docker is running and the postgres container is healthy:  
```bash
docker ps | grep sentinelbim-db
docker exec sentinelbim-db pg_isready -U sentinel
```

**"Port 4000 already in use":**  
```bash
# Find and kill the process:
lsof -ti:4000 | xargs kill -9    # macOS/Linux
netstat -ano | findstr :4000     # Windows (then taskkill /PID <id> /F)
```

**GitHub Pages shows 404:**  
→ Go to repo Settings → Pages → confirm Source is "GitHub Actions"  
→ Check the Actions tab for deploy errors

**CORS errors in browser console:**  
→ In `.env`, set `FRONTEND_URL=http://localhost:3000` (match your actual URL)

---

## Quick Reference Commands

```bash
# Start everything with Docker
docker compose -f docker/docker-compose.yml up --build

# Start Node.js backend only
cd backend && npm run dev

# Start Python backend only
uvicorn main:app --reload --port 4000

# Run unit tests
cd backend && npx jest tests/unit

# Run E2E tests (needs Playwright)
npx playwright install chromium
npx playwright test tests/e2e/

# Simulate IoT sensors
node scripts/simulate-sensors.js --workers 15 --hz 2

# Push to GitHub
git add . && git commit -m "update" && git push
```
