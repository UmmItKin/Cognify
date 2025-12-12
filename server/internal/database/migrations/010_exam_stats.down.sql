-- Rollback exam stats tables
DROP INDEX IF EXISTS idx_exam_question_stats_exam_stats_id;
DROP INDEX IF EXISTS idx_exam_stats_paper_id;
DROP INDEX IF EXISTS idx_exam_stats_user_id;
DROP TABLE IF EXISTS exam_question_stats;
DROP TABLE IF EXISTS exam_stats;
