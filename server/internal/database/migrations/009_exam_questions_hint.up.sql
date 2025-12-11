-- Add hint column to exam_questions
ALTER TABLE exam_questions ADD COLUMN IF NOT EXISTS hint TEXT;
