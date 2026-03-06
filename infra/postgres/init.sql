-- ═══════════════════════════════════════════════════════════════
-- AI Restaurant Copilot — PostgreSQL Initialization Script
-- ═══════════════════════════════════════════════════════════════
-- This script runs automatically when the PostgreSQL container
-- starts for the first time. It creates:
--   1. The pgvector extension (for semantic menu search)
--   2. The uuid-ossp extension (for UUID generation)
--   3. All required tables matching the schema in README.md
-- ═══════════════════════════════════════════════════════════════

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ── Restaurants ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS restaurants (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(255) NOT NULL,
    slug        VARCHAR(255) UNIQUE NOT NULL,
    settings    JSONB DEFAULT '{}',
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Menu Items ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS menu_items (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id         UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name                  VARCHAR(255) NOT NULL,
    description           TEXT,
    selling_price         DECIMAL(10, 2) NOT NULL DEFAULT 0,
    cogs                  DECIMAL(10, 2) NOT NULL DEFAULT 0,
    contribution_margin   DECIMAL(10, 2) DEFAULT 0,
    sales_count           INTEGER DEFAULT 0,
    category              VARCHAR(100),
    matrix_quadrant       VARCHAR(20) CHECK (matrix_quadrant IN ('Star', 'Puzzle', 'Plowhorse', 'Dog')),
    is_active             BOOLEAN DEFAULT true,
    updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_menu_items_restaurant ON menu_items(restaurant_id);
CREATE INDEX idx_menu_items_quadrant ON menu_items(matrix_quadrant);
CREATE INDEX idx_menu_items_category ON menu_items(category);

-- ── Modifier Groups ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS modifier_groups (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    menu_item_id    UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    min_selections  INTEGER DEFAULT 0,
    max_selections  INTEGER DEFAULT 1
);

-- ── Modifiers ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS modifiers (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id    UUID NOT NULL REFERENCES modifier_groups(id) ON DELETE CASCADE,
    name        VARCHAR(255) NOT NULL,
    extra_price DECIMAL(10, 2) DEFAULT 0
);

-- ── Orders ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id   UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    order_number    VARCHAR(50),
    status          VARCHAR(20) DEFAULT 'pending' 
                    CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'completed')),
    total_amount    DECIMAL(10, 2) DEFAULT 0,
    was_upsold      BOOLEAN DEFAULT false,
    raw_kot         JSONB,
    channel         VARCHAR(20) DEFAULT 'voice' CHECK (channel IN ('voice', 'web', 'walk-in')),
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_orders_restaurant ON orders(restaurant_id);
CREATE INDEX idx_orders_status ON orders(status);

-- ── Order Items ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_items (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id            UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id        UUID NOT NULL REFERENCES menu_items(id),
    quantity            INTEGER DEFAULT 1,
    unit_price          DECIMAL(10, 2) NOT NULL,
    selected_modifiers  JSONB DEFAULT '[]',
    is_upsell_item      BOOLEAN DEFAULT false
);

CREATE INDEX idx_order_items_order ON order_items(order_id);

