-- Cheatsheet sets table
CREATE TABLE IF NOT EXISTS cheatsheets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(100),
    source_type VARCHAR(50), -- 'pdf', 'text'
    source_name VARCHAR(255),
    content JSONB NOT NULL, -- Stores sections, subsections, quickReference
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for faster queries (idempotent)
CREATE INDEX IF NOT EXISTS idx_cheatsheets_user_id ON cheatsheets(user_id);
CREATE INDEX IF NOT EXISTS idx_cheatsheets_created_at ON cheatsheets(created_at DESC);
