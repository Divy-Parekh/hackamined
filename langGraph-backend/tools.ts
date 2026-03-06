import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const SERVER_API_URL = process.env.SERVER_API_URL || "http://localhost:3001";

// ─── Add to Cart ──────────────────────────────────────────────
// Calls the server's POST /api/orders to create/update an order
export async function executeAddToCart(
    restaurantId: string,
    orderId: string | null,
    args: { name: string; price: number; quantity?: number }
): Promise<string> {
    try {
        // First, fetch the menu to find the real menu item by name
        const menuRes = await axios.get(
            `${SERVER_API_URL}/api/menu/${restaurantId}`
        );
        const menuItems = menuRes.data;

        // Fuzzy match the item name from the menu
        const matchedItem = menuItems.find(
            (item: any) =>
                item.name.toLowerCase().includes(args.name.toLowerCase()) ||
                args.name.toLowerCase().includes(item.name.toLowerCase())
        );

        if (!matchedItem) {
            return JSON.stringify({
                success: false,
                error: `Item "${args.name}" not found on the menu.`,
                availableItems: menuItems
                    .slice(0, 5)
                    .map((i: any) => i.name),
            });
        }

        // Create or add to the order via server API
        const orderPayload = {
            restaurantId,
            channel: "voice",
            items: [
                {
                    menuItemId: matchedItem.id,
                    quantity: args.quantity || 1,
                    unitPrice: Number(matchedItem.sellingPrice),
                    selectedModifiers: [],
                    isUpsellItem: false,
                },
            ],
        };

        const orderRes = await axios.post(
            `${SERVER_API_URL}/api/orders`,
            orderPayload
        );

        return JSON.stringify({
            success: true,
            orderId: orderRes.data.id,
            item: matchedItem.name,
            price: Number(matchedItem.sellingPrice),
            quantity: args.quantity || 1,
        });
    } catch (error: any) {
        console.error("[Tool: addToCart] Error:", error.message);
        return JSON.stringify({
            success: false,
            error: error.message,
        });
    }
}

// ─── Get Upsell ──────────────────────────────────────────────
// Calls the server to look up upsell rules from Redis cache
export async function executeGetUpsell(
    restaurantId: string,
    cartItemIds: string[]
): Promise<string> {
    try {
        const res = await axios.get(
            `${SERVER_API_URL}/api/upsell/${restaurantId}`,
            { params: { itemIds: cartItemIds.join(",") } }
        );
        return JSON.stringify(res.data);
    } catch (error: any) {
        console.error("[Tool: getUpsell] Error:", error.message);
        return JSON.stringify({
            success: false,
            error: error.message,
        });
    }
}

// ─── Search Menu ─────────────────────────────────────────────
// Calls the server to fetch menu items (can be extended for pgvector semantic search)
export async function executeSearchMenu(
    restaurantId: string,
    query: string
): Promise<string> {
    try {
        const res = await axios.get(
            `${SERVER_API_URL}/api/menu/${restaurantId}`
        );
        const items = res.data;

        // Client-side fuzzy filter by query
        const filtered = items.filter(
            (item: any) =>
                item.name.toLowerCase().includes(query.toLowerCase()) ||
                item.description?.toLowerCase().includes(query.toLowerCase()) ||
                item.category?.toLowerCase().includes(query.toLowerCase())
        );

        return JSON.stringify({
            success: true,
            query,
            results: (filtered.length > 0 ? filtered : items.slice(0, 5)).map(
                (item: any) => ({
                    id: item.id,
                    name: item.name,
                    description: item.description,
                    price: Number(item.sellingPrice),
                    category: item.category,
                })
            ),
        });
    } catch (error: any) {
        console.error("[Tool: searchMenu] Error:", error.message);
        return JSON.stringify({
            success: false,
            error: error.message,
        });
    }
}

// ─── Get Full Menu ──────────────────────────────────────────
// Fetches the complete menu for the restaurant
export async function executeGetMenu(
    restaurantId: string
): Promise<string> {
    try {
        const res = await axios.get(
            `${SERVER_API_URL}/api/menu/${restaurantId}`
        );
        const items = res.data;
        return JSON.stringify({
            success: true,
            items: items.map((item: any) => ({
                id: item.id,
                name: item.name,
                description: item.description,
                price: Number(item.sellingPrice),
                category: item.category,
            })),
        });
    } catch (error: any) {
        console.error("[Tool: getMenu] Error:", error.message);
        return JSON.stringify({
            success: false,
            error: error.message,
        });
    }
}