-- ── Upsell Rules ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS upsell_rules (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trigger_item_id         UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    suggest_item_id         UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    expected_margin_boost   DECIMAL(10, 2) DEFAULT 0,
    reasoning               TEXT,
    is_active               BOOLEAN DEFAULT true,
    generated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_upsell_rules_trigger ON upsell_rules(trigger_item_id);
CREATE INDEX idx_upsell_rules_active ON upsell_rules(is_active);

-- ── Menu Matrices (Historical Snapshots) ────────────────────
CREATE TABLE IF NOT EXISTS menu_matrices (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id   UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    matrix_snapshot JSONB NOT NULL,
    computed_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_menu_matrices_restaurant ON menu_matrices(restaurant_id);

-- ── Menu Item Embeddings (pgvector) ─────────────────────────
CREATE TABLE IF NOT EXISTS menu_item_embeddings (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    menu_item_id    UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    embedding       vector(768),
    source_text     TEXT
);

CREATE INDEX idx_embeddings_menu_item ON menu_item_embeddings(menu_item_id);

-- ═══════════════════════════════════════════════════════════════
-- 🌱 SEED DATA — Sample restaurant with menu items
-- ═══════════════════════════════════════════════════════════════

-- Insert a sample restaurant
INSERT INTO restaurants (id, name, slug, settings) VALUES
    ('550e8400-e29b-41d4-a716-446655440000', 'The Spice Junction', 'spice-junction', 
     '{"currency": "INR", "language": "en-hi"}')
ON CONFLICT (id) DO NOTHING;

-- Insert sample menu items with realistic Indian restaurant data
INSERT INTO menu_items (id, restaurant_id, name, description, selling_price, cogs, sales_count, category, is_active) VALUES
    -- ⭐ Stars (High Margin, High Sales)
    ('a1000000-0000-0000-0000-000000000001', '550e8400-e29b-41d4-a716-446655440000', 
     'Butter Chicken', 'Creamy tomato-based curry with tender chicken pieces', 350, 120, 450, 'Main Course', true),
    ('a1000000-0000-0000-0000-000000000002', '550e8400-e29b-41d4-a716-446655440000', 
     'Paneer Tikka', 'Char-grilled cottage cheese with spices', 280, 90, 380, 'Starters', true),
    ('a1000000-0000-0000-0000-000000000003', '550e8400-e29b-41d4-a716-446655440000', 
     'Biryani (Chicken)', 'Fragrant basmati rice layered with spiced chicken', 320, 110, 520, 'Main Course', true),
    
    -- 🧩 Puzzles (High Margin, Low Sales)  
    ('a2000000-0000-0000-0000-000000000001', '550e8400-e29b-41d4-a716-446655440000', 
     'Choco Lava Cake', 'Warm chocolate cake with a molten center', 220, 60, 85, 'Desserts', true),
    ('a2000000-0000-0000-0000-000000000002', '550e8400-e29b-41d4-a716-446655440000', 
     'Truffle Mushroom Risotto', 'Creamy Italian risotto with truffle oil and wild mushrooms', 450, 140, 45, 'Specials', true),
    ('a2000000-0000-0000-0000-000000000003', '550e8400-e29b-41d4-a716-446655440000', 
     'Rasmalai', 'Soft cottage cheese dumplings in saffron milk', 180, 40, 95, 'Desserts', true),
    
    -- 🐴 Plowhorses (Low Margin, High Sales)
    ('a3000000-0000-0000-0000-000000000001', '550e8400-e29b-41d4-a716-446655440000', 
     'Dal Makhani', 'Slow-cooked black lentils in creamy gravy', 220, 140, 400, 'Main Course', true),
    ('a3000000-0000-0000-0000-000000000002', '550e8400-e29b-41d4-a716-446655440000', 
     'Tandoori Roti', 'Traditional clay oven baked bread', 40, 25, 600, 'Breads', true),
    ('a3000000-0000-0000-0000-000000000003', '550e8400-e29b-41d4-a716-446655440000', 
     'Jeera Rice', 'Cumin-tempered steamed basmati rice', 150, 95, 480, 'Rice', true),
    
    -- 🐕 Dogs (Low Margin, Low Sales)
    ('a4000000-0000-0000-0000-000000000001', '550e8400-e29b-41d4-a716-446655440000', 
     'Fruit Salad', 'Fresh seasonal fruits', 120, 80, 30, 'Desserts', true),
    ('a4000000-0000-0000-0000-000000000002', '550e8400-e29b-41d4-a716-446655440000', 
     'Plain Papad', 'Crunchy lentil wafer', 30, 20, 50, 'Extras', true),
    ('a4000000-0000-0000-0000-000000000003', '550e8400-e29b-41d4-a716-446655440000', 
     'Green Salad', 'Fresh garden salad with lemon dressing', 100, 65, 40, 'Extras', true)
ON CONFLICT (id) DO NOTHING;

-- Insert sample modifier groups
INSERT INTO modifier_groups (id, menu_item_id, name, min_selections, max_selections) VALUES
    ('b1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Spice Level', 1, 1),
    ('b1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000003', 'Rice Type', 0, 1)
ON CONFLICT (id) DO NOTHING;

-- Insert sample modifiers
INSERT INTO modifiers (id, group_id, name, extra_price) VALUES
    ('c1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'Mild', 0),
    ('c1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', 'Medium', 0),
    ('c1000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001', 'Extra Spicy', 20),
    ('c1000000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-000000000002', 'Basmati Premium', 40)
ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════
-- ✅ Initialization complete!
-- ═══════════════════════════════════════════════════════════════
