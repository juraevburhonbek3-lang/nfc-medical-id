from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.routes import router

@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_runtime_config()
    yield

app = FastAPI(title=settings.app_name, version="1.6.0", description="Учебный backend-прототип NFC MEDICAL ID", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])
app.include_router(router)

@app.get("/health")
def health():
    return {"status": "ok", "service": "nfc-medical-id-api", "environment": settings.environment}
