"""
Analyze Router — handles POST /analyze requests.

This endpoint accepts a restaurant_id, kicks off the full analysis pipeline
as a BackgroundTask, and immediately returns 202 Accepted so the caller
(BullMQ from Node.js) doesn't get blocked by HTTP timeouts.

Pipeline: Matrix Calculator → AI Strategist → Webhook Callback
"""

import uuid
import logging
from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.models.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    AnalysisStatus,
)
from app.services.matrix_calculator import MatrixCalculator
from app.services.ai_strategist import AIStrategist
from app.services.webhook_client import WebhookClient

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Analysis"])


async def _run_analysis_pipeline(
    job_id: str,
    restaurant_id: str,
    webhook_url: str | None = None,
):
    """
    Background task that orchestrates the full analysis pipeline:
    
    1. 📊 Matrix Calculator  — Compute contribution margins & classify quadrants
    2. 🤖 AI Strategist      — Generate upsell rules via Gemini 1.5 Flash
    3. 📡 Webhook Client     — Notify Node.js server of completion
    """
    logger.info(f"[Job {job_id}] Starting analysis pipeline for restaurant {restaurant_id}")

    webhook_client = WebhookClient(webhook_url=webhook_url)

    try:
        # ── Step 1: Matrix Computation ───────────────────────
        logger.info(f"[Job {job_id}] Step 1/3 — Computing Menu Engineering Matrix...")
        calculator = MatrixCalculator()
        snapshot, results = await calculator.run(restaurant_id)
        logger.info(
            f"[Job {job_id}] Matrix computed: "
            f"{len(snapshot.stars)} Stars, {len(snapshot.puzzles)} Puzzles, "
            f"{len(snapshot.plowhorses)} Plowhorses, {len(snapshot.dogs)} Dogs"
        )

        # ── Step 2: AI Strategy Generation ───────────────────
        logger.info(f"[Job {job_id}] Step 2/3 — Generating AI upsell strategies...")
        strategist = AIStrategist()
        rules = await strategist.run(restaurant_id, snapshot)
        logger.info(f"[Job {job_id}] Generated {len(rules)} upsell rules")

        # ── Step 3: Webhook Callback ─────────────────────────
        logger.info(f"[Job {job_id}] Step 3/3 — Sending success webhook...")
        await webhook_client.send_success(
            job_id=job_id,
            restaurant_id=restaurant_id,
            snapshot=snapshot,
            rules_count=len(rules),
        )

        logger.info(f"[Job {job_id}] ✅ Analysis pipeline completed successfully")

    except ValueError as e:
        # Expected errors (e.g., no menu items found)
        logger.warning(f"[Job {job_id}] Analysis failed (validation): {e}")
        await webhook_client.send_failure(
            job_id=job_id,
            restaurant_id=restaurant_id,
            error=str(e),
        )

    except Exception as e:
        # Unexpected errors
        logger.error(f"[Job {job_id}] Analysis pipeline failed with error: {e}", exc_info=True)
        await webhook_client.send_failure(
            job_id=job_id,
            restaurant_id=restaurant_id,
            error=f"Internal error: {str(e)}",
        )


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    status_code=202,
    summary="Trigger Menu Analysis",
    description=(
        "Accepts a restaurant_id and kicks off the full analytical pipeline "
        "in the background. Returns 202 Accepted immediately with a job_id. "
        "The pipeline computes the Menu Engineering Matrix, generates AI-driven "
        "upsell rules, and fires a webhook to the Node.js server on completion."
    ),
)
async def trigger_analysis(
    request: AnalyzeRequest,
    background_tasks: BackgroundTasks,
):
    """
    Trigger menu analysis for a restaurant.
    
    This is designed to be called by BullMQ from the Node.js Voice Orchestrator.
    The analysis runs asynchronously and results are delivered via webhook.
    """
    # Validate restaurant_id format
    try:
        uuid.UUID(request.restaurant_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid restaurant_id format: {request.restaurant_id}. Must be a valid UUID.",
        )

    # Generate a unique job ID
    job_id = str(uuid.uuid4())

    logger.info(
        f"Received analysis request — "
        f"restaurant_id: {request.restaurant_id}, job_id: {job_id}"
    )

    # Kick off the pipeline as a background task
    background_tasks.add_task(
        _run_analysis_pipeline,
        job_id=job_id,
        restaurant_id=request.restaurant_id,
        webhook_url=request.webhook_url,
    )

    return AnalyzeResponse(
        job_id=job_id,
        status=AnalysisStatus.ACCEPTED,
        message=f"Analysis job {job_id} accepted. Results will be delivered via webhook.",
    )
