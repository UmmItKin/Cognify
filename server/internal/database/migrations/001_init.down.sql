-- 001_init.down.sql
-- Rollback initial schema

DROP TRIGGER IF EXISTS update_user_settings_updated_at ON user_settings;
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP FUNCTION IF EXISTS update_updated_at_column();

DROP TABLE IF EXISTS document_history;
DROP TABLE IF EXISTS flashcards;
DROP TABLE IF EXISTS flashcard_sets;
DROP TABLE IF EXISTS user_settings;
DROP TABLE IF EXISTS users;
