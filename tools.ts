import { z } from "zod";

// Schema for the add_to_cart tool
export const addToCartSchema = z.object({
    name: z.string().describe("The name of the item to add"),
    price: z.number().describe("The price of the item to add"),
});

// The tool execution logic - accepts validated args and returns a cart item 
export async function executeAddToCart(args: z.infer<typeof addToCartSchema>): Promise<string> {
    const item = {
        id: Math.random().toString(36).substring(7),
        name: args.name,
        price: args.price,
    };
    return JSON.stringify(item);
}
