import { Router } from 'express';
import { EventEmitter } from 'events';

export const sseRouter = Router();

// Global event emitter for SSE
export const sseEmitter = new EventEmitter();
sseEmitter.setMaxListeners(50);

// Endpoint for Dashboard updates
sseRouter.get('/dashboard', (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
    });

    const sendEvent = (data: any) => {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    sseEmitter.on('dashboard-update', sendEvent);

    req.on('close', () => {
        sseEmitter.off('dashboard-update', sendEvent);
    });
});

// Endpoint for KDS (Kitchen Display System) updates
sseRouter.get('/kds', (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
    });

    const sendEvent = (data: any) => {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    sseEmitter.on('kds-update', sendEvent);

    req.on('close', () => {
        sseEmitter.off('kds-update', sendEvent);
    });
});
