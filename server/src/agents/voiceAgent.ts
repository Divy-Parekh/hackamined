import { StateGraph, END } from "@langchain/langgraph";

// Define the state shape for the conversational agent
export interface VoiceAgentState {
    sessionId: string;
    restaurantId: string;
    orderId?: string;
    cart: any[];
    currentPhase: 'GREETING' | 'ORDERING' | 'UPSELLING' | 'CHECKOUT';
    lastUtterance: string;
    aiResponse: string;
    toolsInvoked: string[];
}

// Nodes for the state machine
const greetingNode = async (state: VoiceAgentState) => {
    // In a real flow, this would call the Python Python voice-agents or local LLM via tools
    console.log(`[LangGraph] State: GREETING`);
    return { ...state, currentPhase: 'ORDERING', aiResponse: "Welcome to our AI restaurant copilot. What can I get for you?" };
};

const orderingNode = async (state: VoiceAgentState) => {
    console.log(`[LangGraph] State: ORDERING. Processing utterance: ${state.lastUtterance}`);
    // If cart is full, we move to UPSELLING or CHECKOUT
    return { ...state, currentPhase: 'UPSELLING' };
};

const upsellingNode = async (state: VoiceAgentState) => {
    console.log(`[LangGraph] State: UPSELLING.`);
    // Here we invoke getUpsell tool locally, and pass it to Python for text/speech generation
    return { ...state, currentPhase: 'CHECKOUT' };
};

const checkoutNode = async (state: VoiceAgentState) => {
    console.log(`[LangGraph] State: CHECKOUT.`);
    // Finalize order in DB, push SSE to Kitchen Display
    return { ...state, currentPhase: 'CHECKOUT' }; // Terminal state or wait for payment
};

// State transitions logic (conditional edges mapping)
const shouldUpsellOrCheckout = (state: VoiceAgentState) => {
    if (state.cart.length > 0) return 'UPSELLING';
    return 'ORDERING';
};

// Initialize LangGraph State machine
export const createVoiceAgentGraph = () => {
    const workflow = new StateGraph<VoiceAgentState>({
        channels: {
            sessionId: null as any,
            restaurantId: null as any,
            orderId: null as any,
            cart: { value: (a: any[], b: any[]) => b, default: () => [] },
            currentPhase: null as any,
            lastUtterance: null as any,
            aiResponse: null as any,
            toolsInvoked: { value: (a: string[], b: string[]) => b, default: () => [] }
        }
    }) as any;

    // Add nodes
    workflow.addNode("greet", greetingNode);
    workflow.addNode("order", orderingNode);
    workflow.addNode("upsell", upsellingNode);
    workflow.addNode("checkout", checkoutNode);

    // Set entry points
    workflow.setEntryPoint("greet");

    // Define edges
    workflow.addEdge("greet", "order");

    // Example conditional routing from order
    workflow.addConditionalEdges("order", shouldUpsellOrCheckout, {
        UPSELLING: "upsell",
        ORDERING: "order"
    });

    workflow.addEdge("upsell", "checkout");
    workflow.addEdge("checkout", END);

    return workflow.compile();
};

export const runAgentTurn = async (state: VoiceAgentState, userInput: string) => {
    const graph = createVoiceAgentGraph();
    const newState = { ...state, lastUtterance: userInput };

    // In a real application, if this logic is split with Python, this node
    // makes an HTTP request to the Python FASTAPI `voice-agents` service.
    const response = await graph.invoke(newState);
    return response;
};
