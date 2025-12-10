-- 004_invite_codes.down.sql
-- Rollback invite code system

DROP INDEX IF EXISTS idx_invite_codes_active;
DROP INDEX IF EXISTS idx_invite_codes_hash;
DROP TABLE IF EXISTS invite_code_usage;
DROP TABLE IF EXISTS invite_codes;
