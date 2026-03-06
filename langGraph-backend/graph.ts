import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentState } from "./agentState";
import { executeAddToCart, executeGetUpsell, executeSearchMenu } from "./tools";

// Since Gemini Live handles the LLM conversation natively, our LangGraph here
// is used to manage Cart State + execute tools that call the server's REST APIs.

async function toolExecution(state: typeof AgentState.State) {
    const { messages, restaurantId, orderId } = state;
    const lastMessage: any = messages[messages.length - 1];

    if (lastMessage?.tool_calls && lastMessage.tool_calls.length > 0) {
        const newCartItems: any[] = [];
        const toolResults: any[] = [];

        for (const toolCall of lastMessage.tool_calls) {
            try {
                let result: string;

                switch (toolCall.name) {
                    case "add_to_cart":
                        result = await executeAddToCart(
                            restaurantId,
                            orderId,
                            toolCall.args
                        );
                        const parsed = JSON.parse(result);
                        if (parsed.success) {
                            newCartItems.push({
                                id: parsed.orderId || toolCall.args.name,
                                name: parsed.item || toolCall.args.name,
                                price: parsed.price || toolCall.args.price,
                                quantity: parsed.quantity || 1,
                            });
                        }
                        toolResults.push({ name: toolCall.name, result });
                        break;

                    case "get_upsell":
                        const cartIds = state.cart.map(
                            (item: any) => item.id
                        );
                        result = await executeGetUpsell(
                            restaurantId,
                            cartIds
                        );
                        toolResults.push({ name: toolCall.name, result });
                        break;

                    case "search_menu":
                        result = await executeSearchMenu(
                            restaurantId,
                            toolCall.args.query || ""
                        );
                        toolResults.push({ name: toolCall.name, result });
                        break;

                    default:
                        console.warn(
                            `Unknown tool call: ${toolCall.name}`
                        );
                        toolResults.push({
                            name: toolCall.name,
                            result: JSON.stringify({
                                error: "Unknown tool",
                            }),
                        });
                }
            } catch (e) {
                console.error(
                    `Failed to execute tool ${toolCall.name}`,
                    e
                );
                toolResults.push({
                    name: toolCall.name,
                    result: JSON.stringify({ error: String(e) }),
                });
            }
        }

        return {
            cart: newCartItems,
            orderId:
                toolResults.find(
                    (r) =>
                        r.name === "add_to_cart" &&
                        JSON.parse(r.result).orderId
                )
                    ? JSON.parse(
                        toolResults.find(
                            (r) => r.name === "add_to_cart"
                        )!.result
                    ).orderId
                    : orderId,
        };
    }
    return { cart: [] };
}

// Build the graph
const workflow = new StateGraph(AgentState)
    .addNode("tools", toolExecution)
    .addEdge(START, "tools")
    .addEdge("tools", END);

// Compile it into an executable app
export const app = workflow.compile();
