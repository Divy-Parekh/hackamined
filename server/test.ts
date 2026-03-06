import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function run() {
    const rest = await prisma.restaurant.findUnique({ where: { slug: 'sample-pizzeria' } });
    console.log('Restaurant:', rest);
    if (rest) {
        const matrix = await prisma.menuMatrix.findFirst({ where: { restaurantId: rest.id } });
        console.log('Matrix:', matrix);
    }
    await prisma.$disconnect();
}
run().catch(console.error);
