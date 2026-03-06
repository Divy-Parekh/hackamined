import WebSocket from "ws";

const ws = new WebSocket("ws://localhost:3002");

ws.on("open", () => {
    console.log("✅ WebSocket connected!");
    ws.close();
});

ws.on("error", (err) => {
    console.error("❌ WebSocket error:", err);
});

ws.on("close", () => {
    console.log("WebSocket closed.");
});
