<p align="center">
  <img src="./assets/banner.png" alt="AI Restaurant Copilot & Revenue Engine" width="600"/>
</p>

<h1 align="center">🍽️ AI Restaurant Copilot & Revenue Engine</h1>

<p align="center">
  <strong>Turn every phone call into a data-driven, profit-maximizing interaction.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js"/>
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python"/>
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI"/>
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL"/>
  <img src="https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis"/>
  <img src="https://img.shields.io/badge/LangGraph-1C3C3C?style=for-the-badge&logo=langchain&logoColor=white" alt="LangGraph"/>
  <img src="https://img.shields.io/badge/Gemini_AI-8E75B2?style=for-the-badge&logo=google&logoColor=white" alt="Gemini"/>
</p>

<p align="center">
  <a href="#-executive-summary">Summary</a> •
  <a href="#-system-architecture">Architecture</a> •
  <a href="#%EF%B8%8F-tech-stack-breakdown">Tech Stack</a> •
  <a href="#-database-schema">Database</a> •
  <a href="#-core-data-flows">Flows</a> •
  <a href="#-getting-started">Setup</a> •
  <a href="#-api-reference">API</a>
</p>

---

## 📋 Executive Summary

**AI Restaurant Copilot & Revenue Engine** is a **B2B SaaS platform** designed to replace a restaurant's operational guesswork with **data-driven intelligence** and **automate voice-based order taking**. Built for a hackathon, the system targets two critical pain points in the food & beverage industry:

| Problem | Our Solution |
|---|---|
| Menu pricing and combo decisions are made by gut feeling | **Revenue Intelligence Engine** uses contribution-margin analysis & AI-driven menu engineering |
| Phone orders are slow, error-prone, and miss upsell opportunities | **AI Voice Copilot** delivers real-time, multilingual (Hinglish/English) voice ordering with dynamic upselling |

### The Two Core Modules

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│   🧠 THE BRAIN — Revenue Intelligence Engine                       │
│   ─────────────────────────────────────────                         │
│   • Calculates item-level profitability (Selling Price − COGS)      │
│   • Categorizes menu items via the BCG-inspired Menu Matrix:        │
│     ⭐ Stars  |  🧩 Puzzles  |  🐴 Plowhorses  |  🐕 Dogs          │
│   • Generates smart, high-margin combo upsell rules via LLM        │
│                                                                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   🎙️ THE FACE — AI Voice Copilot                                   │
│   ─────────────────────────────────                                 │
│   • Real-time, multilingual voice assistant (Hinglish/English)      │
│   • Handles natural interruptions ("barge-in" support)              │
│   • Dynamically upsells using the Engine's pre-calculated rules     │
│   • Outputs structured JSON orders (KOT) to the kitchen            │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🏗️ System Architecture

The platform follows a **distributed Microservices Architecture** to cleanly separate real-time I/O from heavy analytical processing.

### High-Level Architecture Diagram

```mermaid
graph TB
    subgraph CLIENT["🖥️ Client & Presentation Layer"]
        direction LR
        DASH["📊 Owner Dashboard"]
        SIM["🎙️ Voice Simulator"]
        KDS["🍳 Kitchen Display"]
    end

    subgraph VOICE["⚡ Real-Time Voice Orchestrator — Node.js"]
        direction TB
        WS["WebSocket Gateway"]
        LG["LangGraph Agent<br/><i>Stateful Conversation FSM</i>"]
        TOOLS["Tool Calling Layer<br/><i>modify_cart · get_upsell</i>"]
        REALTIME["Multimodal Realtime API<br/><i>Gemini Live / OpenAI</i>"]
    end

    subgraph REVENUE["🧠 Revenue Intelligence Engine — Python"]
        direction TB
        FASTAPI["FastAPI Server"]
        PANDAS["Pandas Processor<br/><i>Contribution Margin · Velocity</i>"]
        GEMINI["Gemini 1.5 Flash<br/><i>AI Strategist</i>"]
        BG["Background Tasks<br/><i>Async Processing</i>"]
    end

    subgraph DATA["💾 Data & Storage Layer"]
        direction LR
        PG["🐘 PostgreSQL<br/><i>+ Prisma ORM</i>"]
        REDIS["⚡ Redis Cache<br/><i>Upsell Rules</i>"]
        PGVEC["🔍 pgvector<br/><i>Semantic Search</i>"]
    end

    SIM -->|"Audio Stream<br/>(WebSocket)"| WS
    WS --> LG
    LG --> REALTIME
    LG --> TOOLS
    TOOLS --> PG
    TOOLS --> REDIS
    TOOLS --> PGVEC

    DASH -->|"REST + SSE"| VOICE
    KDS -->|"REST / SSE"| VOICE

    VOICE -->|"BullMQ Trigger"| FASTAPI
    FASTAPI --> PANDAS
    PANDAS --> GEMINI
    GEMINI --> BG
    BG -->|"Save Matrix"| PG
    BG -->|"Save Rules"| REDIS
    BG -->|"Webhook Callback"| VOICE

    style CLIENT fill:#1e1b4b,stroke:#6366f1,color:#e0e7ff
    style VOICE fill:#0c4a6e,stroke:#0ea5e9,color:#e0f2fe
    style REVENUE fill:#3b0764,stroke:#a855f7,color:#f3e8ff
    style DATA fill:#1c1917,stroke:#f59e0b,color:#fef3c7
```

