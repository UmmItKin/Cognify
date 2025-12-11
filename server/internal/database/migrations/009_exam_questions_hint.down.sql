-- Remove hint column from exam_questions
ALTER TABLE exam_questions DROP COLUMN IF EXISTS hint;
