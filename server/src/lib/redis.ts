import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Singleton Redis client for high-speed cache
export const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: null, // Required by BullMQ
});

redis.on('error', (error) => {
    console.error('Redis connection error:', error);
});

redis.on('connect', () => {
    console.log('Connected to Redis');
});
