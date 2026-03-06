import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Seeding database...');

    // ─── Restaurant ───────────────────────────────────────────────────────────
    const restaurant = await prisma.restaurant.upsert({
        where: { slug: 'sample-pizzeria' },
        update: { name: 'Sample Pizzeria', settings: { voiceLanguage: 'en-US', bargeIn: true, currency: 'USD' } },
        create: {
            name: 'Sample Pizzeria',
            slug: 'sample-pizzeria',
            settings: { voiceLanguage: 'en-US', bargeIn: true, currency: 'USD' }
        }
    });
    console.log('✅ Restaurant:', restaurant.name);

    // ─── Menu Items ───────────────────────────────────────────────────────────
    const ITEMS = [
        // Stars (high popularity, high margin)
        { id: '00000000-0000-0000-0000-000000000001', name: 'Margherita Pizza', desc: 'Classic tomato sauce, fresh mozzarella & basil', price: 15.00, cogs: 4.00, cat: 'Pizza', quadrant: 'Star', sales: 312 },
        { id: '00000000-0000-0000-0000-000000000002', name: 'Pepperoni Pizza', desc: 'Loaded with premium pepperoni & extra cheese', price: 18.00, cogs: 5.50, cat: 'Pizza', quadrant: 'Star', sales: 285 },
        { id: '00000000-0000-0000-0000-000000000003', name: 'BBQ Chicken Pizza', desc: 'Smoky BBQ sauce, grilled chicken & red onions', price: 20.00, cogs: 6.50, cat: 'Pizza', quadrant: 'Star', sales: 198 },
        { id: '00000000-0000-0000-0000-000000000004', name: 'Garlic Breadsticks', desc: 'Freshly baked with herb butter & garlic', price: 7.00, cogs: 1.20, cat: 'Sides', quadrant: 'Star', sales: 421 },

        // Puzzles (high margin, low popularity – upsell candidates)
        { id: '00000000-0000-0000-0000-000000000005', name: 'Choco Lava Cake', desc: 'Warm chocolate cake with gooey molten center', price: 6.50, cogs: 1.50, cat: 'Desserts', quadrant: 'Puzzle', sales: 42 },
        { id: '00000000-0000-0000-0000-000000000006', name: 'Tiramisu', desc: 'Classic Italian espresso & mascarpone dessert', price: 7.00, cogs: 1.80, cat: 'Desserts', quadrant: 'Puzzle', sales: 28 },
        { id: '00000000-0000-0000-0000-000000000007', name: 'Sparkling Lemonade', desc: 'House-made lemonade with a sparkling twist', price: 4.50, cogs: 0.60, cat: 'Drinks', quadrant: 'Puzzle', sales: 55 },

        // Plowhorses (popular but low margin)
        { id: '00000000-0000-0000-0000-000000000008', name: 'Caesar Salad', desc: 'Crispy romaine, parmesan, house Caesar dressing', price: 9.00, cogs: 5.00, cat: 'Salads', quadrant: 'Plowhorse', sales: 175 },
        { id: '00000000-0000-0000-0000-000000000009', name: 'Hawaiian Pizza', desc: 'Ham, pineapple, a touch of controversy', price: 17.00, cogs: 9.00, cat: 'Pizza', quadrant: 'Plowhorse', sales: 145 },
        { id: '00000000-0000-0000-0000-000000000010', name: 'Coca-Cola', desc: '330ml can, ice cold', price: 3.00, cogs: 1.80, cat: 'Drinks', quadrant: 'Plowhorse', sales: 390 },

        // Dogs (low popularity, low margin – candidates for removal)
        { id: '00000000-0000-0000-0000-000000000011', name: 'Veggie Supreme Pizza', desc: 'Mixed vegetables on a thin crust', price: 16.00, cogs: 8.00, cat: 'Pizza', quadrant: 'Dog', sales: 21 },
        { id: '00000000-0000-0000-0000-000000000012', name: 'Mushroom Risotto', desc: 'Creamy arborio rice with wild mushrooms', price: 14.00, cogs: 7.50, cat: 'Mains', quadrant: 'Dog', sales: 14 },
    ];

    const createdItems: Record<string, any> = {};
    for (const item of ITEMS) {
        const result = await prisma.menuItem.upsert({
            where: { id: item.id },
            update: {},
            create: {
                id: item.id,
                restaurantId: restaurant.id,
                name: item.name,
                description: item.desc,
                sellingPrice: item.price,
                cogs: item.cogs,
                category: item.cat,
                matrixQuadrant: item.quadrant,
                salesCount: item.sales
            }
        });
        createdItems[item.id] = result;
    }
    console.log(`✅ Seeded ${ITEMS.length} menu items`);

    // ─── Modifier Groups ──────────────────────────────────────────────────────
    const pizzaIds = [
        '00000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000002',
        '00000000-0000-0000-0000-000000000003',
        '00000000-0000-0000-0000-000000000009',
        '00000000-0000-0000-0000-000000000011',
    ];

    for (const pizzaId of pizzaIds) {
        const existing = await prisma.modifierGroup.findFirst({ where: { menuItemId: pizzaId, name: 'Crust Type' } });
        if (!existing) {
            await prisma.modifierGroup.create({
                data: {
                    menuItemId: pizzaId,
                    name: 'Crust Type',
                    minSelections: 1,
                    maxSelections: 1,
                    modifiers: {
                        create: [
                            { name: 'Thin Crust', extraPrice: 0 },
                            { name: 'Classic Hand-Tossed', extraPrice: 0 },
                            { name: 'Cheese Burst Crust', extraPrice: 3.00 },
                            { name: 'Gluten-Free Crust', extraPrice: 4.00 },
                        ]
                    }
                }
            });

            await prisma.modifierGroup.create({
                data: {
                    menuItemId: pizzaId,
                    name: 'Extra Toppings',
                    minSelections: 0,
                    maxSelections: 5,
                    modifiers: {
                        create: [
                            { name: 'Extra Cheese', extraPrice: 2.00 },
                            { name: 'Mushrooms', extraPrice: 1.50 },
                            { name: 'Jalapeños', extraPrice: 1.00 },
                            { name: 'Black Olives', extraPrice: 1.00 },
                            { name: 'Extra Pepperoni', extraPrice: 2.50 },
                        ]
                    }
                }
            });
        }
    }
    console.log('✅ Seeded modifier groups');

    // ─── Upsell Rules ─────────────────────────────────────────────────────────
    const upsellRules = [
        { trigger: '00000000-0000-0000-0000-000000000001', suggest: '00000000-0000-0000-0000-000000000005', boost: 5.00, reason: 'Margherita buyers love finishing with Choco Lava Cake. High margin dessert with minimal visibility.' },
        { trigger: '00000000-0000-0000-0000-000000000002', suggest: '00000000-0000-0000-0000-000000000007', boost: 3.90, reason: 'Pepperoni pizza pairs perfectly with sparkling lemonade. Great margin, low attachment rate.' },
        { trigger: '00000000-0000-0000-0000-000000000003', suggest: '00000000-0000-0000-0000-000000000006', boost: 5.20, reason: 'BBQ chicken pizza goes naturally with Tiramisu for a complete Italian-American experience.' },
        { trigger: '00000000-0000-0000-0000-000000000001', suggest: '00000000-0000-0000-0000-000000000004', boost: 5.80, reason: 'Garlic breadsticks are frequently ordered with Margherita. High margin and very popular as an add-on.' },
        { trigger: '00000000-0000-0000-0000-000000000008', suggest: '00000000-0000-0000-0000-000000000007', boost: 3.90, reason: 'Salad buyers are health-conscious but still enjoy a refreshing drink upgrade.' },
    ];

    for (const rule of upsellRules) {
        const existing = await prisma.upsellRule.findFirst({ where: { triggerItemId: rule.trigger, suggestItemId: rule.suggest } });
        if (!existing) {
            await prisma.upsellRule.create({
                data: {
                    triggerItemId: rule.trigger,
                    suggestItemId: rule.suggest,
                    expectedMarginBoost: rule.boost,
                    reasoning: rule.reason
                }
            });
        }
    }
    console.log(`✅ Seeded ${upsellRules.length} upsell rules`);

    // ─── Sample Orders ────────────────────────────────────────────────────────
    const sampleOrders = [
        {
            orderNumber: 'VOICE-0001', status: 'pending', channel: 'voice', total: 22.50,
            items: [
                { itemId: '00000000-0000-0000-0000-000000000001', qty: 1, price: 15.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000005', qty: 1, price: 6.50, upsell: true },
                { itemId: '00000000-0000-0000-0000-000000000010', qty: 1, price: 3.00, upsell: false },
            ]
        },
        {
            orderNumber: 'VOICE-0002', status: 'preparing', channel: 'voice', total: 30.50,
            items: [
                { itemId: '00000000-0000-0000-0000-000000000002', qty: 1, price: 18.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000004', qty: 1, price: 7.00, upsell: true },
                { itemId: '00000000-0000-0000-0000-000000000007', qty: 1, price: 4.50, upsell: true },
            ]
        },
        {
            orderNumber: 'WEB-0001', status: 'ready', channel: 'web', total: 27.00,
            items: [
                { itemId: '00000000-0000-0000-0000-000000000003', qty: 1, price: 20.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000006', qty: 1, price: 7.00, upsell: true },
            ]
        },
        {
            orderNumber: 'WEB-0002', status: 'completed', channel: 'web', total: 43.00,
            items: [
                { itemId: '00000000-0000-0000-0000-000000000002', qty: 2, price: 18.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000008', qty: 1, price: 9.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000005', qty: 1, price: 6.50, upsell: true },
            ]
        },
        {
            orderNumber: 'VOICE-0003', status: 'pending', channel: 'voice', total: 21.00,
            items: [
                { itemId: '00000000-0000-0000-0000-000000000009', qty: 1, price: 17.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000010', qty: 1, price: 3.00, upsell: false },
                { itemId: '00000000-0000-0000-0000-000000000007', qty: 1, price: 4.50, upsell: true },
            ]
        },
    ];

    for (const o of sampleOrders) {
        const existing = await prisma.order.findFirst({ where: { orderNumber: o.orderNumber } });
        if (!existing) {
            await prisma.order.create({
                data: {
                    restaurantId: restaurant.id,
                    orderNumber: o.orderNumber,
                    status: o.status,
                    channel: o.channel,
                    totalAmount: o.total,
                    wasUpsold: o.items.some(i => i.upsell),
                    rawKot: { items: o.items.map(i => ({ menuItemId: i.itemId, quantity: i.qty })) },
                    orderItems: {
                        create: o.items.map(i => ({
                            menuItemId: i.itemId,
                            quantity: i.qty,
                            unitPrice: i.price,
                            selectedModifiers: [],
                            isUpsellItem: i.upsell
                        }))
                    }
                }
            });
        }
    }
    console.log(`✅ Seeded ${sampleOrders.length} sample orders`);

    // ─── Menu Matrix ──────────────────────────────────────────────────────────
    const existingMatrix = await prisma.menuMatrix.findFirst({ where: { restaurantId: restaurant.id } });
    if (!existingMatrix) {
        await prisma.menuMatrix.create({
            data: {
                restaurantId: restaurant.id,
                matrixSnapshot: {
                    stars: ITEMS.filter(i => i.quadrant === 'Star').map(i => ({
                        id: i.id, name: i.name, category: i.cat,
                        margin: parseFloat((i.price - i.cogs).toFixed(2)),
                        marginPct: parseFloat(((i.price - i.cogs) / i.price * 100).toFixed(1)),
                        salesCount: i.sales, quadrant: 'Star'
                    })),
                    puzzles: ITEMS.filter(i => i.quadrant === 'Puzzle').map(i => ({
                        id: i.id, name: i.name, category: i.cat,
                        margin: parseFloat((i.price - i.cogs).toFixed(2)),
                        marginPct: parseFloat(((i.price - i.cogs) / i.price * 100).toFixed(1)),
                        salesCount: i.sales, quadrant: 'Puzzle'
                    })),
                    plowhorses: ITEMS.filter(i => i.quadrant === 'Plowhorse').map(i => ({
                        id: i.id, name: i.name, category: i.cat,
                        margin: parseFloat((i.price - i.cogs).toFixed(2)),
                        marginPct: parseFloat(((i.price - i.cogs) / i.price * 100).toFixed(1)),
                        salesCount: i.sales, quadrant: 'Plowhorse'
                    })),
                    dogs: ITEMS.filter(i => i.quadrant === 'Dog').map(i => ({
                        id: i.id, name: i.name, category: i.cat,
                        margin: parseFloat((i.price - i.cogs).toFixed(2)),
                        marginPct: parseFloat(((i.price - i.cogs) / i.price * 100).toFixed(1)),
                        salesCount: i.sales, quadrant: 'Dog'
                    }))
                }
            }
        });
    }
    console.log('✅ Seeded Menu Engineering Matrix');

    console.log('\n🎉 Database seeded successfully!');
    console.log(`   Restaurant: ${restaurant.name} (slug: ${restaurant.slug})`);
    console.log(`   Menu Items: ${ITEMS.length}`);
    console.log(`   Orders:     ${sampleOrders.length} (2 pending on KDS)`);
    console.log(`   Upsell Rules: ${upsellRules.length}`);
}

main()
    .catch((e) => {
        console.error('❌ Seed failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
