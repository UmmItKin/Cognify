-- Remove promoted_by tracking
ALTER TABLE users DROP COLUMN IF EXISTS promoted_by;
ALTER TABLE users DROP COLUMN IF EXISTS promoted_at;
DROP INDEX IF EXISTS idx_users_promoted_by;
