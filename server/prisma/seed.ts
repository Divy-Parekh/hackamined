import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    // Create sample restaurant
    const restaurant = await prisma.restaurant.upsert({
        where: { slug: 'sample-pizzeria' },
        update: {},
        create: {
            name: 'Sample Pizzeria',
            slug: 'sample-pizzeria',
            settings: {
                voiceLanguage: 'Hinglish',
                bargeIn: true
            }
        }
    });

    // Create menu items (upsert to avoid duplicates on re-seed)
    const margherita = await prisma.menuItem.upsert({
        where: { id: '00000000-0000-0000-0000-000000000001' },
        update: {},
        create: {
            id: '00000000-0000-0000-0000-000000000001',
            restaurantId: restaurant.id,
            name: 'Margherita Pizza',
            description: 'Classic cheese and tomato pizza',
            sellingPrice: 15.00,
            cogs: 4.00,
            category: 'Pizza',
            matrixQuadrant: 'Star',
            salesCount: 150
        }
    });

    const lavaCake = await prisma.menuItem.upsert({
        where: { id: '00000000-0000-0000-0000-000000000002' },
        update: {},
        create: {
            id: '00000000-0000-0000-0000-000000000002',
            restaurantId: restaurant.id,
            name: 'Choco Lava Cake',
            description: 'Warm chocolate cake with gooey center',
            sellingPrice: 6.00,
            cogs: 1.50,
            category: 'Dessert',
            matrixQuadrant: 'Puzzle',
            salesCount: 30
        }
    });

    // Create modifiers (skip if already exists)
    const existingGroup = await prisma.modifierGroup.findFirst({ where: { menuItemId: margherita.id, name: 'Crust Type' } });
    if (!existingGroup) {
        await prisma.modifierGroup.create({
            data: {
                menuItemId: margherita.id,
                name: 'Crust Type',
                minSelections: 1,
                maxSelections: 1,
                modifiers: {
                    create: [
                        { name: 'Thin Crust', extraPrice: 0 },
                        { name: 'Cheese Burst', extraPrice: 3.00 }
                    ]
                }
            }
        });
    }

    // Create upsell rule (skip if exists)
    const existingRule = await prisma.upsellRule.findFirst({ where: { triggerItemId: margherita.id, suggestItemId: lavaCake.id } });
    if (!existingRule) {
        await prisma.upsellRule.create({
            data: {
                triggerItemId: margherita.id,
                suggestItemId: lavaCake.id,
                expectedMarginBoost: 4.50,
                reasoning: 'Customers ordering pizzas often want a hot dessert afterwards. Choco Lava Cake has high margin but low visibility.',
            }
        });
    }

    // Seed a MenuMatrix so the dashboard has data to display
    const existingMatrix = await prisma.menuMatrix.findFirst({ where: { restaurantId: restaurant.id } });
    if (!existingMatrix) {
        await prisma.menuMatrix.create({
            data: {
                restaurantId: restaurant.id,
                matrixSnapshot: {
                    stars: [{ id: margherita.id, name: 'Margherita Pizza', quadrant: 'Star', margin: 11.00, salesCount: 150 }],
                    puzzles: [{ id: lavaCake.id, name: 'Choco Lava Cake', quadrant: 'Puzzle', margin: 4.50, salesCount: 30 }],
                    plowhorses: [],
                    dogs: []
                }
            }
        });
    }

    console.log('Database seeded successfully.');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
