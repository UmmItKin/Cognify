-- 005_system_settings.down.sql
-- Rollback system settings

DROP TRIGGER IF EXISTS update_system_settings_updated_at ON system_settings;
DROP INDEX IF EXISTS idx_system_settings_key;
DROP TABLE IF EXISTS system_settings;
