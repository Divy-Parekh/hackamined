"""
Matrix Calculator Service — the analytical core of the Revenue Engine.

Performs:
1. Fetches all menu items for a restaurant from PostgreSQL
2. Builds a Pandas DataFrame for vectorized computation
3. Calculates Contribution Margin = Selling Price − COGS
4. Computes Sales Velocity (normalized 0–100 scale)
5. Classifies items into BCG Menu Matrix quadrants:
   ⭐ Star     — High Margin + High Volume  → Protect & promote
   🧩 Puzzle   — High Margin + Low Volume   → Needs visibility (AI upsells these)
   🐴 Plowhorse — Low Margin + High Volume  → Optimize pricing
   🐕 Dog      — Low Margin + Low Volume    → Consider removing
6. Saves results back to PostgreSQL
"""

import pandas as pd
import numpy as np
import json
import uuid
import logging
from datetime import datetime
from typing import List, Tuple, Optional

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from app.models.schemas import (
    MenuItemData,
    MatrixResult,
    MatrixQuadrant,
    MatrixSnapshot,
)
from app.config import get_settings

logger = logging.getLogger(__name__)


class MatrixCalculator:
    """
    Computes the BCG-inspired Menu Engineering Matrix for a restaurant.
    
    The matrix classifies each menu item based on two axes:
    - X-axis: Profitability (Contribution Margin)
    - Y-axis: Popularity (Sales Volume / Velocity)
    """

    def __init__(self, db_engine: Optional[Engine] = None):
        """
        Initialize with an optional SQLAlchemy engine.
        If not provided, creates one from the DATABASE_URL setting.
        """
        self.settings = get_settings()
        self.engine = db_engine or create_engine(self.settings.DATABASE_URL)

    def fetch_menu_items(self, restaurant_id: str) -> List[MenuItemData]:
        """
        Fetch all active menu items for a restaurant from PostgreSQL.
        Returns a list of MenuItemData objects.
        """
        query = text("""
            SELECT 
                id::text, 
                restaurant_id::text, 
                name, 
                description, 
                selling_price, 
                cogs, 
                sales_count, 
                category, 
                is_active
            FROM menu_items 
            WHERE restaurant_id = :restaurant_id 
              AND is_active = true
            ORDER BY category, name
        """)

        items = []
        with self.engine.connect() as conn:
            result = conn.execute(query, {"restaurant_id": restaurant_id})
            for row in result.mappings():
                items.append(MenuItemData(
                    id=row["id"],
                    restaurant_id=row["restaurant_id"],
                    name=row["name"],
                    description=row.get("description"),
                    selling_price=float(row["selling_price"]),
                    cogs=float(row["cogs"]),
                    sales_count=int(row["sales_count"]),
                    category=row.get("category"),
                    is_active=row["is_active"],
                ))

        logger.info(f"Fetched {len(items)} menu items for restaurant {restaurant_id}")
        return items

    def compute_matrix(self, items: List[MenuItemData]) -> Tuple[List[MatrixResult], dict]:
        """
        Core computation: builds DataFrame, calculates margins,
        velocity, and classifies each item into a BCG quadrant.
        
        Returns:
            - List of MatrixResult objects (one per item)
            - Thresholds dict with median_margin and median_velocity
        """
        if not items:
            logger.warning("No menu items provided for matrix computation")
            return [], {"median_margin": 0, "median_velocity": 0}

        # ── Step 1: Build DataFrame ──────────────────────────
        df = pd.DataFrame([item.model_dump() for item in items])

        # ── Step 2: Calculate Contribution Margin ────────────
        df["contribution_margin"] = df["selling_price"] - df["cogs"]
        df["margin_percentage"] = np.where(
            df["selling_price"] > 0,
            (df["contribution_margin"] / df["selling_price"]) * 100,
            0.0
        )

        # ── Step 3: Calculate Sales Velocity ─────────────────
        # Normalize sales_count to a 0–100 scale
        max_sales = df["sales_count"].max()
        df["sales_velocity"] = np.where(
            max_sales > 0,
            (df["sales_count"] / max_sales) * 100,
            0.0
        )

        # ── Step 4: Determine Thresholds ─────────────────────
        median_margin = float(df["contribution_margin"].median())
        median_velocity = float(df["sales_velocity"].median())

        logger.info(
            f"Thresholds — Median Margin: ₹{median_margin:.2f}, "
            f"Median Velocity: {median_velocity:.1f}"
        )

        # ── Step 5: Classify Quadrants ───────────────────────
        def classify(row):
            high_margin = row["contribution_margin"] >= median_margin
            high_velocity = row["sales_velocity"] >= median_velocity
            if high_margin and high_velocity:
                return MatrixQuadrant.STAR
            elif high_margin and not high_velocity:
                return MatrixQuadrant.PUZZLE
            elif not high_margin and high_velocity:
                return MatrixQuadrant.PLOWHORSE
            else:
                return MatrixQuadrant.DOG

        df["quadrant"] = df.apply(classify, axis=1)

        # ── Step 6: Build Results ────────────────────────────
        results = []
        for _, row in df.iterrows():
            results.append(MatrixResult(
                id=row["id"],
                name=row["name"],
                category=row.get("category"),
                selling_price=float(row["selling_price"]),
                cogs=float(row["cogs"]),
                contribution_margin=float(row["contribution_margin"]),
                margin_percentage=float(row["margin_percentage"]),
                sales_count=int(row["sales_count"]),
                sales_velocity=float(row["sales_velocity"]),
                quadrant=row["quadrant"],
            ))

        thresholds = {
            "median_margin": median_margin,
            "median_velocity": median_velocity,
        }

        logger.info(
            f"Classification complete — "
            f"Stars: {sum(1 for r in results if r.quadrant == MatrixQuadrant.STAR)}, "
            f"Puzzles: {sum(1 for r in results if r.quadrant == MatrixQuadrant.PUZZLE)}, "
            f"Plowhorses: {sum(1 for r in results if r.quadrant == MatrixQuadrant.PLOWHORSE)}, "
            f"Dogs: {sum(1 for r in results if r.quadrant == MatrixQuadrant.DOG)}"
        )

        return results, thresholds

    def save_results_to_db(
        self, restaurant_id: str, results: List[MatrixResult], thresholds: dict
    ) -> str:
        """
        Persist the computed results back to PostgreSQL:
        1. Update each menu_item's contribution_margin and matrix_quadrant
        2. Save a point-in-time matrix_snapshot to menu_matrices
        
        Returns the snapshot UUID.
        """
        snapshot_id = str(uuid.uuid4())

        with self.engine.begin() as conn:
            # ── Update individual menu items ─────────────────
            for item in results:
                conn.execute(
                    text("""
                        UPDATE menu_items 
                        SET contribution_margin = :margin,
                            matrix_quadrant = :quadrant,
                            updated_at = NOW()
                        WHERE id = :id
                    """),
                    {
                        "margin": item.contribution_margin,
                        "quadrant": item.quadrant.value,
                        "id": item.id,
                    }
                )

            # ── Save matrix snapshot ─────────────────────────
            snapshot_data = {
                "items": [r.model_dump() for r in results],
                "thresholds": thresholds,
                "computed_at": datetime.utcnow().isoformat(),
            }

            conn.execute(
                text("""
                    INSERT INTO menu_matrices (id, restaurant_id, matrix_snapshot, computed_at)
                    VALUES (:id, :restaurant_id, :snapshot, NOW())
                """),
                {
                    "id": snapshot_id,
                    "restaurant_id": restaurant_id,
                    "snapshot": json.dumps(snapshot_data, default=str),
                }
            )

        logger.info(f"Saved matrix snapshot {snapshot_id} for restaurant {restaurant_id}")
        return snapshot_id

    def build_snapshot(
        self, restaurant_id: str, results: List[MatrixResult], thresholds: dict
    ) -> MatrixSnapshot:
        """
        Build a structured MatrixSnapshot from the computed results.
        Used for the webhook payload and AI strategist input.
        """
        snapshot = MatrixSnapshot(
            restaurant_id=restaurant_id,
            total_items=len(results),
            stars=[r for r in results if r.quadrant == MatrixQuadrant.STAR],
            puzzles=[r for r in results if r.quadrant == MatrixQuadrant.PUZZLE],
            plowhorses=[r for r in results if r.quadrant == MatrixQuadrant.PLOWHORSE],
            dogs=[r for r in results if r.quadrant == MatrixQuadrant.DOG],
            avg_contribution_margin=(
                sum(r.contribution_margin for r in results) / len(results) if results else 0
            ),
            median_margin_threshold=thresholds.get("median_margin", 0),
            median_velocity_threshold=thresholds.get("median_velocity", 0),
        )
        return snapshot

    async def run(self, restaurant_id: str) -> Tuple[MatrixSnapshot, List[MatrixResult]]:
        """
        Full pipeline: fetch → compute → save → return snapshot.
        This is the main entry point called by the analyze router.
        """
        logger.info(f"Starting matrix computation for restaurant {restaurant_id}")

        # 1. Fetch data from PostgreSQL
        items = self.fetch_menu_items(restaurant_id)
        if not items:
            raise ValueError(f"No active menu items found for restaurant {restaurant_id}")

        # 2. Compute the matrix
        results, thresholds = self.compute_matrix(items)

        # 3. Save to database
        self.save_results_to_db(restaurant_id, results, thresholds)

        # 4. Build structured snapshot
        snapshot = self.build_snapshot(restaurant_id, results, thresholds)

        logger.info(
            f"Matrix computation complete for restaurant {restaurant_id}: "
            f"{snapshot.total_items} items classified"
        )

        return snapshot, results
