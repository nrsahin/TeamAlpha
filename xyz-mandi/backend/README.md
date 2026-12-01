# XYZ Mandi backend (Flask + Aiven PostgreSQL + Gmail OTP)

## 1. Gmail OTP (Google SMTP)
Google account → Security → turn on 2-Step Verification → App passwords → create one.
Put it in MAIL_APP_PASSWORD (16 chars, no spaces). Your normal Gmail password will not work.

## 2. Aiven
Aiven console → your PostgreSQL service → download the CA certificate (ca.pem). Copy the Service URI into DATABASE_URL.
The backend refuses to start on PostgreSQL unless DB_CA_CERT_PATH points to the file, and connects with sslmode=verify-full.

## 3. Local run
    cd backend && python -m venv venv && source venv/bin/activate   (Windows: venv\Scripts\activate)
    pip install -r requirements.txt
    cp ../.env.example .env        # fill in values; set MAIL_DEBUG=1 to print OTPs in the console instead of emailing
    flask --app wsgi seed          # creates tables + demo data + demo accounts
    python run.py                  # http://127.0.0.1:5000/api/health
Without DATABASE_URL it falls back to a local SQLite file, handy for quick tests.

## 4. PythonAnywhere
1. Open a Bash console: `git clone <repo>` then `cd xyz-mandi/backend && python3.11 -m venv ~/venv && source ~/venv/bin/activate && pip install -r requirements.txt`
2. Upload ca.pem to `/home/YOUR_USERNAME/certs/aiven-ca.pem`.
3. Create a `.env` in `backend/` (same keys as .env.example; MAIL_DEBUG=0; FRONTEND_ORIGIN=https://YOURNAME.github.io, no trailing slash or path).
4. Run once: `flask --app wsgi seed`
5. Web tab → Add a new web app → Manual configuration → Python 3.11. Set virtualenv to `/home/YOUR_USERNAME/venv`.
6. Edit the WSGI file:
       import sys
       sys.path.insert(0, '/home/YOUR_USERNAME/xyz-mandi/backend')
       from wsgi import app as application
7. Reload. Test: https://YOUR_USERNAME.pythonanywhere.com/api/health
Note: outbound access to Aiven PostgreSQL requires a paid PythonAnywhere plan; Gmail SMTP (smtp.gmail.com:587) is on the free-plan allowlist.

## API
POST /api/auth/register {name,email,password,role}  → sends OTP
POST /api/auth/verify-otp {email,otp}               → {token,user}
POST /api/auth/resend-otp {email}
POST /api/auth/login {email,password}               → {token,user} (403 + needs_otp if unverified)
GET  /api/auth/me   (Bearer token)
GET  /api/crops, /districts, /mandis?district_id=
GET  /api/prices?crop_id=&district_id=&mandi_id=
GET  /api/prices/trends?crop_id=&mandi_id=&days=30
GET  /api/prices/compare?crop_id=&mandi_ids=1,2,3&quantity=50&distances=20,45,80&cost_per_km=12   (or &transport_costs=a,b,c)
GET/POST/PUT/DELETE /api/alerts  (Bearer token)
Demo accounts (pre-verified): farmer@/trader@/admin@xyzmandi.demo, password Demo@123
