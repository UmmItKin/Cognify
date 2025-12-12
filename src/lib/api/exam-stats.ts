/**
 * Exam Stats API Client
 * 
 * Handles saving and retrieving exam performance statistics
 */

import type { ExamStats, ExamQuestionStats, CreateExamStatsRequest } from "./exam-paper"

const API_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

interface ApiError {
  error: boolean
  message: string
}

export const examStatsApi = {
  /**
   * Save exam stats after completing an exam attempt
   */
  async saveStats(stats: CreateExamStatsRequest): Promise<ExamStats> {
    const token = localStorage.getItem("auth-token")
    if (!token) {
      throw new Error("Not authenticated")
    }

    const response = await fetch(`${API_URL}/api/v1/exam-stats`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(stats),
    })

    if (!response.ok) {
      const data = (await response.json()) as ApiError
      throw new Error(data.message || "Failed to save exam stats")
    }

    return response.json() as Promise<ExamStats>
  },

  /**
   * Get exam stats by ID
   */
  async getStats(statsId: string): Promise<ExamStats> {
    const token = localStorage.getItem("auth-token")
    if (!token) {
      throw new Error("Not authenticated")
    }

    const response = await fetch(`${API_URL}/api/v1/exam-stats/${statsId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const data = (await response.json()) as ApiError
      throw new Error(data.message || "Failed to retrieve exam stats")
    }

    return response.json() as Promise<ExamStats>
  },

  /**
   * Get all exam attempts for a specific paper
   */
  async getStatsByPaper(paperId: string): Promise<ExamStats[]> {
    const token = localStorage.getItem("auth-token")
    if (!token) {
      throw new Error("Not authenticated")
    }

    const response = await fetch(`${API_URL}/api/v1/exam-stats/paper/${paperId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const data = (await response.json()) as ApiError
      throw new Error(data.message || "Failed to retrieve exam stats")
    }

    return response.json() as Promise<ExamStats[]>
  },

  /**
   * Get all exam stats for current user
   */
  async getUserStats(): Promise<ExamStats[]> {
    const token = localStorage.getItem("auth-token")
    if (!token) {
      throw new Error("Not authenticated")
    }

    const response = await fetch(`${API_URL}/api/v1/exam-stats/user/all`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const data = (await response.json()) as ApiError
      throw new Error(data.message || "Failed to retrieve exam stats")
    }

    return response.json() as Promise<ExamStats[]>
  },

  /**
   * Get all incorrectly answered questions for supplementary question generation
   */
  async getWrongQuestions(statsId: string): Promise<ExamQuestionStats[]> {
    const token = localStorage.getItem("auth-token")
    if (!token) {
      throw new Error("Not authenticated")
    }

    const response = await fetch(`${API_URL}/api/v1/exam-stats/${statsId}/wrong-questions`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const data = (await response.json()) as ApiError
      throw new Error(data.message || "Failed to retrieve wrong questions")
    }

    return response.json() as Promise<ExamQuestionStats[]>
  },
}