### Layer Breakdown

#### A. Client & Presentation Layer `Next.js + Tailwind CSS`

| Interface | Purpose | Key Technology |
|---|---|---|
| **Owner Dashboard** | Visualizes Menu Engineering Matrix & tracks automated upsell revenue | Charts, SSE live updates |
| **Voice Simulator** | Web-based "phone" interface for testing the AI copilot | `MediaRecorder` API, WebSockets |
| **Kitchen Display (KDS)** | Shows finalized JSON orders (KOT) to kitchen staff | Real-time SSE push |

#### B. Real-Time Voice Orchestrator `Node.js + Express`

| Component | Responsibility |
|---|---|
| **Agentic Routing (LangGraph)** | Maintains stateful conversational memory through a finite-state machine: `Greeting → Ordering → Upselling → Checkout` |
| **AI Engine** | Connects to a **Multimodal Realtime API** (Gemini Live / OpenAI Realtime) via WebSockets for ultra-low latency (~300ms) audio-in/audio-out with native "barge-in" support |
| **Tool Calling** | LangGraph triggers local backend tools (`modify_cart`, `get_upsell`) to interact with the database and cache |
| **BullMQ** | Job queue for triggering the Python Revenue Engine asynchronously |
| **SSE Push** | Pushes live updates of background jobs to the frontend dashboard |

#### C. Revenue Intelligence Engine `Python + FastAPI`

| Component | Responsibility |
|---|---|
| **Data Processing (Pandas)** | Calculates **Contribution Margin** (`Selling Price − COGS`) and sales velocity across all menu items |
| **AI Strategist (Gemini 1.5 Flash)** | Analyzes menu data to generate optimal high-margin food pairing / combo rules |
| **Async Webhook Pattern** | Processes data in the background via `BackgroundTasks`, then fires a webhook back to Node.js upon completion to avoid HTTP timeouts |

#### D. Data & Storage Layer

| Store | Purpose | Why Chosen |
|---|---|---|
| **PostgreSQL + Prisma** | Normalized source of truth — restaurants, menus, orders, modifiers | ACID compliance, relational integrity, multi-tenancy via `restaurant_id` |
| **Redis** | High-speed cache for upsell rules (e.g., `pizza → choco_lava_cake`) | Sub-millisecond lookups during live voice calls |
| **pgvector** | Semantic search — embeddings of menu descriptions | Enables "vibe search" (e.g., *"something spicy and comforting"*) |

---

## ⚙️ Tech Stack Breakdown

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| **Next.js** | 14+ | React meta-framework — SSR, routing, API routes |
| **Tailwind CSS** | 3.x | Utility-first CSS for responsive, modern UI |
| **MediaRecorder API** | Web Standard | Captures audio from the user's microphone |
| **WebSocket (client)** | Native | Real-time bidirectional audio streaming |

### Backend — Voice Orchestrator
| Technology | Version | Purpose |
|---|---|---|
| **Node.js** | 20 LTS | Runtime for the real-time voice server |
| **Express.js** | 4.x | HTTP framework for REST endpoints & SSE |
| **LangGraph** | Latest | Agentic state machine for multi-turn conversation |
| **BullMQ** | Latest | Redis-backed job queue — triggers the Python engine |
| **Prisma ORM** | 5.x | Type-safe database client for PostgreSQL |
| **WebSocket (ws)** | Latest | Server-side WebSocket implementation |

