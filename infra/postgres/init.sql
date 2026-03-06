-- ─── Enable required PostgreSQL extensions ────────────────
-- pgvector: Enables vector similarity search for menu item embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- uuid-ossp: Enables UUID generation functions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
