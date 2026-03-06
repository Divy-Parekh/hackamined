import { Queue, Worker } from 'bullmq';
import { redis } from '../lib/redis';
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const PYTHON_ENGINE_URL = process.env.PYTHON_ENGINE_URL || 'http://localhost:8000';

// Create a BullMQ queue
export const analysisQueue = new Queue('analysisQueue', { connection: redis as any });

// Add a job to the queue
export async function triggerMenuAnalysis(restaurantId: string) {
    try {
        await analysisQueue.add('analyze-menu', { restaurantId }, {
            removeOnComplete: true,
            removeOnFail: false
        });
        console.log(`[Queue] Added analysis job for restaurant: ${restaurantId}`);
    } catch (error) {
        console.error('Failed to add job to queue:', error);
    }
}

// Background Worker to process the jobs
// In a real production app, this might run in a separate Node.js process
export const analysisWorker = new Worker('analysisQueue', async (job) => {
    const { restaurantId } = job.data;
    console.log(`[Worker] Triggering Python Revenue Engine for restaurant: ${restaurantId}`);

    try {
        // Fire-and-forget to the Python FastAPI background task endpoint
        const response = await axios.post(`${PYTHON_ENGINE_URL}/analyze`, {
            restaurantId
        });

        if (response.status === 202) {
            console.log(`[Worker] Python Engine accepted analysis job for ${restaurantId}`);
        } else {
            console.error(`[Worker] Unexpected status from Python Engine: ${response.status}`);
            throw new Error(`Python Engine returned status ${response.status}`);
        }
    } catch (error: any) {
        console.error(`[Worker] Failed to trigger Python Engine:`, error.message);
        throw error; // This will mark the BullMQ job as failed
    }
}, { connection: redis as any });

analysisWorker.on('completed', (job) => {
    console.log(`[Worker] Job ${job.id} completed successfully`);
});

analysisWorker.on('failed', (job, err) => {
    console.error(`[Worker] Job ${job?.id} failed with error:`, err);
});
