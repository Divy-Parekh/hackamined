import { redis } from '../../lib/redis';

// Queries Redis cache developed by Python Revenue Engine
export async function getUpsell(restaurantId: string, currentCartItems: string[]) {
    try {
        for (const itemId of currentCartItems) {
            // The Python engine saves rules in Redis in the format: upsell:{restaurantId}:{itemId}
            // Value is JSON containing { suggestionId, reasoning, expectedMarginBoost }
            const key = `upsell:${restaurantId}:${itemId}`;
            const cachedRule = await redis.get(key);

            if (cachedRule) {
                const rule = JSON.parse(cachedRule);
                console.log(`[Tool: getUpsell] Found upsell rule for item ${itemId}: Suggest ${rule.suggestionId}`);
                return JSON.stringify({
                    success: true,
                    triggerItemId: itemId,
                    suggestItemId: rule.suggestionId,
                    pitch: rule.reasoning
                });
            }
        }

        // No matching rule found
        console.log(`[Tool: getUpsell] No active upsell rules for current cart items`);
        return JSON.stringify({ success: false, message: "No upsell found" });

    } catch (error: any) {
        console.error(`[Tool: getUpsell] Error:`, error.message);
        return JSON.stringify({ success: false, error: error.message });
    }
}
