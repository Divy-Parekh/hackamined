# AI Restaurant Copilot - API Reference

## 1. Node.js Server (Port 3001)

### Base URL: `http://localhost:3001`

#### `GET /api/orders`
**Query Parameters:**
- `restaurantId` (Required): String
- `status` (Optional): 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed'

#### `GET /api/orders/:id`
Returns full order with `orderItems` joined.

#### `POST /api/orders`
Create an order manually (primarily for testing fallback paths)
**Body:**
```json
{
  "restaurantId": "uuid",
  "channel": "web",
  "items": [
    { "menuItemId": "uuid", "quantity": 1, "unitPrice": 10.5, "isUpsellItem": false }
  ]
}
```

#### `GET /api/menu/:restaurantId`
Returns all active menu items and their modifier groups available.

#### `GET /api/matrix/:restaurantId`
Returns the latest computed BCG matrix snapshot for dashboard visualization.

#### `WS /ws/voice`
Bidirectional WebSocket connection for live audio streaming from Next.js client to the Server FSM.

#### `GET /sse/dashboard`
Server-Sent Events endpoint pushing matrix updates and analytical job status.

#### `GET /sse/kds`
Server-Sent Events endpoint pushing new finalized live orders instantly to the Kitchen.

---

## 2. Python Revenue Engine (Port 8000)

### Base URL: `http://localhost:8000`

#### `POST /analyze`
Triggers the asynchronous matrix calculation and LLM combo generation.
**Body:**
```json
{
  "restaurantId": "uuid"
}
```
**Returns:** `202 Accepted` immediately. Processes via BackgroundTasks.

#### `GET /health`
Returns `{ "status": "ok", "service": "Revenue Engine" }`

---

## 3. Python Voice-Agents (Port 8001)

### Base URL: `http://localhost:8001`
### WebSocket URL: `ws://localhost:8001`

#### `WS /ws/chat`
Bidirectional WebSocket mapping to the local LangGraph Node.js agents, receiving audio/text inputs and outputting Gemini-generated text responses. Maintains FSM state.
