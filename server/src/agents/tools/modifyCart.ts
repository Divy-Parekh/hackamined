import { prisma } from '../../lib/prisma';

export async function modifyCart(restaurantId: string, orderId: string, itemData: any) {
    try {
        const { action, menuItemId, quantity, selectedModifiers } = itemData;

        let order;

        // Create a new pending order if it doesn't exist
        if (!orderId) {
            order = await prisma.order.create({
                data: {
                    restaurantId,
                    orderNumber: `VOICE-${Date.now()}`,
                    channel: 'voice',
                    totalAmount: 0,
                    rawKot: {}
                }
            });
            orderId = order.id;
        }

        if (action === 'add') {
            const menuItem = await prisma.menuItem.findUnique({ where: { id: menuItemId } });
            if (!menuItem) throw new Error('Menu item not found');

            // Add item to order
            await prisma.orderItem.create({
                data: {
                    orderId,
                    menuItemId,
                    quantity,
                    unitPrice: menuItem.sellingPrice,
                    selectedModifiers: selectedModifiers || []
                }
            });
        } else if (action === 'remove') {
            // Logic for removing items
            // ...
        }

        // Recalculate total amount
        const allItems = await prisma.orderItem.findMany({ where: { orderId } });
        const newTotal = allItems.reduce((acc, curr) => acc + (Number(curr.unitPrice) * curr.quantity), 0);

        // Update order with new total and rawKot
        const updatedOrder = await prisma.order.update({
            where: { id: orderId },
            data: {
                totalAmount: newTotal,
                rawKot: { items: allItems }
            },
            include: { orderItems: true }
        });

        console.log(`[Tool: modifyCart] Updated cart for order ${orderId}`);
        return JSON.stringify({ success: true, orderId: updatedOrder.id, items: updatedOrder.orderItems });

    } catch (error: any) {
        console.error(`[Tool: modifyCart] Error:`, error.message);
        return JSON.stringify({ success: false, error: error.message });
    }
}
