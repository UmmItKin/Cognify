/**
 * Exam Paper API Client
 * Connects to Go backend for exam paper storage
 */

import { getAuthToken } from "./auth"

const API_BASE_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

export interface ExamQuestion {
  id: string
  section_id: string
  type: string
  question: string
  options?: string[]
  answer: string
  explanation?: string
  hint?: string
  key_points?: string[]
  rubric?: {
    excellent?: string
    good?: string
    satisfactory?: string
    poor?: string
  }
  position: number
  created_at: string
}

export interface ExamSection {
  id: string
  paper_id: string
  title: string
  description?: string
  marks_per_question: number
  position: number
  created_at: string
  questions?: ExamQuestion[]
}

export interface ExamPaperSet {
  id: string
  user_id: string
  title: string
  subject?: string
  duration?: string
  total_marks: number
  difficulty?: string
  source_type?: string
  source_name?: string
  total_questions: number
  created_at: string
  sections?: ExamSection[]
}

export interface ExamPaperListResponse {
  papers: ExamPaperSet[]
  total: number
  limit: number
  offset: number
}

export interface CreateExamPaperRequest {
  title: string
  subject?: string
  duration?: string
  total_marks: number
  difficulty?: string
  source_type?: string
  source_name?: string
  sections: {
    title: string
    description?: string
    marks_per_question: number
    questions: {
      type: string
      question: string
      options?: string[]
      answer: string
      explanation?: string
      hint?: string
      key_points?: string[]
      rubric?: {
        excellent?: string
        good?: string
        satisfactory?: string
        poor?: string
      }
    }[]
  }[]
}

// Exam Stats Types
export interface ExamQuestionStats {
  id: string
  exam_stats_id: string
  question_id: string
  question_number: number
  section_title: string
  is_answered: boolean
  is_correct: boolean | null
  ai_score: number | null
  marks: number
  earned_marks: number
  created_at: string
}

export interface ExamStats {
  id: string
  user_id: string
  paper_id: string
  total_questions: number
  answered: number
  correct: number
  wrong: number
  total_marks: number
  earned_marks: number
  percentage: number | null
  completed_at: string
  created_at: string
  questions?: ExamQuestionStats[]
}

export interface CreateExamStatsRequest {
  paper_id: string
  total_questions: number
  answered: number
  correct: number
  wrong: number
  total_marks: number
  earned_marks: number
  percentage?: number
  questions: {
    question_id: string
    question_number: number
    section_title: string
    is_answered: boolean
    is_correct: boolean | null
    ai_score: number | null
    marks: number
    earned_marks: number
  }[]
}

/**
 * Make authenticated API request
 */
async function examPaperFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = getAuthToken()
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  }

  if (token) {
    ;(headers as Record<string, string>)["Authorization"] = `Bearer ${token}`
  }

  return fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })
}

/**
 * Create a new exam paper
 */
export async function createExamPaper(
  data: CreateExamPaperRequest
): Promise<ExamPaperSet> {
  const response = await examPaperFetch("/api/v1/exam-papers", {
    method: "POST",
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to create exam paper")
  }

  return result.paper
}

/**
 * Get all exam papers for the current user
 */
export async function getExamPapers(
  limit = 20,
  offset = 0
): Promise<ExamPaperListResponse> {
  const response = await examPaperFetch(
    `/api/v1/exam-papers?limit=${limit}&offset=${offset}`
  )

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to fetch exam papers")
  }

  return result
}

/**
 * Get a specific exam paper with all sections and questions
 */
export async function getExamPaper(paperId: string): Promise<ExamPaperSet> {
  const response = await examPaperFetch(`/api/v1/exam-papers/${paperId}`)

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to fetch exam paper")
  }

  return result.paper
}

/**
 * Delete an exam paper
 */
export async function deleteExamPaper(paperId: string): Promise<void> {
  const response = await examPaperFetch(`/api/v1/exam-papers/${paperId}`, {
    method: "DELETE",
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || "Failed to delete exam paper")
  }
}
