from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from app.agents.graph import agent_graph
import json

app = FastAPI(title="AI Restaurant Copilot - Voice Agents")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
async def root():
    return {"message": "Voice Agents LangGraph Server is running"}

@app.websocket("/ws/chat")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    
    # Initialize basic state
    state = {
        "session_id": "session-123",
        "restaurant_id": "restaurant-123",
        "current_phase": "GREETING",
        "cart": [],
        "last_utterance": "",
        "ai_response": "",
        "tool_calls": []
    }
    
    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            utterance = message.get("text", "")
            
            print(f"[WebSocket] Received: {utterance}")
            state["last_utterance"] = utterance
            
            # Invoke LangGraph
            # In a real app we'd trigger a specific node based on the current_phase
            # For demonstration, we just invoke the compiled graph which routes from start to finish
            new_state = await agent_graph.ainvoke(state)
            
            # Update local session state
            state = new_state
            
            # Send response back to Node.js / Client
            await websocket.send_text(json.dumps({
                "response": state["ai_response"],
                "phase": state["current_phase"]
            }))
            
    except WebSocketDisconnect:
        print("[WebSocket] Client disconnected")
    except Exception as e:
        print(f"[WebSocket] Error: {e}")
        try:
            await websocket.close()
        except:
            pass

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8001, reload=True)
