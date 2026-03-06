# INSTRUCTIONS FOR AI AGENT
You are an expert technical writer and software architect. Below is the complete system design and conceptual formulation for an "AI Restaurant Copilot & Revenue Engine" (B2B SaaS Hackathon Project). 
Your task is to recursively analyze this blueprint and generate a comprehensive, production-ready `README.md` and project documentation file. It must include an executive summary, detailed system architecture, tech stack breakdown, database schema overview, and step-by-step data flows. Format it beautifully with appropriate markdown elements.

---

# PROJECT BLUEPRINT: AI Restaurant Copilot & Revenue Engine

## 1. Executive Summary
This project is a B2B SaaS platform designed to replace a restaurant's operational guesswork with data-driven intelligence and automate voice-based order taking. It consists of two primary modules:
1. **The Revenue Intelligence Engine (The Brain):** A background service that calculates item-level profitability, categorizes menu items (Stars, Puzzles, Plowhorses, Dogs), and generates smart, high-margin combo upsell rules.
2. **The AI Voice Copilot (The Face):** A real-time, multilingual (Hinglish/English) voice assistant that takes customer orders over the phone, handles natural interruptions, and dynamically upsells items based on the Revenue Engine's pre-calculated rules.

## 2. High-Level System Architecture
The system utilizes a distributed Microservices Architecture to separate real-time I/O from heavy data processing.



### A. Client & Presentation Layer (Next.js & Tailwind CSS)
* **Owner Dashboard:** Visualizes the Menu Engineering Matrix and tracks automated upsell revenue.
* **Voice Simulator:** A web-based "phone" interface using the `MediaRecorder` API and WebSockets to stream audio to the backend.
* **Kitchen Display System (KDS):** Displays finalized JSON orders to the kitchen staff.

### B. Real-Time Voice Orchestrator (Node.js & Express)
* **Agentic Routing:** Uses **LangGraph** to maintain a stateful conversational memory (Greeting -> Ordering -> Upselling -> Checkout).
* **AI Engine:** Uses a **Multimodal Realtime API** (Gemini Live / OpenAI Realtime) via WebSockets for ultra-low latency (~300ms) audio-in/audio-out and native "barge-in" interruption handling.
* **Tool Calling:** LangGraph triggers local backend tools (`modify_cart`, `get_upsell`) to interact with the database and cache instantly.

### C. Revenue Intelligence Engine (Python & FastAPI)
* **Data Processing:** Uses **Pandas** to calculate Contribution Margin (`Selling Price - COGS`) and sales velocity.
* **AI Strategist:** Sends analytical data to **Gemini 1.5 Flash** to generate optimal food pairing rules.
* **Async Webhook Pattern:** The Node.js server triggers this engine. Python processes the data in the background (`BackgroundTasks`) and fires a webhook back to Node.js upon completion to prevent HTTP timeouts.

### D. Data & Storage Layer
* **Primary Database (PostgreSQL + Prisma ORM):** The highly normalized source of truth. Includes `restaurant_id` for SaaS multi-tenancy, `menu_items`, `orders`, and `modifier_groups` (with `min_selections` enforcement).
* **High-Speed Cache (Redis):** Stores the generated upsell rules (e.g., `pizza -> choco_lava_cake`). LangGraph queries this during live calls for sub-millisecond retrievals.
* **Semantic Search (pgvector):** Stores embeddings of menu descriptions. Allows the Voice Copilot to search by "vibe" (e.g., "I want something spicy and comforting").

## 3. Core Execution Flows

### Flow 1: The Live Voice Call (Real-Time)
1. User speaks into the Next.js simulator. Audio streams to Node.js via WebSockets.
2. Node.js pipes audio to the Realtime Multimodal API.
3. LangGraph extracts intent. If the user asks for a vibe, it queries `pgvector`. If the user orders a specific item, it checks `PostgreSQL` for price and modifiers.
4. Before checking out, LangGraph queries `Redis` to find the exact high-margin upsell for the cart contents and speaks the pitch to the user.
5. Upon confirmation, LangGraph outputs a structured JSON order (KOT) and saves it to the database with a `was_upsold` flag for analytics tracking.

### Flow 2: The Analytical Update (Asynchronous)
1. BullMQ (in Node.js) triggers the update process by hitting the Python FastAPI endpoint.
2. Python calculates the updated Menu Matrix and generates new combo rules via LLM.
3. Python saves the historical matrix to Postgres and the instant-lookup rules to Redis.
4. Python sends a webhook back to Node.js confirming success.
5. Node.js utilizes SSE (Server-Sent Events) to push live updates of the background jobs directly to the Next.js frontend. By adapting the same robust real-time SSE pattern used for the Health Hub project, the dashboard charts and KDS re-render instantly without requiring the restaurant owner to manually refresh the page.