# XYZ Mandi

West Bengal mandi price dashboard: compare mandi prices, see 30-day trends, and rank mandis by net profit after transport.
All prices are seeded DEMO DATA and are labelled as such in the app.

    xyz-mandi/
    ├── frontend/   static site (GitHub Pages): index.html + assets/
    └── backend/    Flask API (PythonAnywhere) + Aiven PostgreSQL + Gmail OTP

## Run locally
1. Backend: follow backend/README.md (set MAIL_DEBUG=1 to read OTP codes in the terminal; leave DATABASE_URL empty to use SQLite).
   If you ran an earlier version, delete backend/instance/dev.db first (a new column was added), then run `flask --app wsgi seed`.
2. Frontend: open the `frontend` folder with VS Code Live Server (port 5500).
3. Demo logins (password Demo@123): farmer@xyzmandi.demo, trader@xyzmandi.demo, admin@xyzmandi.demo

## Deploy
- Frontend: edit YOUR_USERNAME in frontend/assets/js/config.js, then publish the `frontend` folder on GitHub Pages.
- Backend: see backend/README.md (set FRONTEND_ORIGIN to your GitHub Pages origin, e.g. https://name.github.io).
