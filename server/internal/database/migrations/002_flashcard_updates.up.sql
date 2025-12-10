-- 002_flashcard_updates.up.sql
-- Add missing columns to flashcard tables

-- Add description and updated_at to flashcard_sets
ALTER TABLE flashcard_sets 
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Add position column if it doesn't exist (for backwards compatibility)
ALTER TABLE flashcards 
ADD COLUMN IF NOT EXISTS position INT DEFAULT 0;

-- Update index to use position (if old index exists)
DROP INDEX IF EXISTS idx_flashcards_order;
CREATE INDEX IF NOT EXISTS idx_flashcards_position ON flashcards(set_id, position);
