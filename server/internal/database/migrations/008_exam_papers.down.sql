-- Drop indexes
DROP INDEX IF EXISTS idx_exam_questions_section_id;
DROP INDEX IF EXISTS idx_exam_sections_paper_id;
DROP INDEX IF EXISTS idx_exam_paper_sets_user_id;

-- Drop tables in reverse order
DROP TABLE IF EXISTS exam_questions;
DROP TABLE IF EXISTS exam_sections;
DROP TABLE IF EXISTS exam_paper_sets;
