# Python Revenue Engine — Integration Guide

Welcome UI & LangGraph teams! 👋

This directory (`engine/` and `infra/`) contains the **Python Revenue Intelligence Engine**, the analytical brain of the AI Restaurant Copilot. It is responsible for taking your raw menu data, calculating profit margins, classifying items into the BCG Menu Matrix, and using Gemini 1.5 Flash to generate smart upsell rules.

Here is everything you need to know to integrate the Engine with your Next.js Dashboard and LangGraph Voice Agent.

---

## 🏗️ Architecture Overview

The Python Engine runs as an asynchronous microservice. It is designed to never block your Node.js/Next.js services.

1. **Trigger:** You call `POST /analyze` with a `restaurant_id`.
2. **Acceptance:** The Engine returns `202 Accepted` immediately with a `job_id`.
3. **Processing (Background):**
   - **Pandas** calculates the Contribution Margin and Sales Velocity.
   - **Gemini AI** generates optimal Upsell/Combo rules.
   - Rules are saved to PostgreSQL and **cached in Redis** (TTL: 1 hour) for your LangGraph Voice Agent to query instantly.
4. **Callback (Webhook):** The Engine fires a `POST` request to your Node.js server to notify you that analysis is complete, allowing you to push SSE updates to the Next.js Dashboard.

---

## 📡 API Endpoints (Port `8000`)

### 1. Trigger Analysis (Called by Node.js / BullMQ)

**Endpoint:** `POST http://localhost:8000/analyze`  
**Description:** Starts the menu analysis pipeline.

**Request Body:**
```json
{
  "restaurant_id": "550e8400-e29b-41d4-a716-446655440000",
  "webhook_url": "http://localhost:3001/webhook/analysis-complete" // Optional override
}
```

**Response (202 Accepted):**
```json
{
  "job_id": "d6996de1-0a93-4918-a6bb-44eb877f2613",
  "status": "accepted",
  "message": "Analysis job accepted. Results will be delivered via webhook."
}
```

### 2. Check Health (For Docker/CI)

**Endpoint:** `GET http://localhost:8000/health`  
Returns 200 OK when the engine is alive.

### 3. API Documentation

Interactive OpenAPI docs are available at: `http://localhost:8000/docs`

---

## 🔌 Integration Points for the LangGraph Team

The LangGraph Voice Agent needs lightning-fast access to Upsell rules during a live call. **Do not query PostgreSQL for this.**

Instead, query **Redis** directly. The Python Engine caches the generated rules automatically for sub-millisecond lookups.

### Fetching an Upsell Suggestion from Redis:

When the LangGraph agent determines the user has ordered an item (the `trigger_item_id`), check Redis:

**Key Format:** `upsell:{restaurant_id}:{trigger_item_id}`
**Example Key:** `upsell:550e8400-e29b-41d4-a716-446655440000:a1000000-0000-0000-0000-000000000001`

**Value Format (JSON):**
```json
{
  "suggest_item_id": "a2000000-0000-0000-0000-000000000001",
  "suggest_item_name": "Choco Lava Cake",
  "expected_margin_boost": 160.0,
  "reasoning": "A highly profitable dessert that pairs perfectly with spicy main courses."
}
```

*If the key exists, instruct the Voice Agent to smoothly suggest the `suggest_item_name`.*

---

## 🔌 Integration Points for the UI/Next.js Team

### 1. Receiving the Webhook Callback

Your Node.js backend needs a webhook endpoint (default: `POST /webhook/analysis-complete`) to accept the payload from the Python Engine when analysis finishes.

**Webhook Payload Format:**
```json
{
  "job_id": "d6996de1-0a93-4918-a6bb-44eb877f2613",
  "restaurant_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "matrix_summary": {
    "total_items": 12,
    "stars_count": 3,
    "puzzles_count": 3,
    "plowhorses_count": 3,
    "dogs_count": 3,
    "avg_contribution_margin": 140.45,
    "median_margin_threshold": 120.0,
    "median_velocity_threshold": 45.0
  },
  "rules_count": 8,
  "completed_at": "2026-03-06T10:45:00Z"
}
```
*Action:* Upon receiving this, emit an SSE event to the React frontend to refresh the Menu Matrix UI.

### 2. Displaying the Menu Matrix Data

To render the Matrix UI, query the `menu_items` table in Postgres. The Python Engine directly updates the `contribution_margin` column and sets the `matrix_quadrant` column (enum: `Star`, `Puzzle`, `Plowhorse`, `Dog`) for every item.

---

## 🚀 How to Run the Environment Locally

1. **Set Environment Variables:**
   Copy `.env.example` to `.env`. Ensure `GEMINI_API_KEY` is populated.

2. **Start Infrastructure (PostgreSQL + Redis):**
   ```bash
   # From the project root
   docker compose -f infra/docker-compose.yml up -d postgres redis
   ```
   *(Note: The PostgreSQL init script `infra/postgres/init.sql` will automatically create all tables and seed a sample restaurant with 12 items.)*

3. **Start the Python Engine:**
   ```bash
   cd engine
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
