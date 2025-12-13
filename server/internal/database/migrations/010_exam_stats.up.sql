-- Exam session stats (overall performance for a paper attempt)
CREATE TABLE IF NOT EXISTS exam_stats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    paper_id UUID REFERENCES exam_paper_sets(id) ON DELETE CASCADE,
    total_questions INTEGER NOT NULL,
    answered INTEGER NOT NULL DEFAULT 0,
    correct INTEGER NOT NULL DEFAULT 0,
    wrong INTEGER NOT NULL DEFAULT 0,
    total_marks INTEGER NOT NULL,
    earned_marks INTEGER NOT NULL DEFAULT 0,
    percentage DECIMAL(5,2) DEFAULT 0,
    completed_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Individual question performance (for each question answered)
CREATE TABLE IF NOT EXISTS exam_question_stats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exam_stats_id UUID REFERENCES exam_stats(id) ON DELETE CASCADE,
    question_id UUID REFERENCES exam_questions(id) ON DELETE CASCADE,
    question_number INTEGER NOT NULL,
    section_title VARCHAR(255) NOT NULL,
    is_answered BOOLEAN DEFAULT FALSE,
    is_correct BOOLEAN,
    ai_score INTEGER,  -- 0-100 for essay/short-answer, NULL for MCQ/TF
    marks INTEGER NOT NULL,
    earned_marks INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for faster queries (idempotent)
CREATE INDEX IF NOT EXISTS idx_exam_stats_user_id ON exam_stats(user_id);
CREATE INDEX IF NOT EXISTS idx_exam_stats_paper_id ON exam_stats(paper_id);
CREATE INDEX IF NOT EXISTS idx_exam_question_stats_exam_stats_id ON exam_question_stats(exam_stats_id);
