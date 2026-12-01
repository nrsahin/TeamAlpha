# XYZ Mandi — Smart Agricultural Market Price Dashboard

**XYZ Mandi** is a full-stack agricultural market intelligence platform built for **small farmers**, **agri traders**, and **administrators** to compare crop prices (Minimum, Maximum, and Modal ₹/quintal) across Indian mandis, calculate net returns after transport costs, inspect historical price trends, and locate markets on interactive maps.

## Architecture & Deployment
- **Frontend:** Responsive HTML5, CSS3, Vanilla JS (ES6+), Chart.js, and Leaflet.js — ready for **GitHub Pages** or **Vercel Static Hosting** (`frontend/`).
- **Backend:** Python **FastAPI** + SQLAlchemy + Pydantic + bcrypt/JWT — configured for **Vercel Python Serverless Functions** (`backend/api/index.py`).
- **Database:** **Aiven PostgreSQL** with strict SSL/TLS CA certificate (`ca.pem`) verification.

---

## 1. Demo Sign-In Accounts (College Management Style Quick-Login)
Clicking any demo role button on `login.html` auto-fills credentials and authenticates against the backend (with an automatic offline/fallback demo mode if testing the static frontend before backend deployment):

| Role | Demo Email | Password | Dashboard Access |
| :--- | :--- | :--- | :--- |
| **Farmer** | `farmer@xyzmandi.demo` | `Farmer@123` | Best modal-price suggestions, transport net-profit calculator, saved favourites |
| **Agri Trader** | `trader@xyzmandi.demo` | `Trader@123` | Multi-mandi side-by-side comparison, price spread analytics, CSV export |
| **Administrator** | `admin@xyzmandi.demo` | `Admin@123` | Add/edit/delete mandi price records, bulk CSV import, audit logs |

---

## 2. Aiven PostgreSQL & CA Certificate Setup
1. Log in to your **Aiven Console** and open your PostgreSQL service.
2. Download the **CA Certificate (`ca.pem`)**.
3. Copy the **Service URI** (`postgres://avnadmin:...@...aivencloud.com:PORT/defaultdb`).
4. **Local Development:**
   - Place `ca.pem` at `backend/certs/ca.pem`.
   - Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `JWT_SECRET`.
5. **Vercel Production Deployment:**
   - Add `DATABASE_URL`, `JWT_SECRET`, and `CORS_ALLOWED_ORIGINS` in **Vercel Project Settings → Environment Variables**.
   - Paste the full text of `ca.pem` (including `-----BEGIN CERTIFICATE-----` and `-----END CERTIFICATE-----`) into the `DB_SSL_CA_CONTENT` environment variable. The backend automatically writes it to `/tmp/aiven-ca.pem` and enforces `ssl.CERT_REQUIRED` with hostname verification.

---

## 3. Local Setup & Seeding
```bash
# 1. Create virtual environment & install dependencies
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

# 2. Configure environment
cp .env.example .env
# Place your Aiven ca.pem inside backend/certs/ca.pem and update DATABASE_URL in .env

# 3. Seed demo users, West Bengal & pan-India mandis, crops, and verified sample prices
python backend/scripts/seed_demo.py

# 4. Run FastAPI server locally
uvicorn backend.api.index:app --reload --port 8000
```
Open `frontend/index.html` (or serve `frontend/` via `python -m http.server 5500 --directory frontend`).

---

## 4. Hosting Frontend on GitHub Pages + Backend on Vercel
1. **Deploy Backend to Vercel:** Push this repository to GitHub, import into Vercel, and set the environment variables (`DATABASE_URL`, `DB_SSL_CA_CONTENT`, `JWT_SECRET`, `CORS_ALLOWED_ORIGINS`). Note your Vercel URL (e.g., `https://xyz-mandi-api.vercel.app`).
2. **Point GitHub Pages Frontend to Vercel API:** Open `frontend/js/config.js` and set `PROD_API_BASE_URL` to `https://xyz-mandi-api.vercel.app/api`.
3. **Enable GitHub Pages:** In your GitHub repo settings → **Pages**, deploy from the `main` branch (`/frontend` folder or root).
