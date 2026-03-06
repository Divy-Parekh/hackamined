"""
Webhook Client Service — sends async completion callbacks to Node.js.

After the Revenue Engine finishes analyzing a restaurant's menu,
this service fires a POST request to the Node.js Voice Orchestrator
with the analysis results. The Node.js server then pushes the update
to the frontend dashboard via SSE.

Features:
- Async HTTP via httpx
- Retry logic with exponential backoff (up to 3 attempts)
- Timeout handling
"""

import httpx
import logging
import asyncio
from typing import Optional

from app.models.schemas import (
    WebhookPayload,
    AnalysisStatus,
    MatrixSnapshot,
)
from app.config import get_settings

logger = logging.getLogger(__name__)


class WebhookClient:
    """
    Async HTTP client for sending analysis completion webhooks
    to the Node.js Voice Orchestrator.
    """

    def __init__(self, webhook_url: Optional[str] = None):
        self.settings = get_settings()
        self.webhook_url = webhook_url or self.settings.WEBHOOK_CALLBACK_URL
        self.max_retries = self.settings.WEBHOOK_MAX_RETRIES
        self.timeout = httpx.Timeout(10.0, connect=5.0)

    def _build_payload(
        self,
        job_id: str,
        restaurant_id: str,
        status: AnalysisStatus,
        snapshot: Optional[MatrixSnapshot] = None,
        rules_count: int = 0,
        error: Optional[str] = None,
    ) -> WebhookPayload:
        """Build the webhook payload."""
        matrix_summary = None
        if snapshot:
            matrix_summary = {
                "total_items": snapshot.total_items,
                "stars_count": len(snapshot.stars),
                "puzzles_count": len(snapshot.puzzles),
                "plowhorses_count": len(snapshot.plowhorses),
                "dogs_count": len(snapshot.dogs),
                "avg_contribution_margin": round(snapshot.avg_contribution_margin, 2),
                "median_margin_threshold": round(snapshot.median_margin_threshold, 2),
                "median_velocity_threshold": round(snapshot.median_velocity_threshold, 2),
            }

        return WebhookPayload(
            job_id=job_id,
            restaurant_id=restaurant_id,
            status=status,
            matrix_summary=matrix_summary,
            rules_count=rules_count,
            error=error,
        )

    async def send(
        self,
        job_id: str,
        restaurant_id: str,
        status: AnalysisStatus,
        snapshot: Optional[MatrixSnapshot] = None,
        rules_count: int = 0,
        error: Optional[str] = None,
    ) -> bool:
        """
        Send the webhook with retry logic.
        
        Uses exponential backoff: 1s, 2s, 4s between retries.
        Returns True if the webhook was successfully delivered.
        """
        payload = self._build_payload(
            job_id=job_id,
            restaurant_id=restaurant_id,
            status=status,
            snapshot=snapshot,
            rules_count=rules_count,
            error=error,
        )

        payload_dict = payload.model_dump(mode="json")

        for attempt in range(1, self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=self.timeout) as client:
                    response = await client.post(
                        self.webhook_url,
                        json=payload_dict,
                        headers={"Content-Type": "application/json"},
                    )

                if response.status_code in (200, 201, 202, 204):
                    logger.info(
                        f"Webhook delivered successfully to {self.webhook_url} "
                        f"(attempt {attempt}, status {response.status_code})"
                    )
                    return True
                else:
                    logger.warning(
                        f"Webhook returned status {response.status_code} "
                        f"(attempt {attempt}/{self.max_retries}): {response.text[:200]}"
                    )

            except httpx.TimeoutException:
                logger.warning(
                    f"Webhook timed out (attempt {attempt}/{self.max_retries})"
                )
            except httpx.ConnectError:
                logger.warning(
                    f"Webhook connection failed — Node.js server unreachable "
                    f"(attempt {attempt}/{self.max_retries})"
                )
            except Exception as e:
                logger.error(
                    f"Webhook unexpected error (attempt {attempt}/{self.max_retries}): {e}"
                )

            # Exponential backoff before retry
            if attempt < self.max_retries:
                wait_time = 2 ** (attempt - 1)  # 1s, 2s, 4s
                logger.info(f"Retrying webhook in {wait_time}s...")
                await asyncio.sleep(wait_time)

        logger.error(
            f"Webhook delivery failed after {self.max_retries} attempts "
            f"to {self.webhook_url}"
        )
        return False

    async def send_success(
        self,
        job_id: str,
        restaurant_id: str,
        snapshot: MatrixSnapshot,
        rules_count: int,
    ) -> bool:
        """Convenience method for sending a success webhook."""
        return await self.send(
            job_id=job_id,
            restaurant_id=restaurant_id,
            status=AnalysisStatus.COMPLETED,
            snapshot=snapshot,
            rules_count=rules_count,
        )

    async def send_failure(
        self,
        job_id: str,
        restaurant_id: str,
        error: str,
    ) -> bool:
        """Convenience method for sending a failure webhook."""
        return await self.send(
            job_id=job_id,
            restaurant_id=restaurant_id,
            status=AnalysisStatus.FAILED,
            error=error,
        )
