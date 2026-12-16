from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

class Settings(BaseSettings):
    app_name: str = "NFC MEDICAL ID API"
    environment: str = "development"
    database_url: str = "sqlite:///./nfc_medical_id_dev.db"
    secret_key: str = "development-only-change-this-secret-key"
    access_token_minutes: int = Field(default=30, ge=1, le=60)
    cors_origins: str = (
        "http://localhost:5500,http://127.0.0.1:5500,"
        "http://localhost:8765,http://127.0.0.1:8765"
    )
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def validate_runtime_config(self) -> None:
        if self.environment.strip().casefold() not in {"prod", "production"}:
            return
        if (
            self.secret_key == "development-only-change-this-secret-key"
            or self.secret_key.strip().lower().startswith(("replace-", "change-this", "development"))
            or len(self.secret_key.encode("utf-8")) < 32
        ):
            raise RuntimeError("Production requires a non-placeholder SECRET_KEY of at least 32 bytes.")
        if self.database_url.startswith("sqlite"):
            raise RuntimeError("Production requires a non-SQLite DATABASE_URL.")
        if any(origin == "*" or not origin.startswith("https://") for origin in self.cors_origin_list):
            raise RuntimeError("Production CORS_ORIGINS must contain only HTTPS origins.")

settings = Settings()
