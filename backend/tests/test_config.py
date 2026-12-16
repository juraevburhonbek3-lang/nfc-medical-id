import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_development_defaults_remain_available():
    settings = Settings(environment="development")
    settings.validate_runtime_config()
    assert settings.environment == "development"
    assert "http://127.0.0.1:8765" in settings.cors_origin_list


@pytest.mark.parametrize("duration", [0, 61])
def test_token_duration_must_be_between_one_and_sixty_minutes(duration):
    with pytest.raises(ValidationError):
        Settings(access_token_minutes=duration)


@pytest.mark.parametrize(
    "overrides",
    [
        {"secret_key": "development-only-change-this-secret-key"},
        {"secret_key": "short"},
        {"database_url": "sqlite:///./production.db"},
        {"cors_origins": "*"},
        {"cors_origins": "http://example.test"},
    ],
)
def test_production_rejects_unsafe_configuration(overrides):
    values = {
        "environment": "production",
        "secret_key": "a" * 40,
        "database_url": "postgresql+psycopg://user:pass@localhost/db",
        "cors_origins": "https://app.example.test",
        **overrides,
    }
    with pytest.raises(RuntimeError):
        Settings(**values).validate_runtime_config()


def test_production_accepts_explicit_safe_values():
    settings = Settings(
        environment="production",
        secret_key="a" * 40,
        database_url="postgresql+psycopg://user:pass@localhost/db",
        cors_origins="https://app.example.test",
        access_token_minutes=20,
    )
    settings.validate_runtime_config()


def test_production_startup_fails_closed(monkeypatch):
    from fastapi.testclient import TestClient

    from app.core.config import settings
    from app.main import app

    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "secret_key", "development-only-change-this-secret-key")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        with TestClient(app):
            pass