### Backend — Revenue Engine
| Technology | Version | Purpose |
|---|---|---|
| **Python** | 3.11+ | Runtime for the analytical engine |
| **FastAPI** | 0.100+ | Async HTTP framework with automatic OpenAPI docs |
| **Pandas** | 2.x | Tabular data processing & margin calculations |
| **Google Gemini 1.5 Flash** | Latest | LLM for generating combo/upsell strategies |
| **httpx** | Latest | Async HTTP client for webhook callbacks |

### Data & Infrastructure
| Technology | Version | Purpose |
|---|---|---|
| **PostgreSQL** | 16 | Primary relational database |
| **pgvector** | 0.5+ | Vector similarity search extension for Postgres |
| **Redis** | 7+ | In-memory cache for upsell rules & BullMQ |
| **Docker** | Latest | Containerization of all services |
| **Docker Compose** | Latest | Multi-container orchestration for local dev |

---

## 🗄️ Database Schema

The PostgreSQL schema is **highly normalized** and designed for **SaaS multi-tenancy** via the `restaurant_id` foreign key.

### Entity Relationship Diagram

```mermaid
erDiagram
    RESTAURANTS ||--o{ MENU_ITEMS : "has many"
    RESTAURANTS ||--o{ ORDERS : "receives"
    RESTAURANTS ||--o{ MENU_MATRICES : "has snapshots"
    MENU_ITEMS ||--o{ MODIFIER_GROUPS : "has"
    MODIFIER_GROUPS ||--o{ MODIFIERS : "contains"
    MENU_ITEMS ||--o{ ORDER_ITEMS : "included in"
    ORDERS ||--o{ ORDER_ITEMS : "contains"
    MENU_ITEMS ||--o{ UPSELL_RULES : "triggers"
    MENU_ITEMS ||--o{ UPSELL_RULES : "suggests"
    MENU_ITEMS ||--o{ MENU_ITEM_EMBEDDINGS : "has vector"

    RESTAURANTS {
        uuid id PK
        string name
        string slug UK
        jsonb settings
        timestamp created_at
    }

    MENU_ITEMS {
        uuid id PK
        uuid restaurant_id FK
        string name
        string description
        decimal selling_price
        decimal cogs
        decimal contribution_margin "Computed"
        int sales_count
        string category
        enum matrix_quadrant "Star|Puzzle|Plowhorse|Dog"
        boolean is_active
        timestamp updated_at
    }

    MODIFIER_GROUPS {
        uuid id PK
        uuid menu_item_id FK
        string name
        int min_selections "Enforced constraint"
        int max_selections
    }

    MODIFIERS {
        uuid id PK
        uuid group_id FK
        string name
        decimal extra_price
    }

    ORDERS {
        uuid id PK
        uuid restaurant_id FK
        string order_number
        enum status "pending|confirmed|preparing|ready|completed"
        decimal total_amount
        boolean was_upsold "Analytics flag"
        jsonb raw_kot "Kitchen Order Ticket JSON"
        string channel "voice|web|walk-in"
        timestamp created_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        int quantity
        decimal unit_price
        jsonb selected_modifiers
        boolean is_upsell_item
    }

    UPSELL_RULES {
        uuid id PK
        uuid trigger_item_id FK "When this is ordered..."
        uuid suggest_item_id FK "...suggest this"
        decimal expected_margin_boost
        string reasoning "LLM-generated explanation"
        boolean is_active
        timestamp generated_at
    }

    MENU_MATRICES {
        uuid id PK
        uuid restaurant_id FK
        jsonb matrix_snapshot "Full BCG matrix at point-in-time"
        timestamp computed_at
    }

    MENU_ITEM_EMBEDDINGS {
        uuid id PK
        uuid menu_item_id FK
        vector embedding "768-dim via pgvector"
        text source_text
    }
```

### Key Schema Design Decisions

| Decision | Rationale |
|---|---|
| `restaurant_id` on all tables | Enables multi-tenant SaaS — row-level data isolation per restaurant |
| `contribution_margin` as computed column | Avoids recalculation on every query; updated by the Revenue Engine batch job |
| `matrix_quadrant` enum | Fast filtering of Stars, Puzzles, Plowhorses, Dogs without re-computation |
| `min_selections` on `modifier_groups` | Enforces business rules (e.g., "must choose a pizza crust") at the data layer |
| `was_upsold` flag on `orders` | Enables tracking of upsell conversion rate and revenue attribution |
| `raw_kot` JSONB | Preserves the exact Kitchen Order Ticket as sent to the KDS for audit purposes |
| Separate `menu_item_embeddings` table | Decouples vector storage from the core `menu_items` table for cleaner indexing |

