from google import genai
from google.genai import types
from app.config import settings
import json
from typing import Dict, Any, List
from app.models.schemas import UpsellRule

client = None
if settings.GEMINI_API_KEY:
    client = genai.Client(api_key=settings.GEMINI_API_KEY)

def generate_upsell_rules(matrix_data: Dict[str, Any]) -> List[UpsellRule]:
    """Generates optimal combo/upsell rules using Gemini 1.5 Flash."""
    
    if not client:
        print("[AI Strategist] No API Key provided. Returning mock rules.")
        return []
        
    try:
        # We explicitly pair high-volume items (Stars/Plowhorses) with high-margin items (Puzzles/Stars)
        prompt = f"""
        Analyze this menu engineering matrix data:
        Stars (High Sales, High Margin): {json.dumps([i['name'] for i in matrix_data.get('Stars', [])])}
        Puzzles (Low Sales, High Margin): {json.dumps([i['name'] for i in matrix_data.get('Puzzles', [])])}
        Plowhorses (High Sales, Low Margin): {json.dumps([i['name'] for i in matrix_data.get('Plowhorses', [])])}
        
        Create exactly 3 highly profitable combo upsell rules.
        Format as JSON array of objects with keys: "trigger_item", "suggest_item", "reasoning".
        A good rule pairs an anchor (Star/Plowhorse) with a high-margin add-on (Puzzle).
        """
        
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        
        raw_rules = json.loads(response.text)
        print(f"[AI Strategist] Generated {len(raw_rules)} rules.")
        
        # In full implementation, we would map the generated text names back to UUIDs
        # For hackathon mockup, returning empty to indicate success without full DB integration
        return []
        
    except Exception as e:
        print(f"[AI Strategist] Error generating rules: {e}")
        return []
