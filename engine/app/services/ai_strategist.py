"""
AI Strategist Service — uses Gemini 1.5 Flash to generate upsell rules.

This service:
1. Takes the computed Menu Matrix results (Stars, Puzzles, Plowhorses, Dogs)
2. Formats a structured prompt describing each quadrant
3. Calls Gemini 1.5 Flash via the google-genai SDK
4. Parses the LLM's JSON response into UpsellRule objects
5. Saves rules to PostgreSQL upsell_rules table
6. Caches rules in Redis for sub-millisecond lookups during live voice calls
"""

import json
import uuid
import logging
from typing import List, Optional
from datetime import datetime

from google import genai
from google.genai import types
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
import redis

from app.models.schemas import (
    MatrixResult,
    MatrixSnapshot,
    MatrixQuadrant,
    UpsellRule,
)
from app.config import get_settings

logger = logging.getLogger(__name__)


# ────────────────────────────────────────────────────────────
# Prompt Template for the LLM
# ────────────────────────────────────────────────────────────

STRATEGIST_PROMPT = """You are an expert restaurant revenue strategist. 
Analyze the following Menu Engineering Matrix and generate optimal upsell/combo rules.

## GOAL
Create food pairing rules that maximize revenue by:
- Pairing popular items (Plowhorses/Stars) with high-margin items (Puzzles) to boost overall margin
- Using Stars as anchor items in combo deals
- Actively promoting Puzzles during voice ordering
- NEVER suggesting Dogs to customers

## MENU MATRIX DATA

### ⭐ STARS (High Margin, High Volume — Protect & Promote)
{stars}

### 🧩 PUZZLES (High Margin, Low Volume — Need Visibility via Upselling)
{puzzles}

### 🐴 PLOWHORSES (Low Margin, High Volume — Optimize via Combo Pairing)
{plowhorses}

### 🐕 DOGS (Low Margin, Low Volume — Deprioritize)
{dogs}

## INSTRUCTIONS
Generate up to {max_rules} upsell rules. Each rule should specify:
1. **trigger_item**: The item the customer orders (usually a Star or Plowhorse)
2. **suggest_item**: The item to upsell (usually a Puzzle, or a Star for combo value)
3. **expected_margin_boost**: Expected additional margin in ₹ from this upsell
4. **reasoning**: A brief, compelling explanation of why this pairing works (for the restaurant owner)

## OUTPUT FORMAT
Respond with a JSON array ONLY (no markdown, no explanation outside the JSON):
[
  {{
    "trigger_item_id": "<uuid>",
    "trigger_item_name": "<name>",
    "suggest_item_id": "<uuid>",
    "suggest_item_name": "<name>",
    "expected_margin_boost": <number>,
    "reasoning": "<explanation>"
  }}
]
"""


def _format_items(items: List[MatrixResult]) -> str:
    """Format a list of MatrixResult items into a readable string for the prompt."""
    if not items:
        return "No items in this quadrant."
    
    lines = []
    for item in items:
        lines.append(
            f"- **{item.name}** (ID: {item.id}) | "
            f"Category: {item.category or 'N/A'} | "
            f"Price: ₹{item.selling_price:.0f} | "
            f"COGS: ₹{item.cogs:.0f} | "
            f"Margin: ₹{item.contribution_margin:.0f} ({item.margin_percentage:.1f}%) | "
            f"Sales: {item.sales_count} (velocity: {item.sales_velocity:.1f})"
        )
    return "\n".join(lines)