---

## 🔄 Core Data Flows

### Flow 1: The Live Voice Call (Real-Time Path)

This is the hot path — optimized for **sub-second latency** during a live phone conversation.

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant UI as 🖥️ Voice Simulator<br/>(Next.js)
    participant WS as ⚡ WebSocket Gateway<br/>(Node.js)
    participant LG as 🤖 LangGraph Agent
    participant RT as 🎤 Realtime API<br/>(Gemini Live)
    participant PG as 🐘 PostgreSQL
    participant VEC as 🔍 pgvector
    participant RD as ⚡ Redis
    participant KDS as 🍳 Kitchen Display

    Customer->>UI: Speaks into microphone
    UI->>WS: Stream audio chunks (WebSocket)
    WS->>RT: Pipe audio to Multimodal API
    RT-->>LG: Transcribed intent + audio response

    Note over LG: State: GREETING → ORDERING

    alt User asks for a "vibe"
        LG->>VEC: Semantic search (e.g., "spicy & comforting")
        VEC-->>LG: Top matching menu items
    else User orders specific item
        LG->>PG: Fetch price, modifiers, availability
        PG-->>LG: Item details + modifier_groups
    end

    LG->>LG: Tool Call: modify_cart(item, qty, mods)

    Note over LG: State: ORDERING → UPSELLING

    LG->>RD: get_upsell(cart_contents)
    RD-->>LG: High-margin suggestion (e.g., "Add Choco Lava Cake?")

    RT-->>WS: AI speaks upsell pitch (audio)
    WS-->>UI: Stream audio response
    UI-->>Customer: Hears the upsell suggestion

    Note over LG: State: UPSELLING → CHECKOUT

    Customer->>UI: "Yes, add it" / "No thanks"
    LG->>PG: Save order (JSON KOT + was_upsold flag)
    LG-->>KDS: Push finalized order via SSE
```

### Flow 2: The Analytical Update (Async Path)

This is the cold path — runs in the background without affecting live call performance.

```mermaid
sequenceDiagram
    autonumber
    participant BULL as 📋 BullMQ<br/>(Node.js)
    participant PY as 🧠 FastAPI<br/>(Python)
    participant PD as 🐼 Pandas
    participant LLM as 🤖 Gemini 1.5 Flash
    participant PG as 🐘 PostgreSQL
    participant RD as ⚡ Redis
    participant NODE as ⚡ Node.js Server
    participant UI as 🖥️ Dashboard<br/>(Next.js)

    BULL->>PY: POST /analyze (restaurant_id)
    PY->>PY: Accept & return 202 immediately

    Note over PY: BackgroundTask starts

    PY->>PG: Fetch all menu items + recent sales data
    PG-->>PD: Raw data
    PD->>PD: Calculate Contribution Margins
    PD->>PD: Compute Sales Velocity
    PD->>PD: Classify Matrix Quadrants<br/>(Stars, Puzzles, Plowhorses, Dogs)

    PD-->>LLM: Send analytical summary
    LLM-->>PY: Optimal combo/upsell rules + reasoning

    PY->>PG: Save historical matrix snapshot
    PY->>RD: Cache new upsell rules (SET with TTL)

    PY->>NODE: POST /webhook/analysis-complete
    NODE-->>UI: Push update via SSE
    UI->>UI: Dashboard re-renders instantly
