from langgraph.graph import StateGraph, END
from app.agents.state import VoiceAgentState
from app.agents.nodes import greeting_node, ordering_node, upselling_node, checkout_node

def should_continue(state: VoiceAgentState) -> str:
    """Routing logic based on current_phase"""
    phase = state.get("current_phase", "GREETING")
    
    if phase == "GREETING":
        return "greet"
    elif phase == "ORDERING":
        return "order"
    elif phase == "UPSELLING":
        return "upsell"
    elif phase == "CHECKOUT":
        return "checkout"
    else:
        return END

def create_graph():
    workflow = StateGraph(VoiceAgentState)

    # Add nodes
    workflow.add_node("greet", greeting_node)
    workflow.add_node("order", ordering_node)
    workflow.add_node("upsell", upselling_node)
    workflow.add_node("checkout", checkout_node)

    # Entry point
    workflow.set_entry_point("greet")

    # Edges
    workflow.add_edge("greet", "order")
    # In a real continuous conversational agent, we'd use conditional edges back to itself
    # But for this simple FSM pipeline:
    workflow.add_edge("order", "upsell")
    workflow.add_edge("upsell", "checkout")
    workflow.add_edge("checkout", END)

    return workflow.compile()

# Singleton graph instance
agent_graph = create_graph()
