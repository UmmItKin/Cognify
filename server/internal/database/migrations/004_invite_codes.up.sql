-- 004_invite_codes.up.sql
-- Invite code system for registration

-- Invite codes table (stores hashed codes)
CREATE TABLE IF NOT EXISTS invite_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code_hash VARCHAR(255) NOT NULL UNIQUE,
    code_hint VARCHAR(10),         -- First 3 chars + *** for identification
    description VARCHAR(255),
    max_uses INT DEFAULT 0,        -- 0 = unlimited
    current_uses INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add code_hint column if table already exists (for existing databases)
ALTER TABLE invite_codes ADD COLUMN IF NOT EXISTS code_hint VARCHAR(10);

-- Track which user used which invite code
CREATE TABLE IF NOT EXISTS invite_code_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invite_code_id UUID NOT NULL REFERENCES invite_codes(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)  -- Each user can only use one invite code
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_invite_codes_hash ON invite_codes(code_hash);
CREATE INDEX IF NOT EXISTS idx_invite_codes_active ON invite_codes(is_active);
