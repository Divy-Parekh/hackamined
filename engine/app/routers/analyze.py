from fastapi import APIRouter, BackgroundTasks, status
from app.models.schemas import AnalyzeRequest, AnalyzeResponse
from app.services.matrix_calculator import calculate_matrix
from app.services.ai_strategist import generate_upsell_rules
from app.services.webhook_client import send_webhook
import asyncio

router = APIRouter()

async def run_analysis_task(restaurant_id: str):
    """Background task to run the heavy analysis and LLM calls."""
    try:
        print(f"[Analysis] Starting background task for {restaurant_id}")
        
        # 1. Fetch data (mocked for hackathon scaffolding)
        # In a real app, we'd query Postgres directly via psycopg2 or similar
        mock_items = [
            {"id": "1", "name": "Burger", "selling_price": 10.0, "cogs": 3.0, "sales_count": 500, "category": "Food"},
            {"id": "2", "name": "Fries", "selling_price": 4.0, "cogs": 1.0, "sales_count": 800, "category": "Food"},
            {"id": "3", "name": "Fancy Steak", "selling_price": 45.0, "cogs": 15.0, "sales_count": 20, "category": "Food"}
        ]
        
        # Simulate some processing time
        await asyncio.sleep(2)
        
        # 2. Calculate matrix
        matrix_results = calculate_matrix(mock_items)
        print(f"[Analysis] Matrix calculation complete for {restaurant_id}")
        
        # 3. Generate strategies with Gemini
        rules = generate_upsell_rules(matrix_results["matrix_snapshot"])
        print(f"[Analysis] Generated {len(rules)} upsell rules")
        
        # 4. Save to DB/Redis (mocked here, covered in README arch)
        # ...
        
        # 5. Fire webhook to Node
        await send_webhook(restaurant_id, "SUCCESS", "Matrix calculated and rules generated.")
        
    except Exception as e:
        print(f"[Analysis] Task failed for {restaurant_id}: {e}")
        await send_webhook(restaurant_id, "FAILED", str(e))

@router.post("/analyze", status_code=status.HTTP_202_ACCEPTED, response_model=AnalyzeResponse)
async def analyze_menu(request: AnalyzeRequest, background_tasks: BackgroundTasks):
    """
    Triggers the async menu analysis. Returns immediately, processing in background.
    """
    background_tasks.add_task(run_analysis_task, request.restaurantId)
    
    return AnalyzeResponse(
        status="ACCEPTED",
        message=f"Analysis started for restaurant {request.restaurantId}"
    )
