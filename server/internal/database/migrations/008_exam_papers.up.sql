-- Exam Papers Table
CREATE TABLE IF NOT EXISTS exam_paper_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(255),
    duration VARCHAR(50),
    total_marks INTEGER NOT NULL DEFAULT 100,
    difficulty VARCHAR(50),
    source_type VARCHAR(50),  -- pdf, text
    source_name VARCHAR(255),
    total_questions INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Exam Sections Table
CREATE TABLE IF NOT EXISTS exam_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    paper_id UUID NOT NULL REFERENCES exam_paper_sets(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    marks_per_question INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Exam Questions Table
CREATE TABLE IF NOT EXISTS exam_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES exam_sections(id) ON DELETE CASCADE,
    question_type VARCHAR(50) NOT NULL,  -- multiple-choice, true-false, fill-blank, short-answer, essay
    question TEXT NOT NULL,
    options JSONB,  -- For MCQ: ["A. Option 1", "B. Option 2", ...]
    answer TEXT NOT NULL,
    explanation TEXT,
    key_points JSONB,  -- For short answer: ["point 1", "point 2", ...]
    rubric JSONB,  -- For essay: {"excellent": "...", "good": "...", ...}
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_exam_paper_sets_user_id ON exam_paper_sets(user_id);
CREATE INDEX IF NOT EXISTS idx_exam_sections_paper_id ON exam_sections(paper_id);
CREATE INDEX IF NOT EXISTS idx_exam_questions_section_id ON exam_questions(section_id);
