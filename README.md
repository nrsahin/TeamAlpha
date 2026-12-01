# XYZ Mandi — Agricultural Market Intelligence Platform

XYZ Mandi is an industry-grade agricultural market intelligence and net-profit optimization platform designed for farmers, agricultural traders, market researchers, and platform administrators. It connects a responsive, low-bandwidth-friendly Vanilla JS frontend (GitHub Pages) with a FastAPI + SQLAlchemy backend (Vercel) and a TLS-secured Aiven PostgreSQL database.

---

## Architecture Overview

```
GitHub Pages (Static Frontend: HTML5 / CSS3 / ES6+ / Chart.js)
        │
        │ HTTPS REST API (JWT Bearer Auth + Refresh Rotation)
        ▼
Vercel Serverless (Python 3.11+ / FastAPI / Pydantic / SQLAlchemy)
        │
        │ TLS Encrypted Connection (sslmode=verify-full + Aiven CA Cert)
        ▼
Aiven PostgreSQL 16 (13 Normalized Tables + Alembic Migrations)
```

---

## Project Structure

```text
xyz-mandi/
├── frontend/
│   ├── index.html              # Public Landing Page
│   ├── login.html              # Dedicated Sign-In with Quick Demo Logins
│   ├── register.html           # Role-Based Registration Page
│   ├── dashboard.html          # Role-Adaptive Dashboard (Farmer / Trader)
│   ├── crop-details.html       # Individual Crop Deep-Dive & 30-Day Trend
│   ├── compare.html            # Up-to-3 Mandi Comparison & Net Profit Engine
│   ├── alerts.html             # Price Alerts & Trigger History Manager
│   ├── admin.html              # Protected Administrator Console
│   ├── config.js               # Environment & API Endpoint Configuration
│   └── assets/
│       ├── css/styles.css      # Earth-Inspired Responsive Design System
│       └── js/
│           ├── api.js          # Fetch Client with Auto Token Refresh
│           ├── auth.js         # Session Management, RBAC & Demo Fillers
│           ├── utils.js        # INR Formatting, Net Profit Math, Debounce
│           ├── i18n.js         # Localization Foundation (EN / HI / BN ready)
│           ├── dashboard.js    # Farmer & Trader Dashboard Controller
│           ├── crop-details.js # Crop Analytics Controller
│           ├── compare.js      # Mandi Comparison Tray & Profit Calculator
│           ├── alerts.js       # Price Alert CRUD & Trigger History
│           └── admin.js        # Admin CRUD, CSV Import/Export & Freshness
├── backend/
│   ├── main.py                 # FastAPI Entry Point (Vercel Compatible)
│   ├── requirements.txt        # Python Dependencies
│   ├── api/                    # Modular REST API Routers
│   ├── core/                   # Config, Security (Argon2/JWT), Rate Limiting
│   ├── database/               # SQLAlchemy Engine (Aiven TLS) & Session
│   ├── models/                 # 13 Normalized SQLAlchemy ORM Models
│   ├── schemas/                # Pydantic Request/Response Schemas
│   ├── services/               # Profit Engine, Ingestion & Alert Evaluator
│   ├── migrations/             # Alembic Migration Environment & Initial Schema
│   └── seed/                   # Idempotent Demo Data & Account Seeder
├── tests/
│   └── test_api.py             # Pytest Integration & Profit Engine Suite
├── .env.example
├── .gitignore
└── vercel.json
```

---

## Local Setup & Development

### 1. Database Setup (Aiven PostgreSQL)
1. Create a PostgreSQL service on [Aiven Console](https://console.aiven.io/).
2. Download the **CA Certificate (`ca.pem`)** from the service overview page.
3. Copy `.env.example` to `.env` and populate `DATABASE_URL` and `JWT_SECRET_KEY`.
4. Place `ca.pem` in `backend/certs/ca.pem` (gitignored) OR encode it as base64 (`base64 -w 0 ca.pem`) into `AIVEN_CA_CERT_BASE64`.

### 2. Backend Setup
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Run Alembic Database Migrations
alembic upgrade head

# Seed Demo Users, Crops, Districts, Mandis & 30-Day Price History
python -m seed.seed_data

# Start FastAPI Server
uvicorn main:app --reload --port 8000
```
API Swagger docs will be available at `http://127.0.0.1:8000/docs`.

### 3. Frontend Setup
1. Update `frontend/config.js` if your backend URL differs from `http://127.0.0.1:8000/api`.
2. Serve `frontend/` using any static server (e.g., VS Code Live Server or Python):
```bash
cd frontend
python -m http.server 5500
```
Open `http://127.0.0.1:5500/index.html`.

---

## Preconfigured Demo Accounts

| Role | Email | Password | Capabilities |
|---|---|---|---|
| **Farmer** | `farmer@xyzmandi.demo` | `Demo@123` | Crop/district prices, net revenue calculator, 30-day trends, mandi comparison, price alerts |
| **Agricultural Trader** | `trader@xyzmandi.demo` | `Demo@123` | Multi-crop monitoring, district arbitrage ranking, commodity watchlist, bulk profit calculator |
| **Administrator** | `admin@xyzmandi.demo` | `Demo@123` | Full CRUD on crops/mandis/prices, user management, CSV data ingestion, data freshness monitor |

---

## Production Deployment

### Backend on Vercel
1. Push repository to GitHub (verify `.env` and `ca.pem` are ignored).
2. Import repository into Vercel.
3. Configure Environment Variables in Vercel Project Settings:
   - `DATABASE_URL` (Aiven URI with `?sslmode=verify-full`)
   - `AIVEN_CA_CERT_BASE64` (Base64-encoded contents of Aiven `ca.pem`)
   - `JWT_SECRET_KEY` (Strong 64-char secret)
   - `ALLOWED_ORIGINS` (Your GitHub Pages URL, e.g., `https://username.github.io`)
4. Deploy. Verify health check at `https://your-project.vercel.app/health`.

### Frontend on GitHub Pages
1. Edit `frontend/config.js` and set `PROD_API_BASE_URL` to your deployed Vercel URL (`https://your-project.vercel.app/api`).
2. In GitHub Repository **Settings → Pages**, deploy from branch `main` and folder `/frontend` (or use GitHub Actions to publish `frontend/`).
