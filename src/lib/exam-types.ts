import type { ExamPaperSet } from "@/lib/api/exam-paper"

/**
 * The generator works with the camelCase shape the model returns, which is not
 * the snake_case shape the API stores. Both existed in the React code; these
 * types name the model-facing one and `toPaperSet` bridges to the API one so
 * the print builder and save payload have a single implementation.
 */

export interface GeneratedQuestion {
  id: number
  type: "multiple-choice" | "true-false" | "fill-blank" | "short-answer" | "essay"
  question: string
  options?: string[]
  /** true-false returns a boolean here; every other type returns a string. */
  answer: string | boolean
  acceptableAnswers?: string[]
  explanation?: string
  hint?: string
  keyPoints?: string[]
  rubric?: {
    excellent?: string
    good?: string
    satisfactory?: string
    poor?: string
  }
}

export interface GeneratedSection {
  id: number
  title: string
  description?: string
  marksPerQuestion: number
  questions: GeneratedQuestion[]
}

export interface GeneratedPaper {
  title: string
  subject?: string
  duration: string
  totalMarks: number
  instructions: string[]
  sections: GeneratedSection[]
  error?: string
}

export function countQuestions(paper: GeneratedPaper): number {
  return paper.sections.reduce((acc, s) => acc + s.questions.length, 0)
}

/**
 * Adapts a freshly generated paper to the stored shape, so `exam-print.ts` can
 * render it. The React generator carried its own ~390-line duplicate of that
 * print code purely because of this shape mismatch.
 */
export function toPaperSet(paper: GeneratedPaper): ExamPaperSet {
  return {
    id: "",
    user_id: "",
    title: paper.title,
    subject: paper.subject ?? "",
    duration: paper.duration,
    total_marks: paper.totalMarks,
    total_questions: countQuestions(paper),
    difficulty: "",
    source_type: "",
    source_name: "",
    created_at: new Date().toISOString(),
    sections: paper.sections.map((section, sIdx) => ({
      id: String(section.id ?? sIdx),
      paper_id: "",
      title: section.title,
      description: section.description ?? "",
      marks_per_question: section.marksPerQuestion,
      position: sIdx,
      questions: section.questions.map((q, qIdx) => ({
        id: String(q.id ?? qIdx),
        section_id: String(section.id ?? sIdx),
        type: q.type,
        question: q.question,
        options: q.options,
        answer: String(q.answer),
        explanation: q.explanation,
        hint: q.hint,
        key_points: q.keyPoints,
        rubric: q.rubric,
        position: qIdx,
      })),
    })),
  } as ExamPaperSet
}

/** Payload for POST /api/v1/exam-papers. */
export function toCreatePayload(
  paper: GeneratedPaper,
  meta: { difficulty: string; sourceType: string; sourceName?: string }
) {
  return {
    title: paper.title,
    subject: paper.subject,
    duration: paper.duration,
    total_marks: paper.totalMarks,
    difficulty: meta.difficulty,
    source_type: meta.sourceType,
    source_name: meta.sourceName,
    sections: paper.sections.map((section) => ({
      title: section.title,
      description: section.description,
      marks_per_question: section.marksPerQuestion,
      questions: section.questions.map((q) => ({
        type: q.type,
        question: q.question,
        options: q.type === "multiple-choice" ? q.options : undefined,
        answer: String(q.answer),
        explanation: q.explanation,
        hint: q.hint,
        key_points: q.type === "short-answer" ? q.keyPoints : undefined,
        rubric: q.type === "essay" ? q.rubric : undefined,
      })),
    })),
  }
}
