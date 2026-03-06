import express from "express";
import http from "http";
import { WebSocketServer } from "ws";
import cors from "cors";
import dotenv from "dotenv";
import { AIMessage } from "@langchain/core/messages";
import { app as langgraphApp } from "./graph";
import { GoogleGenAI, Modality } from "@google/genai";
import { executeGetMenu } from "./tools";

dotenv.config();

const expressApp = express();
const port = process.env.PORT || 3002;

expressApp.use(cors());
expressApp.use(express.json());

// The compiled LangGraph app
const compiledApp = langgraphApp;

const server = http.createServer(expressApp);
const wss = new WebSocketServer({ server });

const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
if (!apiKey) {
    console.error(
        "ERROR: No API key found. Set GOOGLE_API_KEY or GEMINI_API_KEY in your .env file."
    );
    process.exit(1);
}
const ai = new GoogleGenAI({ apiKey });

// Default restaurant ID — in production this would come from auth/session
const DEFAULT_RESTAURANT_ID =
    process.env.DEFAULT_RESTAURANT_ID || "restaurant-1";

let sessionCount = 0;

// Health check
expressApp.get("/", (_req, res) => {
    res.json({
        status: "running",
        service: "langGraph-backend (Voice Agent)",
        port,
    });
});

wss.on("connection", async (ws) => {
    sessionCount++;
    const threadId = "session_" + sessionCount;
    const restaurantId = DEFAULT_RESTAURANT_ID;
    let currentOrderId: string | null = null;

    console.log(`New client connected: ${threadId} (restaurant: ${restaurantId})`);

    // Send immediate acknowledgment to client
    ws.send(JSON.stringify({
        type: "status",
        message: "Connected to voice agent. Initializing Gemini Live...",
    }));

    let geminiSession: any = null;

    // Pre-fetch the menu to include in the system prompt
    let menuContext = "";
    try {
        const menuResult = await executeGetMenu(restaurantId);
        const menuData = JSON.parse(menuResult);
        if (menuData.success && menuData.items) {
            menuContext = "\n\nHere is the current menu:\n" +
                menuData.items
                    .map(
                        (item: any) =>
                            `- ${item.name} (₹${item.price}) — ${item.category}${item.description ? ": " + item.description : ""}`
                    )
                    .join("\n");
        }
    } catch (e) {
        console.warn("Could not pre-fetch menu:", e);
    }

    try {
        console.log(`Attempting to connect to Gemini Live API...`);
        geminiSession = await (ai.live as any).connect({
            model: "gemini-2.0-flash-live-001",
            config: {
                responseModalities: [Modality.AUDIO],
                systemInstruction: {
                    parts: [
                        {
                            text: `You are a friendly AI voice waiter at a restaurant. Your job is to take food orders over the phone.

RULES:
- Keep your responses concise, conversational, and suitable for voice.
- Speak in a friendly, natural tone. You can mix English and Hindi (Hinglish) if the customer does.
- When a user asks to order something, use the add_to_cart tool to add it.
- Use the search_menu tool if the customer asks for something vague like "something spicy" or "what desserts do you have".
- After adding items, check if there's an upsell by calling get_upsell tool.
- Always confirm what you've added and the price.
- When the customer is done ordering, summarize the order and total.
- Be polite and helpful!${menuContext}`,
                        },
                    ],
                },
                tools: [
                    {
                        functionDeclarations: [
                            {
                                name: "add_to_cart",
                                description:
                                    "Adds a menu item to the customer's order. Use the exact item name from the menu.",
                                parameters: {
                                    type: "OBJECT",
                                    properties: {
                                        name: {
                                            type: "STRING",
                                            description:
                                                "The name of the menu item to add",
                                        },
                                        price: {
                                            type: "NUMBER",
                                            description:
                                                "The price of the item",
                                        },
                                        quantity: {
                                            type: "NUMBER",
                                            description:
                                                "How many to add (default 1)",
                                        },
                                    },
                                    required: ["name", "price"],
                                },
                            },
                            {
                                name: "get_upsell",
                                description:
                                    "Check if there are any recommended add-ons or combos for the items already in the cart. Call this after adding items to suggest high-margin pairings.",
                                parameters: {
                                    type: "OBJECT",
                                    properties: {
                                        reason: {
                                            type: "STRING",
                                            description:
                                                "Why you are checking for upsell",
                                        },
                                    },
                                    required: [],
                                },
                            },
                            {
                                name: "search_menu",
                                description:
                                    "Search the restaurant menu by keyword, category, or vibe (e.g. 'something spicy', 'desserts', 'vegetarian'). Use this when the customer isn't sure what they want.",
                                parameters: {
                                    type: "OBJECT",
                                    properties: {
                                        query: {
                                            type: "STRING",
                                            description:
                                                "Search query or vibe description",
                                        },
                                    },
                                    required: ["query"],
                                },
                            },
                        ],
                    },
                ],
            },
            callbacks: {
                onmessage: async (serverMessage: any) => {
                    // Forward audio chunks to the client
                    const parts =
                        serverMessage.serverContent?.modelTurn?.parts;
                    if (parts) {
                        for (const part of parts) {
                            if (part.inlineData?.data) {
                                ws.send(
                                    JSON.stringify({
                                        type: "audio",
                                        data: part.inlineData.data,
                                    })
                                );
                            }
                        }
                    }

                    // Handle tool calls from Gemini
                    if (serverMessage.toolCall) {
                        const functionCalls =
                            serverMessage.toolCall.functionCalls;
                        if (functionCalls && functionCalls.length > 0) {
                            const toolCallsForLangchain = functionCalls.map(
                                (f: any) => ({
                                    id:
                                        f.id ||
                                        Math.random()
                                            .toString(36)
                                            .substring(7),
                                    name: f.name || "unknown",
                                    args: f.args || {},
                                })
                            );

                            const aiMsg = new AIMessage({
                                content: "",
                                tool_calls: toolCallsForLangchain,
                            });

                            // Let LangGraph execute the tools (which call server APIs)
                            const result = await compiledApp.invoke({
                                messages: [aiMsg],
                                restaurantId,
                                orderId: currentOrderId,
                            });

                            // Track order ID for subsequent calls
                            if (result.orderId) {
                                currentOrderId = result.orderId;
                            }

                            // Send cart update to front-end
                            ws.send(
                                JSON.stringify({
                                    type: "cart_update",
                                    cart: result.cart || [],
                                    orderId: currentOrderId,
                                })
                            );

                            // Build tool responses for Gemini
                            const toolResponses = await Promise.all(
                                functionCalls.map(async (f: any) => {
                                    let responseText =
                                        "Operation completed successfully.";

                                    // Provide meaningful responses back to Gemini
                                    if (f.name === "add_to_cart") {
                                        const cartItems = result.cart || [];
                                        const lastItem =
                                            cartItems[cartItems.length - 1];
                                        if (lastItem) {
                                            responseText = `Added ${lastItem.quantity}x ${lastItem.name} (₹${lastItem.price}) to the order.`;
                                        }
                                    } else if (f.name === "search_menu") {
                                        // Re-execute search to get the results for Gemini
                                        const { executeSearchMenu } =
                                            await import("./tools");
                                        const searchResult =
                                            await executeSearchMenu(
                                                restaurantId,
                                                f.args?.query || ""
                                            );
                                        responseText = searchResult;
                                    } else if (f.name === "get_upsell") {
                                        const { executeGetUpsell } =
                                            await import("./tools");
                                        const cartIds = (
                                            result.cart || []
                                        ).map((item: any) => item.id);
                                        const upsellResult =
                                            await executeGetUpsell(
                                                restaurantId,
                                                cartIds
                                            );
                                        responseText = upsellResult;
                                    }

                                    return {
                                        id: f.id,
                                        name: f.name,
                                        response: {
                                            result: responseText,
                                        },
                                    };
                                })
                            );

                            // Send tool responses back to Gemini
                            geminiSession.sendToolResponse({
                                functionResponses: toolResponses,
                            });
                        }
                    }
                },
                onerror: (e: any) => {
                    console.error("Gemini Live Error:", e);
                },
                onclose: () => {
                    console.log("Gemini Live session closed.");
                },
            },
        });

        // Pipe audio from front-end client to Gemini
        ws.on("message", (message) => {
            try {
                const data = JSON.parse(message.toString());
                if (data.type === "audio" && data.data) {
                    geminiSession.sendRealtimeInput({
                        media: {
                            mimeType: "audio/pcm;rate=16000",
                            data: data.data, // base64 string
                        },
                    });
                }
            } catch (e) {
                console.error("Error handling client message:", e);
            }
        });

        ws.on("close", () => {
            console.log(`Client disconnected: ${threadId}`);
            if (geminiSession) geminiSession.close();
        });
    } catch (error: any) {
        console.error(
            "Error connecting to Gemini:",
            error?.message || error
        );
        try {
            ws.send(
                JSON.stringify({
                    type: "error",
                    message:
                        error?.message ||
                        "Failed to connect to Gemini Live API",
                })
            );
        } catch (_) { }
        ws.close();
    }
});

server.listen(Number(port), "0.0.0.0", () => {
    console.log(`🎙️  langGraph Voice Agent listening on port ${port}`);
    console.log(`   → WebSocket: ws://0.0.0.0:${port}`);
    console.log(`   → Server API: ${process.env.SERVER_API_URL || "http://localhost:3001"}`);
});
