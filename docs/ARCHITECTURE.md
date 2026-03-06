# Extended Architecture Notes

The AI Restaurant Copilot & Revenue Engine employs a highly decoupled microservices architecture designed to achieve two contrasting performance profiles: High-Throughput Reatime Interaction and Heavy Analytical Processing.

## 1. The Realtime Gateway (Node.js + Python voice-agents)
The frontend connects purely via `wss://` sockets to Node.js. 
Node.js acts as an orchestration router. It manages the `bullmq` queues, serves basic REST API GET endpoints and coordinates state flow. However, the heavy AI conversational logic is decoupled to Python (`voice-agents` service) to utilize the extensive `langchain-google-genai` and `langgraph` Python ecosystem natively.

1. User speaks in `client` -> audio blob to `server` via WS.
2. `server` pipes data to `voice-agents` via HTTP/WS connection locally.
3. `voice-agents` maintains the FSM (`greeting -> ordering -> upselling -> checkout`). It invokes Gemini 1.5 Flash.
4. If `voice-agents` detects an intent requiring DB interaction (e.g., getting an upsell rule), it routes back to `server` via Webhooks/REST to execute local Prisma hooks (`getUpsell`,`searchMenu`,`modifyCart`).

## 2. The Analytical Engine
Pandas handles vectorized calculations of Contribution Margin (`SP - COGS`) across 10,000s of items quickly. LLMs (Gemini) are notoriously bad at raw math; hence the heavy math is offloaded to Pandas. Once aggregated into quadrants, only the high-value summary token array is sent to Gemini to generate reasoning-backed Combo Rules.

BullMQ (Redis-backed) is utilized exactly because analysis jobs can take 15-30 seconds. This avoids blocking Node's main event loop and prevents HTTP timeout dropoffs.

## 3. Real-Time Push 
To eliminate "refresh dependency" for Restaurant Owners:
- The Engine posts a webhook success callback to the Node.js API upon completing rules generation.
- The Node.js API immediately broadcasts to all connected Next.js Dashboard clients via Server-Sent Events (SSE).
- The Next.js client intercepts the event, triggers a silient `fetch()` of the new matrix data, and React state updates the Matrix UI seamlessly.
