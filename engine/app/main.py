"""
Revenue Intelligence Engine — FastAPI Application Entry Point

This is the main entry point for the Python Revenue Engine microservice.
It sets up:
- FastAPI app with metadata for auto-generated docs
- CORS middleware for cross-origin requests from the frontend
- Health check endpoint
- Analysis router
- Startup/shutdown event handlers for logging
"""

import logging
from datetime import datetime
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers.analyze import router as analyze_router
from app.models.schemas import HealthResponse

# ────────────────────────────────────────────────────────────
# Logging Configuration
# ────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


# ────────────────────────────────────────────────────────────
# Lifespan (Startup / Shutdown)
# ────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Handle startup and shutdown events."""
    settings = get_settings()
    logger.info("=" * 60)
    logger.info("🧠 Revenue Intelligence Engine starting up...")
    logger.info(f"   Database: {settings.DATABASE_URL.split('@')[-1] if '@' in settings.DATABASE_URL else 'configured'}")
    logger.info(f"   Redis: {settings.REDIS_URL}")
    logger.info(f"   Webhook: {settings.WEBHOOK_CALLBACK_URL}")
    logger.info(f"   Gemini API: {'configured' if settings.GEMINI_API_KEY else '⚠️  NOT SET'}")
    logger.info("=" * 60)
    
    yield
    
    logger.info("🧠 Revenue Intelligence Engine shutting down...")


# ────────────────────────────────────────────────────────────
# FastAPI App Instance
# ────────────────────────────────────────────────────────────

app = FastAPI(
    title="🧠 Revenue Intelligence Engine",
    description=(
        "The analytical brain of the AI Restaurant Copilot. "
        "Computes contribution margins, classifies menu items into the "
        "BCG Menu Engineering Matrix (Stars, Puzzles, Plowhorses, Dogs), "
        "and generates AI-driven upsell/combo rules via Gemini 1.5 Flash."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)


# ────────────────────────────────────────────────────────────
# Middleware
# ────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",   # Next.js frontend
        "http://localhost:3001",   # Node.js voice server
        "*",                       # Allow all for hackathon dev
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ────────────────────────────────────────────────────────────
# Routes
# ────────────────────────────────────────────────────────────

# Include the analysis router
app.include_router(analyze_router)


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["System"],
    summary="Health Check",
    description="Returns the health status of the Revenue Engine.",
)
async def health_check():
    """Health check endpoint — confirms the engine is running."""
    return HealthResponse(
        timestamp=datetime.utcnow(),
    )


@app.get(
    "/",
    tags=["System"],
    summary="Root",
    description="Root endpoint with service information.",
)
async def root():
    """Root endpoint — displays service info."""
    return {
        "service": "Revenue Intelligence Engine",
        "version": "1.0.0",
        "description": "AI Restaurant Copilot — Menu Engineering & Upsell Rule Generator",
        "docs": "/docs",
        "health": "/health",
        "endpoints": {
            "POST /analyze": "Trigger menu analysis for a restaurant",
            "GET /health": "Health check",
            "GET /docs": "Interactive API documentation (Swagger UI)",
            "GET /redoc": "Alternative API documentation (ReDoc)",
        },
    }
