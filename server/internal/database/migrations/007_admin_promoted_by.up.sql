-- Add promoted_by column to track who gave admin privileges
ALTER TABLE users ADD COLUMN IF NOT EXISTS promoted_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- Add promoted_at timestamp
ALTER TABLE users ADD COLUMN IF NOT EXISTS promoted_at TIMESTAMPTZ;

-- Create index for tracking promotions
CREATE INDEX IF NOT EXISTS idx_users_promoted_by ON users(promoted_by) WHERE promoted_by IS NOT NULL;