```

---

## 📁 Project Structure

```
ai-restaurant-copilot/
│
├── 📂 client/                          # Next.js Frontend
│   ├── app/
│   │   ├── dashboard/                  # Owner Dashboard pages
│   │   ├── voice/                      # Voice Simulator page
│   │   ├── kds/                        # Kitchen Display System
│   │   └── layout.tsx
│   ├── components/
│   │   ├── MenuMatrix.tsx              # BCG Matrix visualization
│   │   ├── VoiceSimulator.tsx          # Audio recording + WS streaming
│   │   ├── UpsellTracker.tsx           # Revenue attribution chart
│   │   └── KitchenOrderCard.tsx        # KDS order card component
│   ├── lib/
│   │   ├── websocket.ts               # WebSocket client helper
│   │   └── sse.ts                      # SSE client for live updates
│   ├── tailwind.config.ts
│   └── package.json
│
├── 📂 server/                          # Node.js Voice Orchestrator
│   ├── src/
│   │   ├── index.ts                    # Express + WS server entry
│   │   ├── agents/
│   │   │   ├── voiceAgent.ts           # LangGraph state machine
│   │   │   └── tools/
│   │   │       ├── modifyCart.ts        # Cart manipulation tool
│   │   │       ├── getUpsell.ts         # Redis upsell lookup tool
│   │   │       └── searchMenu.ts        # pgvector semantic search
│   │   ├── routes/
│   │   │   ├── webhook.ts              # Receives Python callbacks
│   │   │   ├── orders.ts               # Order CRUD endpoints
│   │   │   └── sse.ts                  # SSE event stream endpoints
│   │   ├── queues/
│   │   │   └── analysisQueue.ts        # BullMQ job definitions
│   │   └── lib/
│   │       ├── prisma.ts               # Prisma client singleton
│   │       └── redis.ts                # Redis client singleton
│   ├── prisma/
│   │   ├── schema.prisma               # Database schema
│   │   └── seed.ts                     # Sample restaurant data
│   └── package.json
│
├── 📂 engine/                          # Python Revenue Intelligence
│   ├── app/
│   │   ├── main.py                     # FastAPI app entry
│   │   ├── routers/
│   │   │   └── analyze.py              # /analyze endpoint
│   │   ├── services/
│   │   │   ├── matrix_calculator.py    # Pandas contribution margin logic
│   │   │   ├── ai_strategist.py        # Gemini LLM combo generation
│   │   │   └── webhook_client.py       # Async webhook dispatcher
│   │   ├── models/
│   │   │   └── schemas.py              # Pydantic request/response models
│   │   └── config.py                   # Environment configuration
│   ├── requirements.txt
│   └── Dockerfile
│
├── 📂 infra/                           # Infrastructure & DevOps
│   ├── docker-compose.yml              # Full stack orchestration
│   ├── postgres/
│   │   └── init.sql                    # pgvector extension + schema
│   └── redis/
│       └── redis.conf                  # Redis configuration
│
├── 📂 docs/                            # Additional Documentation
│   ├── API.md                          # Full API reference
│   ├── ARCHITECTURE.md                 # Extended architecture notes
│   └── DEPLOYMENT.md                   # Production deployment guide
│
├── 📂 instructions/                    # Project blueprint & instructions
│   └── instruction_1.md
│
├── .env.example                        # Environment variable template
├── .gitignore
└── README.md                           # ← You are here
```

---

## 🚀 Getting Started

### Prerequisites

| Requirement | Minimum Version |
|---|---|
| **Node.js** | 20 LTS |
| **Python** | 3.11+ |
| **Docker & Docker Compose** | Latest |
| **pnpm** (recommended) | 8+ |

### 1. Clone & Install

```bash
# Clone the repository
git clone https://github.com/<your-org>/ai-restaurant-copilot.git
cd ai-restaurant-copilot

# Install frontend dependencies
cd client && pnpm install && cd ..

# Install backend (Node.js) dependencies
cd server && pnpm install && cd ..

# Install Python engine dependencies
cd engine && pip install -r requirements.txt && cd ..
```

### 2. Environment Setup

```bash
# Copy the example env file
cp .env.example .env
```

Edit `.env` with your credentials:

```env
# ─── Database ───────────────────────────────────
DATABASE_URL=postgresql://postgres:password@localhost:5432/restaurant_ai
REDIS_URL=redis://localhost:6379

# ─── AI / LLM ──────────────────────────────────
GEMINI_API_KEY=your_gemini_api_key_here
OPENAI_API_KEY=your_openai_api_key_here       # Optional — if using OpenAI Realtime

# ─── Services ──────────────────────────────────
NODE_SERVER_PORT=3001
PYTHON_ENGINE_URL=http://localhost:8000
WEBHOOK_CALLBACK_URL=http://localhost:3001/webhook/analysis-complete

# ─── Next.js ───────────────────────────────────
NEXT_PUBLIC_WS_URL=ws://localhost:3001
NEXT_PUBLIC_API_URL=http://localhost:3001
```

### 3. Start Infrastructure

```bash
# Spin up PostgreSQL (with pgvector) + Redis
docker compose -f infra/docker-compose.yml up -d

# Run database migrations & seed sample data
cd server
npx prisma migrate dev --name init
npx prisma db seed
cd ..
```

### 4. Launch All Services

Open **three terminal windows**:

```bash
# Terminal 1 — Revenue Engine (Python)
cd engine
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Voice Orchestrator (Node.js)
cd server
pnpm dev

