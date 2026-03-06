import express from "express";
import http from "http";
import { WebSocketServer } from "ws";
import cors from "cors";
import dotenv from "dotenv";
import { AIMessage } from "@langchain/core/messages";
import { app as langgraphApp } from "./graph";
import { GoogleGenAI, Modality } from "@google/genai";

dotenv.config();

const expressApp = express();
const port = 3001;

expressApp.use(cors());
expressApp.use(express.json());

// The compiled LangGraph app (stateless — we manage state per-session below)
const compiledApp = langgraphApp;

const server = http.createServer(expressApp);
const wss = new WebSocketServer({ server });

const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
if (!apiKey) {
    console.error("ERROR: No API key found. Set GOOGLE_API_KEY in your .env file.");
    process.exit(1);
}
const ai = new GoogleGenAI({ apiKey });

let sessionCount = 0;

wss.on("connection", async (ws) => {
    sessionCount++;
    const threadId = "session_" + sessionCount;
    console.log(`New client connected: ${threadId}`);

    let geminiSession: any = null;

    try {
        console.log(`Attempting to connect to Gemini Live API...`);
        geminiSession = await (ai.live as any).connect({
            model: "gemini-2.0-flash-live-001",
            config: {
                responseModalities: [Modality.AUDIO],
                systemInstruction: {
                    parts: [
                        {
                            text: `You are a friendly AI voice waiter at a fast food restaurant.
Keep your responses concise, conversational, and suitable for voice.
When a user asks to order something, use the add_to_cart tool to add it to their order.
Assume average prices (e.g. Burger $5, Fries $3) if they don't ask for a specific price.
Always confirm what you've added verbally. Be polite!`,
                        },
                    ],
                },
                tools: [
                    {
                        functionDeclarations: [
                            {
                                name: "add_to_cart",
                                description:
                                    "Adds an item with its name and price to the customer's cart.",
                                parameters: {
                                    type: "OBJECT",
                                    properties: {
                                        name: { type: "STRING" },
                                        price: { type: "NUMBER" },
                                    },
                                    required: ["name", "price"],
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

                            // Let LangGraph update the cart state
                            const result = await compiledApp.invoke({
                                messages: [aiMsg],
                            });

                            // Send cart update to front-end
                            ws.send(
                                JSON.stringify({
                                    type: "cart_update",
                                    cart: result.cart || [],
                                })
                            );

                            // Send tool response back to Gemini so it confirms verbally
                            geminiSession.sendToolResponse({
                                functionResponses: functionCalls.map(
                                    (f: any) => ({
                                        id: f.id,
                                        name: f.name,
                                        response: {
                                            result: "Added to cart successfully.",
                                        },
                                    })
                                ),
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
        console.error("Error connecting to Gemini:", error?.message || error);
        try {
            ws.send(JSON.stringify({ type: "error", message: error?.message || "Failed to connect to Gemini Live API" }));
        } catch (_) { }
        ws.close();
    }
});

server.listen(port, () => {
    console.log(`WebSocket server listening on port ${port}`);
});
