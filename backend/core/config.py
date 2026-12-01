import os
import base64
import tempfile
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "XYZ Mandi"
    APP_ENV: str = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api"

    JWT_SECRET_KEY: str = "dev-insecure-change-in-production-64-chars-minimum-secret-key"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:5500,http://localhost:5500"

    DATABASE_URL: str = "sqlite:///./xyz_mandi_dev.db"
    AIVEN_CA_CERT_PATH: str = ""
    AIVEN_CA_CERT_BASE64: str = ""

    AUTH_RATE_LIMIT_PER_MINUTE: int = 20
    MARKET_DATA_MODE: str = "DEMO"

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> List[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]

    def resolve_ssl_ca_path(self) -> str | None:
        """
        Resolves Aiven CA certificate path either from a local file path
        or by decoding AIVEN_CA_CERT_BASE64 into /tmp for Vercel serverless runtime.
        """
        if self.AIVEN_CA_CERT_PATH and os.path.exists(self.AIVEN_CA_CERT_PATH):
            return self.AIVEN_CA_CERT_PATH

        if self.AIVEN_CA_CERT_BASE64:
            ca_target = os.path.join(tempfile.gettempdir(), "aiven_ca.pem")
            if not os.path.exists(ca_target):
                decoded = base64.b64decode(self.AIVEN_CA_CERT_BASE64)
                with open(ca_target, "wb") as f:
                    f.write(decoded)
            return ca_target

        return None


settings = Settings()
