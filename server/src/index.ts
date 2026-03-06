import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import dotenv from 'dotenv';

// Load env
dotenv.config();

const app = express();
const port = process.env.NODE_SERVER_PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Create HTTP server
const server = createServer(app);

// ──────────────────────────────────────────────────────────────
// Native Voice Agent Setup using Gemini 2.5 Flash
// ──────────────────────────────────────────────────────────────
import { setupVoiceWebSocket } from './routes/voice.js';
setupVoiceWebSocket(server);

// Import Routes
import { orderRouter, menuRouter, matrixRouter, upsellRouter } from './routes/orders.js';
import { webhookRouter } from './routes/webhook.js';
import { sseRouter } from './routes/sse.js';

// Mount Routes
app.use('/api/orders', orderRouter);
app.use('/api/menu', menuRouter);
app.use('/api/matrix', matrixRouter);
app.use('/api/upsell', upsellRouter);
app.use('/webhook', webhookRouter);
app.use('/sse', sseRouter);

app.get('/', (req, res) => {
    res.json({
        status: 'running',
        service: 'AI Restaurant Copilot — Server (REST/DB/Redis/Voice)',
        port,
    });
});

server.listen(Number(port), "0.0.0.0", () => {
    console.log(`⚡ Server listening on port ${port}`);
    console.log(`   → REST API: http://127.0.0.1:${port}/api`);
    console.log(`   → SSE: http://127.0.0.1:${port}/sse`);
    console.log(`   → Voice WS: ws://127.0.0.1:${port}/ws/voice`);
});
