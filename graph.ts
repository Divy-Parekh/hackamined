import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentState } from "./agentState";
import { executeAddToCart } from "./tools";

// Since Gemini Live handles the LLM conversation natively, our LangGraph here
// is only used to manage the Cart State through tool execution.

async function toolExecution(state: typeof AgentState.State) {
    const { messages } = state;
    const lastMessage: any = messages[messages.length - 1];

    if (lastMessage?.tool_calls && lastMessage.tool_calls.length > 0) {
        const newCartItems: any[] = [];

        for (const toolCall of lastMessage.tool_calls) {
            if (toolCall.name === "add_to_cart") {
                try {
                    const result = await executeAddToCart(toolCall.args);
                    const parsedItem = JSON.parse(result);
                    newCartItems.push(parsedItem);
                } catch (e) {
                    console.error("Failed to execute tool or parse cart item", e);
                }
            }
        }

        return { cart: newCartItems };
    }
    return { cart: [] };
}

// Build the simplified graph
const workflow = new StateGraph(AgentState)
    .addNode("tools", toolExecution)
    .addEdge(START, "tools")
    .addEdge("tools", END);

// Compile it into an executable app
export const app = workflow.compile();
