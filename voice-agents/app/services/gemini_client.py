from google import genai
from google.genai import types
from app.config import settings

# This is a mock Gemini Live wrapper for the hackathon
# In reality, Gemini Live via WebSockets handles real-time bidirectional audio natively.
# For simplicity in this LangGraph setup, we use standard text generation as a placeholder for audio.

client = None
if settings.GEMINI_API_KEY:
    client = genai.Client(api_key=settings.GEMINI_API_KEY)

async def generate_response(prompt: str, system_instruction: str = "") -> str:
    """Invokes Gemini 1.5 Flash to generate conversational responses."""
    if not client:
        print("[Gemini] API Key missing. Returning mock response.")
        return f"Mock AI Response to: {prompt}"
        
    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.7,
            ),
        )
        return response.text
    except Exception as e:
        print(f"[Gemini] Error generating response: {e}")
        return "I'm having trouble connecting to my brain right now."
