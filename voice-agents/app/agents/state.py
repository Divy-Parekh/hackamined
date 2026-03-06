from typing import TypedDict, List, Dict, Any, Optional

class VoiceAgentState(TypedDict):
    session_id: str
    restaurant_id: str
    current_phase: str  # GREETING, ORDERING, UPSELLING, CHECKOUT
    cart: List[Dict[str, Any]]
    last_utterance: str
    ai_response: str
    tool_calls: List[Dict[str, Any]]
