-- Add is_super_admin column to users table
ALTER TABLE users ADD COLUMN is_super_admin BOOLEAN DEFAULT FALSE;

-- Create index for super admin lookups
CREATE INDEX idx_users_super_admin ON users(is_super_admin) WHERE is_super_admin = true;
