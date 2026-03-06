import { Router } from 'express';
import { sseEmitter } from './sse';

export const webhookRouter = Router();

// Receives callback from the Python engine when analysis is complete
webhookRouter.post('/analysis-complete', async (req, res) => {
    try {
        const { restaurantId, status, message, timestamp } = req.body;

        console.log(`[Webhook] Received analysis completion for restaurant: ${restaurantId}`);

        // Push SSE event to connected dashboard clients
        // By streaming this, the frontend will automatically refetch the matrix/rules
        sseEmitter.emit('dashboard-update', {
            type: 'ANALYSIS_COMPLETE',
            restaurantId,
            status,
            message,
            timestamp: timestamp || new Date().toISOString()
        });

        res.status(200).json({ success: true, message: 'Webhook processed successfully' });
    } catch (error) {
        console.error('Error processing webhook:', error);
        res.status(500).json({ error: 'Failed to process webhook' });
    }
});
