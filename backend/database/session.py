from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool
from core.config import settings

Base = declarative_base()


def _build_engine():
    db_url = settings.DATABASE_URL
    connect_args = {}

    if db_url.startswith("postgresql"):
        # Normalize postgres:// to postgresql+psycopg2:// if needed
        if db_url.startswith("postgres://"):
            db_url = db_url.replace("postgres://", "postgresql+psycopg2://", 1)

        ca_path = settings.resolve_ssl_ca_path()
        if ca_path:
            connect_args["sslmode"] = "verify-full"
            connect_args["sslrootcert"] = ca_path
        elif "sslmode=" not in db_url:
            connect_args["sslmode"] = "require"

        # NullPool is ideal for Vercel serverless functions to prevent connection exhaustion on Aiven
        return create_engine(
            db_url,
            connect_args=connect_args,
            poolclass=NullPool,
            pool_pre_ping=True,
        )

    # Local SQLite fallback for isolated testing
    return create_engine(
        db_url,
        connect_args={"check_same_thread": False},
    )


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
