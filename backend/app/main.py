"""
LEXORA FastAPI Application Entrypoint.

What: Initializes the FastAPI app, database schema/seed data, CORS middleware,
      API v1 routers, and health/root diagnostic endpoints.
Why: Centralizes HTTP routing and startup lifecycle management in one ASGI app
     so both local Uvicorn (`run_lexora.*`) and Docker containers run identically.
Used by: Uvicorn (`uvicorn app.main:app`) and `TestClient(app)` in pytest.
"""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.init_db import init_db
from app.models.user import UserSession
from app.api import auth, documents, analysis, chat, reports, voice

# Ensure database schema & seed data exist before handling requests
init_db()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs startup initialization and closes leftover active sessions from prior server runs."""
    init_db()
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        db.query(UserSession).filter(UserSession.revoked_at.is_(None)).update(
            {"revoked_at": now}, synchronize_session=False
        )
        db.commit()
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="LEXORA — AI Legal Companion: Multilingual Document Simplification, Risk & Missing-Clause Detection for Citizens",
    openapi_url="/api/v1/openapi.json",
    lifespan=lifespan,
)

# CORS setup — restricts browser cross-origin access to trusted local/configured origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Routers under /api/v1
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(documents.router, prefix=settings.API_V1_STR)
app.include_router(analysis.router, prefix=settings.API_V1_STR)
app.include_router(chat.router, prefix=settings.API_V1_STR)
app.include_router(reports.router, prefix=settings.API_V1_STR)
app.include_router(voice.router, prefix=settings.API_V1_STR)

@app.get("/health")
def health_check():
    """Lightweight liveness probe used by Docker HEALTHCHECK and deployment monitors."""
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "supported_languages": settings.SUPPORTED_LANGUAGES
    }

@app.get("/")
def root():
    """Human-friendly API root banner pointing developers to Swagger docs (/docs)."""
    return {
        "message": "Welcome to LEXORA Legal Intelligence API",
        "tagline": "Understand Your Rights. Understand Your Documents.",
        "documentation": "/docs"
    }
