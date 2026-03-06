import httpx
from app.config import settings

async def send_webhook(restaurant_id: str, status: str, message: str):
    """Sends an async POST request back to the Node.js webhook endpoint."""
    
    payload = {
        "restaurantId": restaurant_id,
        "status": status,
        "message": message
    }
    
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                settings.WEBHOOK_CALLBACK_URL,
                json=payload,
                timeout=10.0
            )
            print(f"[Webhook] Sent to {settings.WEBHOOK_CALLBACK_URL} - Status: {response.status_code}")
            return response.status_code == 200
    except Exception as e:
        print(f"[Webhook] Failed to send callback for {restaurant_id}: {e}")
        return False
