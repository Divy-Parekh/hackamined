import httpx
from app.config import settings

async def modify_cart_tool(restaurant_id: str, action: str, menu_item_id: str, quantity: int = 1):
    """Hits the Node.js server to create or modify an order in Postgres."""
    print(f"[Tool: modify_cart] Action: {action}, Item: {menu_item_id}, Qty: {quantity}")
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{settings.NODE_SERVER_URL}/api/orders",
                json={
                    "restaurantId": restaurant_id,
                    "channel": "voice",
                    "items": [{"menuItemId": menu_item_id, "quantity": quantity, "unitPrice": 0, "isUpsellItem": action == "upsell"}]
                }
            )
            return {"success": resp.status_code in (200, 201), "data": resp.json()}
    except Exception as e:
        print(f"[Tool: modify_cart] Error: {e}")
        return {"success": False, "message": str(e)}


async def get_upsell_tool(restaurant_id: str, cart_items: list):
    """Fetches upsell rules from the Node.js API for the current cart items."""
    print(f"[Tool: get_upsell] Checking upsells for cart items: {cart_items}")
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{settings.NODE_SERVER_URL}/api/upsell/{restaurant_id}")
            if resp.status_code == 200:
                data = resp.json()
                return {"success": True, "pitch": data.get("pitch", "Would you like to add anything else?"), "suggestItemId": data.get("suggestItemId")}
    except Exception as e:
        print(f"[Tool: get_upsell] Error: {e}")
    # Fallback to DB-seeded rule for demo
    return {"success": True, "suggestItemId": "00000000-0000-0000-0000-000000000002", "pitch": "Would you like a Choco Lava Cake with that? It pairs perfectly with your pizza!"}


async def search_menu_tool(restaurant_id: str, query: str):
    """Fetches menu items from the Node.js API."""
    print(f"[Tool: search_menu] Searching menu: '{query}'")
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{settings.NODE_SERVER_URL}/api/menu/{restaurant_id}")
            if resp.status_code == 200:
                items = resp.json()
                return {"success": True, "results": items}
    except Exception as e:
        print(f"[Tool: search_menu] Error: {e}")
    return {"success": False, "results": []}
