"""
Pydantic schemas for the Revenue Intelligence Engine.
Defines request/response models for the API and internal data structures.
"""

from pydantic import BaseModel, Field
from typing import Optional, List
from enum import Enum
from datetime import datetime
import uuid


# ────────────────────────────────────────────────────────────
# Enums
# ────────────────────────────────────────────────────────────

class MatrixQuadrant(str, Enum):
    """BCG-inspired Menu Engineering Matrix quadrants."""
    STAR = "Star"           # High Margin, High Volume
    PUZZLE = "Puzzle"       # High Margin, Low Volume
    PLOWHORSE = "Plowhorse" # Low Margin, High Volume
    DOG = "Dog"             # Low Margin, Low Volume


class AnalysisStatus(str, Enum):
    """Status of an analysis job."""
    ACCEPTED = "accepted"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


# ────────────────────────────────────────────────────────────
# API Request / Response Models
# ────────────────────────────────────────────────────────────

class AnalyzeRequest(BaseModel):
    """Request body for POST /analyze."""
    restaurant_id: str = Field(
        ...,
        description="UUID of the restaurant to analyze",
        examples=["550e8400-e29b-41d4-a716-446655440000"]
    )
    webhook_url: Optional[str] = Field(
        default=None,
        description="Optional override for the webhook callback URL"
    )


class AnalyzeResponse(BaseModel):
    """Response for POST /analyze (202 Accepted)."""
    job_id: str = Field(
        description="Unique identifier for this analysis job"
    )
    status: AnalysisStatus = Field(
        default=AnalysisStatus.ACCEPTED,
        description="Current status of the job"
    )
    message: str = Field(
        default="Analysis job accepted and processing in background",
        description="Human-readable status message"
    )


class HealthResponse(BaseModel):
    """Response for GET /health."""
    status: str = "healthy"
    service: str = "revenue-intelligence-engine"
    version: str = "1.0.0"
    timestamp: datetime = Field(default_factory=datetime.utcnow)


# ────────────────────────────────────────────────────────────
# Internal Data Models
# ────────────────────────────────────────────────────────────

class MenuItemData(BaseModel):
    """Represents a menu item row fetched from the database."""
    id: str
    restaurant_id: str
    name: str
    description: Optional[str] = None
    selling_price: float
    cogs: float
    sales_count: int = 0
    category: Optional[str] = None
    is_active: bool = True


class MatrixResult(BaseModel):
    """A menu item enriched with computed analytics."""
    id: str
    name: str
    category: Optional[str] = None
    selling_price: float
    cogs: float
    contribution_margin: float = Field(
        description="Selling Price − COGS"
    )
    margin_percentage: float = Field(
        description="(Contribution Margin / Selling Price) × 100"
    )
    sales_count: int
    sales_velocity: float = Field(
        description="Normalized sales volume (0–100 scale)"
    )
    quadrant: MatrixQuadrant = Field(
        description="BCG matrix classification"
    )


class UpsellRule(BaseModel):
    """An AI-generated upsell/combo rule."""
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    trigger_item_id: str = Field(
        description="When this item is ordered..."
    )
    trigger_item_name: str
    suggest_item_id: str = Field(
        description="...suggest this item"
    )
    suggest_item_name: str
    expected_margin_boost: float = Field(
        description="Expected additional margin from this upsell (₹)"
    )
    reasoning: str = Field(
        description="LLM-generated explanation for why this pairing works"
    )
    is_active: bool = True


class MatrixSnapshot(BaseModel):
    """A point-in-time snapshot of the full menu matrix."""
    restaurant_id: str
    computed_at: datetime = Field(default_factory=datetime.utcnow)
    total_items: int
    stars: List[MatrixResult] = []
    puzzles: List[MatrixResult] = []
    plowhorses: List[MatrixResult] = []
    dogs: List[MatrixResult] = []
    avg_contribution_margin: float = 0.0
    median_margin_threshold: float = 0.0
    median_velocity_threshold: float = 0.0


# ────────────────────────────────────────────────────────────
# Webhook Models
# ────────────────────────────────────────────────────────────

class WebhookPayload(BaseModel):
    """Payload sent to Node.js server on analysis completion."""
    job_id: str
    restaurant_id: str
    status: AnalysisStatus
    matrix_summary: Optional[dict] = Field(
        default=None,
        description="Summary of the matrix computation results"
    )
    rules_count: int = Field(
        default=0,
        description="Number of upsell rules generated"
    )
    error: Optional[str] = Field(
        default=None,
        description="Error message if the analysis failed"
    )
    completed_at: datetime = Field(default_factory=datetime.utcnow)
