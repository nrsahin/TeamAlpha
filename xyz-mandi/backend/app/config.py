import os
from datetime import timedelta
from dotenv import load_dotenv
load_dotenv()

def _db_url():
    url = os.getenv("DATABASE_URL", "sqlite:///dev.db")
    for old in ("postgres://", "postgresql://"):
        if url.startswith(old):
            url = "postgresql+psycopg2://" + url[len(old):]
    return url

class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-secret")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=12)
    SQLALCHEMY_DATABASE_URI = _db_url()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True, "pool_recycle": 280}
    FRONTEND_ORIGIN = [o.strip() for o in os.getenv("FRONTEND_ORIGIN", "http://localhost:5500,http://127.0.0.1:5500").split(",")]
    MAIL_USERNAME = os.getenv("MAIL_USERNAME", "")
    MAIL_APP_PASSWORD = os.getenv("MAIL_APP_PASSWORD", "")
    MAIL_DEBUG = os.getenv("MAIL_DEBUG", "0") == "1"
    OTP_TTL_MIN = 10

    if SQLALCHEMY_DATABASE_URI.startswith("postgresql"):
        _ca = os.getenv("DB_CA_CERT_PATH", "")
        if not os.path.isfile(_ca):
            raise RuntimeError("DB_CA_CERT_PATH must point to the Aiven CA certificate file")
        SQLALCHEMY_ENGINE_OPTIONS["connect_args"] = {"sslmode": "verify-full", "sslrootcert": _ca}
