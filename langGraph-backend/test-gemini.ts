import dotenv from "dotenv";
import { GoogleGenAI, Modality } from "@google/genai";

dotenv.config();

const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
console.log("API Key found:", apiKey ? `${apiKey.substring(0, 10)}...` : "NONE");

if (!apiKey) {
    console.error("No API key found!");
    process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function testGemini() {
    console.log("Testing Gemini Live API connection...");
    try {
        const session = await (ai.live as any).connect({
            model: "gemini-2.0-flash-live-001",
            config: {
                responseModalities: [Modality.AUDIO],
                systemInstruction: {
                    parts: [{ text: "Say hello" }],
                },
            },
            callbacks: {
                onmessage: (msg: any) => {
                    console.log("Gemini message received:", JSON.stringify(msg).substring(0, 200));
                },
                onerror: (e: any) => {
                    console.error("Gemini error callback:", e);
                },
                onclose: () => {
                    console.log("Gemini session closed.");
                },
            },
        });
        console.log("✅ Gemini Live connected successfully!");
        console.log("Session type:", typeof session);

        // Close after 3 seconds
        setTimeout(() => {
            session.close();
            console.log("Test complete, closed session.");
            process.exit(0);
        }, 3000);
    } catch (error: any) {
        console.error("❌ Gemini Live connection FAILED:");
        console.error("Error:", error?.message || error);
        console.error("Full error:", JSON.stringify(error, null, 2));
        process.exit(1);
    }
}

testGemini();