class AIStrategist:
    """
    Uses Gemini 1.5 Flash to analyze the Menu Matrix and generate
    high-margin upsell/combo rules.
    """

    def __init__(
        self,
        db_engine: Optional[Engine] = None,
        redis_client: Optional[redis.Redis] = None,
    ):
        self.settings = get_settings()
        self.engine = db_engine or create_engine(self.settings.DATABASE_URL)
        self.redis_client = redis_client or redis.from_url(
            self.settings.REDIS_URL, decode_responses=True
        )

        # Configure the new google-genai client
        self.client = genai.Client(api_key=self.settings.GEMINI_API_KEY)

    def _build_prompt(self, snapshot: MatrixSnapshot) -> str:
        """Build the LLM prompt from the matrix snapshot."""
        return STRATEGIST_PROMPT.format(
            stars=_format_items(snapshot.stars),
            puzzles=_format_items(snapshot.puzzles),
            plowhorses=_format_items(snapshot.plowhorses),
            dogs=_format_items(snapshot.dogs),
            max_rules=self.settings.MAX_UPSELL_RULES,
        )

    async def generate_rules(self, snapshot: MatrixSnapshot) -> List[UpsellRule]:
        """
        Call Gemini 1.5 Flash to generate upsell rules based on the matrix.
        Parses the response JSON into UpsellRule objects.
        """
        prompt = self._build_prompt(snapshot)
        logger.info(f"Sending matrix data to Gemini for restaurant {snapshot.restaurant_id}")

        try:
            response = self.client.models.generate_content(
                model="gemini-1.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.7,
                    max_output_tokens=4096,
                    response_mime_type="application/json",
                ),
            )

            # Parse the JSON response
            response_text = response.text.strip()
            
            # Handle potential markdown code fences
            if response_text.startswith("```"):
                lines = response_text.split("\n")
                response_text = "\n".join(lines[1:-1])

            rules_data = json.loads(response_text)
            
            if not isinstance(rules_data, list):
                rules_data = [rules_data]

            rules = []
            for rule_dict in rules_data:
                try:
                    rule = UpsellRule(
                        id=str(uuid.uuid4()),
                        trigger_item_id=rule_dict["trigger_item_id"],
                        trigger_item_name=rule_dict["trigger_item_name"],
                        suggest_item_id=rule_dict["suggest_item_id"],
                        suggest_item_name=rule_dict["suggest_item_name"],
                        expected_margin_boost=float(rule_dict.get("expected_margin_boost", 0)),
                        reasoning=rule_dict.get("reasoning", "AI-generated pairing"),
                        is_active=True,
                    )
                    rules.append(rule)
                except (KeyError, ValueError) as e:
                    logger.warning(f"Skipping malformed rule: {e}")
                    continue

            logger.info(f"Generated {len(rules)} upsell rules via Gemini")
            return rules

        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse Gemini response as JSON: {e}")
            logger.error(f"Raw response: {response_text[:500]}")
            return []
        except Exception as e:
            logger.error(f"Gemini API call failed: {e}")
            return []

    def save_rules_to_db(self, restaurant_id: str, rules: List[UpsellRule]) -> int:
        """
        Save upsell rules to the PostgreSQL upsell_rules table.
        Deactivates old rules before inserting new ones.
        """
        with self.engine.begin() as conn:
            # Deactivate existing rules for this restaurant
            conn.execute(
                text("""
                    UPDATE upsell_rules 
                    SET is_active = false 
                    WHERE trigger_item_id IN (
                        SELECT id FROM menu_items WHERE restaurant_id = :restaurant_id
                    )
                """),
                {"restaurant_id": restaurant_id}
            )

            # Insert new rules
            for rule in rules:
                conn.execute(
                    text("""
                        INSERT INTO upsell_rules 
                            (id, trigger_item_id, suggest_item_id, 
                             expected_margin_boost, reasoning, is_active, generated_at)
                        VALUES 
                            (:id, :trigger_id, :suggest_id,
                             :margin_boost, :reasoning, true, NOW())
                    """),
                    {
                        "id": rule.id,
                        "trigger_id": rule.trigger_item_id,
                        "suggest_id": rule.suggest_item_id,
                        "margin_boost": rule.expected_margin_boost,
                        "reasoning": rule.reasoning,
                    }
                )

        logger.info(f"Saved {len(rules)} upsell rules to database")
        return len(rules)

    def cache_rules_in_redis(self, restaurant_id: str, rules: List[UpsellRule]) -> int:
        """
        Cache upsell rules in Redis for sub-millisecond lookups during voice calls.
        
        Key structure: upsell:{restaurant_id}:{trigger_item_id}
        Value: JSON object with suggest_item details
        """
        ttl = self.settings.UPSELL_RULES_TTL
        cached_count = 0

        # Clear existing cached rules for this restaurant
        pattern = f"upsell:{restaurant_id}:*"
        existing_keys = list(self.redis_client.scan_iter(match=pattern))
        if existing_keys:
            self.redis_client.delete(*existing_keys)

        # Cache new rules
        for rule in rules:
            key = f"upsell:{restaurant_id}:{rule.trigger_item_id}"
            value = json.dumps({
                "suggest_item_id": rule.suggest_item_id,
                "suggest_item_name": rule.suggest_item_name,
                "expected_margin_boost": rule.expected_margin_boost,
                "reasoning": rule.reasoning,
            })
            self.redis_client.setex(key, ttl, value)
            cached_count += 1

        # Also store a master list of all rules for this restaurant
        master_key = f"upsell_rules:{restaurant_id}"
        master_value = json.dumps([rule.model_dump() for rule in rules], default=str)
        self.redis_client.setex(master_key, ttl, master_value)

        logger.info(
            f"Cached {cached_count} upsell rules in Redis "
            f"(TTL: {ttl}s) for restaurant {restaurant_id}"
        )
        return cached_count

    async def run(
        self, restaurant_id: str, snapshot: MatrixSnapshot
    ) -> List[UpsellRule]:
        """
        Full pipeline: generate rules → save to DB → cache in Redis.
        Main entry point called by the analyze router.
        """
        logger.info(f"Starting AI strategy generation for restaurant {restaurant_id}")

        # 1. Generate rules via Gemini
        rules = await self.generate_rules(snapshot)

        if not rules:
            logger.warning(f"No upsell rules generated for restaurant {restaurant_id}")
            return []

        # 2. Save to PostgreSQL
        self.save_rules_to_db(restaurant_id, rules)

        # 3. Cache in Redis
        self.cache_rules_in_redis(restaurant_id, rules)

        logger.info(
            f"AI strategy complete for restaurant {restaurant_id}: "
            f"{len(rules)} rules generated and cached"
        )
        return rules
