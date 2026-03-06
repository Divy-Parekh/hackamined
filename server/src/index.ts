import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket as WSClient } from 'ws';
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

// Initialize WebSocket server for real-time voice
const wss = new WebSocketServer({ server, path: '/ws/voice' });

wss.on('connection', (ws) => {
    console.log('New client connected to /ws/voice');

    const pythonWsUrl = process.env.PYTHON_WS_URL || 'ws://127.0.0.1:8001/ws/chat';
    let pythonWs: WSClient | null = null;

    const connectToPython = () => {
        pythonWs = new WSClient(pythonWsUrl);

        pythonWs.on('open', () => {
            console.log('[Proxy] Connected to Python Voice Agent backend');
        });

        pythonWs.on('message', (data) => {
            const text = data.toString();
            console.log(`[Proxy] Python -> Frontend: ${text}`);
            if (ws.readyState === ws.OPEN) {
                ws.send(text);
            }
        });

        pythonWs.on('error', (err) => {
            console.error('[Proxy] Python WS Error:', err.message);
        });

        pythonWs.on('close', () => {
            console.log('[Proxy] Python WS closed, will reconnect on next message');
            pythonWs = null;
        });
    };

    // Open initial connection
    connectToPython();

    ws.on('message', (message) => {
        const textMessage = message.toString();
        console.log(`[Proxy] Frontend -> Python: ${textMessage}`);

        const sendToPython = () => {
            if (pythonWs && pythonWs.readyState === pythonWs.OPEN) {
                pythonWs.send(textMessage);
            } else {
                // Reconnect and retry
                connectToPython();
                pythonWs!.on('open', () => {
                    pythonWs!.send(textMessage);
                });
            }
        };
        sendToPython();
    });

    ws.on('close', () => {
        console.log('[Proxy] Frontend disconnected');
        if (pythonWs && (pythonWs.readyState === pythonWs.OPEN || pythonWs.readyState === pythonWs.CONNECTING)) {
            pythonWs.close();
        }
    });
});

// Import Routes
import { orderRouter, menuRouter, matrixRouter } from './routes/orders.js';
import { webhookRouter } from './routes/webhook.js';
import { sseRouter } from './routes/sse.js';

// Mount Routes
app.use('/api/orders', orderRouter);
app.use('/api/menu', menuRouter);
app.use('/api/matrix', matrixRouter);
app.use('/webhook', webhookRouter);
app.use('/sse', sseRouter);

app.get('/', (req, res) => {
    res.send('AI Restaurant Copilot Voice Orchestrator is running');
});

server.listen(port, () => {
    console.log(`Server listening on port ${port}`);
});
