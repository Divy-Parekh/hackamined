from app.agents.state import VoiceAgentState
from app.services.gemini_client import generate_response
from app.agents.tools import search_menu_tool, modify_cart_tool, get_upsell_tool

# Fixed restaurant ID for the seeded sample-pizzeria
RESTAURANT_SLUG = "sample-pizzeria"

async def greeting_node(state: VoiceAgentState) -> VoiceAgentState:
    print("[Node] Greeting")
    
    # Fetch the actual menu to ground the AI's response
    menu_data = await search_menu_tool(RESTAURANT_SLUG, "all")
    menu_names = [item['name'] for item in menu_data.get('results', [])] if menu_data['success'] else ["Margherita Pizza", "Choco Lava Cake"]
    
    prompt = (
        f"User said: '{state['last_utterance']}'. "
        f"You are a voice assistant for a pizzeria. Our menu includes: {', '.join(menu_names)}. "
        f"Greet them warmly and mention 1-2 menu items to spark their interest."
    )
    instruction = "You are a friendly restaurant voice assistant. Keep it very short (2 sentences max)."
    
    response = await generate_response(prompt, instruction)
    
    return {
        **state,
        "restaurant_id": RESTAURANT_SLUG,
        "current_phase": "ORDERING",
        "ai_response": response
    }

async def ordering_node(state: VoiceAgentState) -> VoiceAgentState:
    print(f"[Node] Ordering. Utterance: {state['last_utterance']}")
    
    # Fetch real menu from DB
    menu_data = await search_menu_tool(state.get('restaurant_id', RESTAURANT_SLUG), state['last_utterance'])
    menu_items = menu_data.get('results', []) if menu_data['success'] else []
    
    # Try to find a menu item matching the user's utterance
    utterance_lower = state['last_utterance'].lower()
    matched_item = None
    for item in menu_items:
        if any(word in utterance_lower for word in item['name'].lower().split()):
            matched_item = item
            break
    
    # Use the matched item or first item as fallback
    if not matched_item and menu_items:
        matched_item = menu_items[0]
    
    item_id = matched_item['id'] if matched_item else "00000000-0000-0000-0000-000000000001"
    item_name = matched_item['name'] if matched_item else "Margherita Pizza"
    
    # Create a real order in the DB
    await modify_cart_tool(state.get('restaurant_id', RESTAURANT_SLUG), "add", item_id)
    
    prompt = (
        f"User said: '{state['last_utterance']}'. "
        f"You added '{item_name}' to their cart. Confirm this briefly and enthusiastically."
    )
    instruction = "You are a helpful restaurant voice assistant. Keep it under 2 sentences."
    
    response = await generate_response(prompt, instruction)
    
    return {
        **state,
        "current_phase": "UPSELLING",
        "ai_response": response,
        "cart": [{"id": item_id, "name": item_name}]
    }

async def upselling_node(state: VoiceAgentState) -> VoiceAgentState:
    print("[Node] Upselling")
    
    cart_item_ids = [item['id'] for item in state.get('cart', [])]
    upsell_data = await get_upsell_tool(state.get('restaurant_id', RESTAURANT_SLUG), cart_item_ids)
    
    if upsell_data['success']:
        prompt = f"Pitch this naturally to the customer: {upsell_data['pitch']}"
        response = await generate_response(prompt, "You are an excellent salesperson. Keep your pitch under 2 sentences and make it sound delicious.")
    else:
        response = "Anything else you'd like to add to your order?"
        
    return {
        **state,
        "current_phase": "CHECKOUT",
        "ai_response": response
    }

async def checkout_node(state: VoiceAgentState) -> VoiceAgentState:
    print("[Node] Checkout")
    
    cart = state.get('cart', [])
    cart_summary = ", ".join(item.get('name', 'item') for item in cart) if cart else "your items"
    
    prompt = f"The customer ordered: {cart_summary}. Confirm their order and give them an estimated time of 15-20 minutes."
    response = await generate_response(prompt, "You are finishing a restaurant voice order. Be warm, brief, and professional.")
    
    return {
        **state,
        "current_phase": "ENDED",
        "ai_response": response
    }
