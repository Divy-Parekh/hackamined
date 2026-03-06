import { prisma } from '../../lib/prisma';

// Performs a semantic search against the pgvector embeddings
// This enables "vibe search" (e.g., "something spicy and comforting")
export async function searchMenu(restaurantId: string, query: string, limit: number = 3) {
    try {
        // In a full implementation, you'd first call an embedding model (e.g., OpenAI or Gemini)
        // to embed the `query` string into a vector, and then search Postgres.

        // Mock embedding generation for demonstration purposes
        const mockVector = `[${Array(768).fill(0).map(() => Math.random()).join(',')}]`;

        console.log(`[Tool: searchMenu] Searching menu for vibe: "${query}" in restaurant ${restaurantId}`);

        // This requires pgvector extension setup in Prisma via Unsupported("vector(768)")
        // And executing a raw SQL query since Prisma client doesn't natively expose vector math ops (.e.g, <=> cosine distance)

        // Example conceptual raw query:
        /*
        const items = await prisma.$queryRaw`
          SELECT menu_item_id, source_text, embedding <=> ${mockVector}::vector AS distance
          FROM menu_item_embeddings
          WHERE menu_items.restaurant_id = ${restaurantId}
          ORDER BY distance ASC
          LIMIT ${limit};
        `;
        */

        // Returning mock response for hackathon scaffolding
        const items = await prisma.menuItem.findMany({
            where: { restaurantId, isActive: true },
            take: limit
        });

        return JSON.stringify({
            success: true,
            query,
            results: items.map(item => ({ id: item.id, name: item.name, description: item.description }))
        });

    } catch (error: any) {
        console.error(`[Tool: searchMenu] Error:`, error.message);
        return JSON.stringify({ success: false, error: error.message });
    }
}
