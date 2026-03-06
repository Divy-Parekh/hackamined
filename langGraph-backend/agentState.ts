import { BaseMessage } from "@langchain/core/messages";
import { Annotation } from "@langchain/langgraph";

// Define the cart item structure
export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

// Define the state of the agent
export const AgentState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  cart: Annotation<CartItem[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  restaurantId: Annotation<string>({
    reducer: (_x, y) => y,
    default: () => "",
  }),
  orderId: Annotation<string | null>({
    reducer: (_x, y) => y,
    default: () => null,
  }),
});