# Terminal 3 — Frontend (Next.js)
cd client
pnpm dev
```

### 5. Access the Application

| Interface | URL |
|---|---|
| **Owner Dashboard** | [http://localhost:3000/dashboard](http://localhost:3000/dashboard) |
| **Voice Simulator** | [http://localhost:3000/voice](http://localhost:3000/voice) |
| **Kitchen Display** | [http://localhost:3000/kds](http://localhost:3000/kds) |
| **Python Engine Docs** | [http://localhost:8000/docs](http://localhost:8000/docs) |

---

## 📡 API Reference

### Voice Orchestrator (Node.js — port 3001)

| Method | Endpoint | Description |
|---|---|---|
| `WS` | `/ws/voice` | WebSocket — bidirectional audio streaming for voice calls |
| `GET` | `/api/orders` | List all orders (filterable by `restaurant_id`, `status`) |
| `GET` | `/api/orders/:id` | Get order details |
| `POST` | `/api/orders` | Create a manual order |
| `GET` | `/api/menu/:restaurantId` | Get full menu with modifiers |
| `GET` | `/api/matrix/:restaurantId` | Get latest Menu Engineering Matrix |
| `POST` | `/webhook/analysis-complete` | Receives callback from the Python engine |
| `GET` | `/sse/dashboard` | SSE stream — live dashboard updates |
| `GET` | `/sse/kds` | SSE stream — new order notifications for kitchen |

### Revenue Engine (Python — port 8000)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/analyze` | Trigger menu analysis for a restaurant (returns `202 Accepted`) |
| `GET` | `/health` | Health check endpoint |
| `GET` | `/docs` | Auto-generated OpenAPI / Swagger UI |

---

## 📊 The Menu Engineering Matrix

The Revenue Engine classifies every menu item into four quadrants based on two axes: **Profitability** (Contribution Margin) and **Popularity** (Sales Volume).

```
                        HIGH MARGIN
                            │
               ⭐ STARS     │     🧩 PUZZLES
            High Profit     │     High Profit
            High Sales      │     Low Sales
                            │
 ──── HIGH VOLUME ──────────┼──────────── LOW VOLUME ────
                            │
               🐴 PLOWHORSES│     🐕 DOGS
            Low Profit      │     Low Profit
            High Sales      │     Low Sales
                            │
                        LOW MARGIN
```

| Quadrant | Strategy | AI Action |
|---|---|---|
| ⭐ **Stars** | Protect & promote — these are your heroes | Rarely discounted; used as anchor items in combos |
| 🧩 **Puzzles** | High margin but unpopular — needs visibility | AI actively upsells these during voice calls |
| 🐴 **Plowhorses** | Popular but low margin — optimize pricing | Paired with Puzzle items in combos to boost overall margin |
| 🐕 **Dogs** | Low on both axes — consider removing | Deprioritized; never suggested by the AI copilot |

---

## 🧪 Testing

```bash
# Run Node.js unit & integration tests
cd server && pnpm test

# Run Python engine tests
cd engine && pytest -v

# Run frontend tests
cd client && pnpm test

# End-to-end test (requires all services running)
cd client && pnpm test:e2e
```

---

## 🛡️ Security Considerations

- **Multi-Tenancy Isolation:** All database queries are scoped by `restaurant_id` — enforced at the Prisma middleware layer.
- **API Authentication:** JWT-based auth for dashboard endpoints; API key validation for inter-service communication.
- **Audio Data:** Voice streams are processed in real-time and **not persisted** by default (configurable per restaurant).
- **Environment Secrets:** All API keys and connection strings are stored in environment variables, never committed to source control.

---

## 📈 Future Roadmap

- [ ] **Telephony Integration** — Connect with Twilio / Exotel for real phone calls
- [ ] **Multi-language Support** — Expand beyond Hinglish/English (Tamil, Bengali, etc.)
- [ ] **POS Integration** — Sync with existing Point of Sale systems
- [ ] **A/B Testing Framework** — Compare different upsell strategies per restaurant
- [ ] **Mobile App** — React Native companion app for restaurant owners
- [ ] **Advanced Analytics** — Time-series forecasting for demand prediction

---

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<p align="center">
  Built with ❤️ for the Hackathon
  <br/>
  <strong>AI Restaurant Copilot & Revenue Engine</strong> — Turning every interaction into profit.
</p>
