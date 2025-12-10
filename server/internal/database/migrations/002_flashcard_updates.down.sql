-- 002_flashcard_updates.down.sql
-- Revert flashcard table changes

DROP INDEX IF EXISTS idx_flashcards_position;

ALTER TABLE flashcard_sets 
DROP COLUMN IF EXISTS description,
DROP COLUMN IF EXISTS updated_at;

-- Rename position back to order_index
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'flashcards' AND column_name = 'position') THEN
        ALTER TABLE flashcards RENAME COLUMN position TO order_index;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_flashcards_order ON flashcards(set_id, order_index);
