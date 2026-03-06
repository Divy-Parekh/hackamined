import { Router } from 'express';
import { prisma } from '../lib/prisma';

export const orderRouter = Router();

// Get all orders for a restaurant
orderRouter.get('/', async (req, res) => {
    const { restaurantId, status } = req.query;

    if (!restaurantId || typeof restaurantId !== 'string') {
        return res.status(400).json({ error: 'restaurantId is required' });
    }

    try {
        const actualId = await resolveRestaurantId(restaurantId);
        if (!actualId) return res.status(404).json({ error: 'Restaurant not found' });

        const orders = await prisma.order.findMany({
            where: {
                restaurantId: actualId,
                ...(status && typeof status === 'string' ? { status } : {})
            },
            include: {
                orderItems: {
                    include: {
                        menuItem: true
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(orders);
    } catch (error) {
        console.error('Error fetching orders:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get order details
orderRouter.get('/:id', async (req, res) => {
    try {
        const order = await prisma.order.findUnique({
            where: { id: req.params.id },
            include: {
                orderItems: {
                    include: {
                        menuItem: true
                    }
                }
            }
        });

        if (!order) {
            return res.status(404).json({ error: 'Order not found' });
        }

        res.json(order);
    } catch (error) {
        console.error('Error fetching order details:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Create manual order
orderRouter.post('/', async (req, res) => {
    const { restaurantId, items, channel } = req.body;

    try {
        const actualId = await resolveRestaurantId(restaurantId);
        if (!actualId) return res.status(404).json({ error: 'Restaurant not found' });

        // Basic calculation for totalAmount based on passed items
        let totalAmount = 0;
        const orderItemsData = items.map((item: any) => {
            const itemTotal = item.unitPrice * item.quantity;
            totalAmount += itemTotal;
            return {
                menuItemId: item.menuItemId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                selectedModifiers: item.selectedModifiers || [],
                isUpsellItem: item.isUpsellItem || false
            };
        });

        const order = await prisma.order.create({
            data: {
                restaurantId: actualId,
                orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
                status: 'pending',
                channel: channel || 'web',
                totalAmount,
                rawKot: { items: orderItemsData },
                orderItems: {
                    create: orderItemsData
                }
            },
            include: {
                orderItems: true
            }
        });

        res.status(201).json(order);
    } catch (error) {
        console.error('Error creating order:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Update order status (used by KDS)
orderRouter.put('/:id/status', async (req, res) => {
    const { status } = req.body;
    const validStatuses = ['pending', 'confirmed', 'preparing', 'ready', 'completed'];

    if (!status || !validStatuses.includes(status)) {
        return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    try {
        const order = await prisma.order.update({
            where: { id: req.params.id },
            data: { status }
        });
        res.json(order);
    } catch (error) {
        console.error('Error updating order status:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Helper to resolve restaurant ID (handles both UUID and Slug)
async function resolveRestaurantId(identifier: string): Promise<string | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
    if (isUuid) return identifier;

    const restaurant = await prisma.restaurant.findUnique({
        where: { slug: identifier },
        select: { id: true }
    });
    return restaurant ? restaurant.id : null;
}

export const menuRouter = Router();

// Get full menu with modifiers
menuRouter.get('/:restaurantId', async (req, res) => {
    try {
        const actualId = await resolveRestaurantId(req.params.restaurantId);
        if (!actualId) return res.status(404).json({ error: 'Restaurant not found' });

        const menuItems = await prisma.menuItem.findMany({
            where: {
                restaurantId: actualId,
                isActive: true
            },
            include: {
                modifierGroups: {
                    include: {
                        modifiers: true
                    }
                }
            }
        });
        res.json(menuItems);
    } catch (error) {
        console.error('Error fetching menu:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export const matrixRouter = Router();

// Get latest Menu Engineering Matrix
matrixRouter.get('/:restaurantId', async (req, res) => {
    try {
        const actualId = await resolveRestaurantId(req.params.restaurantId);
        if (!actualId) return res.status(404).json({ error: 'Restaurant not found' });

        const matrix = await prisma.menuMatrix.findFirst({
            where: { restaurantId: actualId },
            orderBy: { computedAt: 'desc' },
        });

        if (!matrix) {
            return res.status(404).json({ error: 'Matrix not found' });
        }

        res.json(matrix);
    } catch (error) {
        console.error('Error fetching matrix:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// ─── Upsell Router ─────────────────────────────────────────────
export const upsellRouter = Router();

// Get upsell suggestions for given cart items
// Called by langGraph-backend when the AI wants to suggest add-ons
upsellRouter.get('/:restaurantId', async (req, res) => {
    try {
        const actualId = await resolveRestaurantId(req.params.restaurantId);
        if (!actualId) return res.status(404).json({ error: 'Restaurant not found' });

        const itemIdsParam = req.query.itemIds as string;
        const itemIds = itemIdsParam ? itemIdsParam.split(',').filter(Boolean) : [];

        if (itemIds.length === 0) {
            return res.json({ success: false, message: 'No items to check for upsell' });
        }

        // Try Redis first (fast path)
        try {
            const { redis } = await import('../lib/redis.js');
            for (const itemId of itemIds) {
                const key = `upsell:${actualId}:${itemId}`;
                const cachedRule = await redis.get(key);
                if (cachedRule) {
                    const rule = JSON.parse(cachedRule);
                    // Fetch the suggested item details
                    const suggestedItem = await prisma.menuItem.findUnique({
                        where: { id: rule.suggestionId },
                        select: { id: true, name: true, sellingPrice: true, description: true }
                    });
                    return res.json({
                        success: true,
                        triggerItemId: itemId,
                        suggestItem: suggestedItem,
                        pitch: rule.reasoning,
                        source: 'redis'
                    });
                }
            }
        } catch (redisErr) {
            console.warn('Redis unavailable, falling back to DB:', redisErr);
        }

        // Fallback to DB upsell rules
        const rules = await prisma.upsellRule.findMany({
            where: {
                triggerItemId: { in: itemIds },
                isActive: true
            },
            include: {
                suggestItem: {
                    select: { id: true, name: true, sellingPrice: true, description: true }
                }
            },
            take: 1
        });

        if (rules.length > 0) {
            const rule = rules[0];
            return res.json({
                success: true,
                triggerItemId: rule.triggerItemId,
                suggestItem: rule.suggestItem,
                pitch: rule.reasoning,
                source: 'database'
            });
        }

        res.json({ success: false, message: 'No upsell suggestions found' });
    } catch (error) {
        console.error('Error fetching upsell:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});
