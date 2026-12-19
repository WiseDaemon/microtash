import os
import secrets
from pathlib import Path
from typing import Optional, Union, List
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

class Settings:
    APP_NAME: str = "Microstash — The Mental Model Gym"
    APP_TAGLINE: str = "Stop hoarding ideas. Start wiring them into your brain."
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").strip().lower()
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))

    # Authentication & Session Security
    _raw_jwt_secret: str = os.getenv("JWT_SECRET", "").strip()
    if not _raw_jwt_secret:
        if ENVIRONMENT == "production":
            raise RuntimeError("CRITICAL: JWT_SECRET environment variable must be set in production.")
        # Ephemeral or dev-only secret; never ship a hardcoded secret in production
        _raw_jwt_secret = os.getenv("DEV_JWT_SECRET") or "dev_only_microstash_ephemeral_" + secrets.token_hex(16)
    JWT_SECRET: str = _raw_jwt_secret
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRY_DAYS: int = int(os.getenv("JWT_EXPIRY_DAYS", "30"))
    COOKIE_SECURE: bool = (
        os.getenv("COOKIE_SECURE", "").strip().lower() == "true"
        or ENVIRONMENT == "production"
    )

    # CORS Allowed Origins
    ALLOWED_ORIGINS: List[str] = [
        o.strip()
        for o in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:8000,http://127.0.0.1:8000,https://microtash.onrender.com,https://microstash.onrender.com"
        ).split(",")
        if o.strip()
    ]

    # Billing & Freemium Monetization (Stripe or local mock mode)
    STRIPE_SECRET_KEY: str = os.getenv("STRIPE_SECRET_KEY", "").strip()
    STRIPE_WEBHOOK_SECRET: str = os.getenv("STRIPE_WEBHOOK_SECRET", "").strip()
    STRIPE_PRICE_MONTHLY: str = os.getenv("STRIPE_PRICE_MONTHLY", "").strip()
    STRIPE_PRICE_YEARLY: str = os.getenv("STRIPE_PRICE_YEARLY", "").strip()
    BILLING_PROVIDER: str = os.getenv("BILLING_PROVIDER", "stripe" if STRIPE_SECRET_KEY else "mock").strip().lower()
    APP_BASE_URL: str = os.getenv("APP_BASE_URL", "http://localhost:8000").strip().rstrip("/")
    
    # API Keys
    NVIDIA_API_KEY: str = os.getenv("NVIDIA_API_KEY", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    
    # AI Engine Defaults
    DEFAULT_AI_PROVIDER: str = os.getenv("DEFAULT_AI_PROVIDER", "nvidia")
    NVIDIA_BASE_URL: str = "https://integrate.api.nvidia.com/v1"
    NVIDIA_MODEL: str = os.getenv("NVIDIA_MODEL", "nvidia/nemotron-3.5-lightning-30b-a3b")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    
    # Database (Defaults to SQLite; supports Supabase / Neon / PostgreSQL)
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
    
    # Cloud Storage (Supports Cloudflare R2 / AWS S3 / local fallback)
    STORAGE_BUCKET_URL: str = os.getenv("STORAGE_BUCKET_URL", "")
    
    # Paths
    BASE_DIR: Path = BASE_DIR
    DATA_DIR: Path = BASE_DIR / "data"
    AUDIO_DIR: Path = DATA_DIR / "audio"
    _db_path: Optional[Path] = None

    @property
    def DB_PATH(self) -> Path:
        """
        Dynamically resolves the active SQLite database path with strict priority:
        1. Explicit programmatic override on settings instance (e.g. settings.DB_PATH = ...)
        2. Environment variables: MICROSTASH_DB_PATH or TEST_DATABASE_PATH
        3. DATABASE_URL (if formatted as sqlite:///path/to/db)
        4. Default production database: data/microstash.db
        """
        if self._db_path is not None:
            return Path(self._db_path)

        env_override = os.getenv("MICROSTASH_DB_PATH") or os.getenv("TEST_DATABASE_PATH")
        if env_override:
            return Path(env_override)

        if self.DATABASE_URL and self.DATABASE_URL.startswith("sqlite:///"):
            return Path(self.DATABASE_URL.replace("sqlite:///", ""))

        return self.DATA_DIR / "microstash.db"

    @DB_PATH.setter
    def DB_PATH(self, value: Optional[Union[str, Path]]) -> None:
        """Allows test fixtures and CLI runners to dynamically switch database targets."""
        self._db_path = Path(value) if value is not None else None

settings = Settings()
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.AUDIO_DIR.mkdir(parents=True, exist_ok=True)
