# Deployment Guide

This repository contains everything required to deploy the system locally or in production via Docker Compose.

## 1. Environment Secrets
Ensure you have created a `.env` file at the root.

```env
DATABASE_URL=postgresql://postgres:password@pg:5432/restaurant_ai
REDIS_URL=redis://redis:6379
GEMINI_API_KEY=your_key
PYTHON_ENGINE_URL=http://engine:8000
PYTHON_VOICE_AGENT_URL=http://voice-agents:8001
WEBHOOK_CALLBACK_URL=http://server:3001/webhook/analysis-complete
NODE_SERVER_PORT=3001
NEXT_PUBLIC_WS_URL=ws://localhost:3001/ws/voice
NEXT_PUBLIC_SSE_URL=http://localhost:3001/see
```

## 2. Global Docker Compose
In a production deployment, all services should be run via Docker.
You would have a root `docker-compose.yml` that includes the `infra/docker-compose.yml` logic (Postgres+Redis) plus the three application containers:
- `client` (Next.js server)
- `server` (Node.js)
- `engine` (Python Uvicorn)
- `voice-agents` (Python Uvicorn)

## 3. Scale Considerations
1. **Node.js**: Extremely lightweight memory footprint. Can be scaled horizontally easily as it is mostly orchestrating DB reads and queueing jobs.
2. **Python Engine**: Requires higher RAM due to pandas `DataFrame` processing. Scale vertically for the background worker container.
3. **Database**: The heaviest bottleneck. Utilize `pgbouncer` connection pooling if expanding beyond 500 connected restaurant tenants to prevent PostgreSQL connection limit starvation from the Node.js Prisma instances.
