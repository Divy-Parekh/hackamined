import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';
import { GoogleGenAI } from '@google/genai';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export function setupVoiceWebSocket(server: Server) {
    const wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
        if (request.url === '/ws/voice') {
            wss.handleUpgrade(request, socket, head, (ws) => {
                wss.emit('connection', ws, request);
            });
        }
    });

    wss.on('connection', async (ws: WebSocket) => {
        console.log('[Voice WS] Client connected to Native Gemini Server');
        ws.send(JSON.stringify({ type: 'status', message: 'Connected to Gemini 2.5 Flash Native Waiter...' }));

        const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
        if (!apiKey) {
            ws.send(JSON.stringify({ type: 'error', message: 'Missing Gemini API Key' }));
            ws.close();
            return;
        }

        const restaurantSlug = process.env.DEFAULT_RESTAURANT_ID || 'sample-pizzeria';
        let restaurantId: string | null = null;
        let currentOrderId: string | null = null;

        try {
            const restaurant = await prisma.restaurant.findUnique({ where: { slug: restaurantSlug } });
            if (restaurant) restaurantId = restaurant.id;
        } catch (e) {
            console.error("Error fetching restaurant ID:", e);
        }

        let menuContext = "";
        let menuItemsRaw: any[] = [];
        if (restaurantId) {
            try {
                menuItemsRaw = await prisma.menuItem.findMany({ where: { restaurantId, isActive: true } });
                menuContext = "\n\nHere is the current menu:\n" + menuItemsRaw.map(i => `- ${i.name} (₹${i.sellingPrice}) — ${i.category}${i.description ? ': ' + i.description : ''}`).join('\n');
            } catch (e) {
                console.error("Error fetching menu context:", e);
            }
        }

        const systemInstruction = `You are a friendly AI voice waiter at a restaurant. Your job is to take food orders over the phone.

RULES:
- Keep your responses concise, conversational, and suitable for voice text-to-speech.
- Speak in a friendly, natural tone. You MUST mix English and Hindi (Hinglish) if the customer does or speak purely in Hindi if requested.
- When a user asks to order something, use the add_to_cart tool to add it.
- Use the search_menu tool if the customer asks for something vague like "something spicy" or "what desserts do you have".
- AGGRESSIVE UPSELL: After adding any main items to the cart, you MUST ALWAYS check for high-margin upsells by calling the get_upsell tool. Actively convince the customer to buy these high-margin combos or add-ons (e.g., Lava Cake, drinks) to increase the restaurant's revenue! Do this naturally but persistently.
- Always confirm what you've added and the price.
- PLACING ORDER: When the customer is done ordering and agrees to finish the order, summarize the final order and explicitly tell them their order is placed successfully.
- Be polite and helpful!${menuContext}`;


        const ai = new GoogleGenAI({ apiKey });
        const chat = ai.chats.create({
            model: "gemini-2.5-flash",
            config: {
                systemInstruction: systemInstruction,
                temperature: 0.7,
                tools: [{
                    functionDeclarations: [
                        {
                            name: "add_to_cart",
                            description: "Adds a menu item to the customer's order. Use the exact item name from the menu.",
                            parameters: {
                                type: "OBJECT",
                                properties: {
                                    name: { type: "STRING", description: "The exact name of the menu item" },
                                    quantity: { type: "NUMBER", description: "How many to add (default 1)" }
                                },
                                required: ["name"]
                            }
                        },
                        {
                            name: "search_menu",
                            description: "Search the restaurant menu by keyword, category, or vibe (e.g. 'something spicy', 'desserts', 'vegetarian').",
                            parameters: {
                                type: "OBJECT",
                                properties: {
                                    query: { type: "STRING", description: "Search query or vibe description" }
                                },
                                required: ["query"]
                            }
                        },
                        {
                            name: "get_upsell",
                            description: "Check if there are any recommended add-ons or combos for the items already in the cart.",
                            parameters: {
                                type: "OBJECT",
                                properties: {
                                    reason: { type: "STRING", description: "Why you are checking for upsell" }
                                },
                                required: []
                            }
                        }
                    ]
                }]
            }
        });

        ws.on('message', async (message) => {
            try {
                const data = JSON.parse(message.toString());
                if (data.text) {
                    console.log(`[Voice WS] Received text: ${data.text}`);

                    let aiResponse = await chat.sendMessage({ message: data.text });

                    // Handle tool calls in a loop if necessary
                    while (aiResponse.functionCalls && aiResponse.functionCalls.length > 0) {
                        const functionResponses = [];

                        for (const call of aiResponse.functionCalls) {
                            console.log(`[Voice WS] Tool Call: ${call.name}`, call.args);
                            let responseData: any = { success: true };

                            if (call.name === 'search_menu') {
                                const q = (call.args.query as string || "").toLowerCase();
                                const results = menuItemsRaw.filter(i => i.name.toLowerCase().includes(q) || i.category?.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q));
                                responseData = { results: results.slice(0, 5).map(r => ({ name: r.name, price: r.sellingPrice, category: r.category })) };
                            }
                            else if (call.name === 'add_to_cart') {
                                const qName = (call.args.name as string || "").toLowerCase();
                                const qty = Number(call.args.quantity) || 1;
                                const item = menuItemsRaw.find(i => i.name.toLowerCase() === qName) || menuItemsRaw.find(i => i.name.toLowerCase().includes(qName));

                                if (item) {
                                    const res = await fetch(`http://127.0.0.1:3001/api/orders`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                            restaurantId,
                                            channel: 'voice-native',
                                            items: [{ menuItemId: item.id, quantity: qty, unitPrice: item.sellingPrice, isUpsellItem: false }]
                                        })
                                    });
                                    if (res.ok) {
                                        const order = await res.json();
                                        currentOrderId = order.id;
                                        responseData = { success: true, message: `Added ${qty}x ${item.name} to order. Order ID: ${order.orderNumber}` };

                                        // Broadcast cart update to client
                                        ws.send(JSON.stringify({
                                            type: 'cart_update',
                                            cart: [{ id: item.id, name: item.name, price: item.sellingPrice, quantity: qty }]
                                        }));
                                    } else {
                                        responseData = { success: false, message: 'Failed to create order in DB.' };
                                    }
                                } else {
                                    responseData = { success: false, message: `Item ${call.args.name} not found in menu.` };
                                }
                            }
                            else if (call.name === 'get_upsell') {
                                // Mock upsell check for simplicity, or we can fetch the actual endpoint
                                responseData = { success: true, message: 'Consider suggesting a refreshing Sparkling Lemonade or Choco Lava Cake high margin desserts.' };
                            }

                            functionResponses.push({
                                functionResponse: {
                                    name: call.name,
                                    response: responseData
                                }
                            });
                        }

                        // Send tool responses back to Gemini
                        aiResponse = await chat.sendMessage(functionResponses);
                    }

                    if (aiResponse.text) {
                        ws.send(JSON.stringify({ response: aiResponse.text }));
                    }
                }
            } catch (err: any) {
                console.error("[Voice WS] Error processing message:", err.message);
                ws.send(JSON.stringify({ type: 'error', message: 'Error communicating with AI.' }));
            }
        });

        ws.on('close', () => {
            console.log('[Voice WS] Client disconnected');
        });
    });
}
