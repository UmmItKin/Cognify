import { computed, ref } from "vue"
import type { ExamPaperSet, ExamQuestion } from "@/lib/api/exam-paper"

export interface UserAnswer {
  questionId: string
  answer: string | null
  isCorrect: boolean | null
  aiScore?: number | null
  aiFeedback?: string | null
}

export interface FlatQuestion {
  question: ExamQuestion
  sectionTitle: string
  marks: number
}

/**
 * Answer state and derived scoring for one exam attempt.
 *
 * In React this lived in ExamPaperViewer as a pile of useMemo/useState with a
 * comment warning that the hooks had to stay above the early returns to keep
 * hook order stable. Vue has no such constraint, so it is a plain composable.
 */
export function useExamSession(paper: () => ExamPaperSet | null) {
  const userAnswers = ref<Record<string, UserAnswer>>({})
  const textInputs = ref<Record<string, string>>({})

  const allQuestions = computed<FlatQuestion[]>(() => {
    const out: FlatQuestion[] = []
    for (const section of paper()?.sections ?? []) {
      for (const q of section.questions ?? []) {
        out.push({ question: q, sectionTitle: section.title, marks: section.marks_per_question })
      }
    }
    return out
  })

  const stats = computed(() => {
    const byQuestion = allQuestions.value.map((q, idx) => {
      const answer = userAnswers.value[q.question.id]
      let earnedMarks = 0

      if (answer?.isCorrect === true) {
        earnedMarks = q.marks
      } else if (answer?.aiScore != null) {
        earnedMarks = Math.round((answer.aiScore / 100) * q.marks)
      }

      return {
        number: idx + 1,
        sectionTitle: q.sectionTitle,
        question: q.question,
        answered: answer !== undefined,
        correct: answer?.isCorrect === true,
        wrong: answer?.isCorrect === false,
        aiScore: answer?.aiScore,
        marks: q.marks,
        earnedMarks,
      }
    })

    let totalMarks = 0
    let earnedMarks = 0
    let answered = 0
    let correct = 0
    let wrong = 0

    for (const q of byQuestion) {
      totalMarks += q.marks
      earnedMarks += q.earnedMarks
      if (q.answered) answered++
      if (q.correct) correct++
      if (q.wrong) wrong++
    }

    return {
      totalQuestions: allQuestions.value.length,
      answered,
      correct,
      wrong,
      totalMarks,
      earnedMarks,
      byQuestion,
    }
  })

  function selectAnswer(questionId: string, answer: string, correctAnswer: string) {
    const isCorrect =
      answer === correctAnswer ||
      correctAnswer.startsWith(answer) ||
      answer.startsWith(correctAnswer)

    userAnswers.value = {
      ...userAnswers.value,
      [questionId]: { questionId, answer, isCorrect },
    }
  }

  /** Records typed text without grading it, so a draft survives navigation. */
  function setTextAnswer(questionId: string, value: string) {
    textInputs.value = { ...textInputs.value, [questionId]: value }
    if (!value.trim()) return

    const prev = userAnswers.value[questionId] ?? {
      questionId,
      answer: null,
      isCorrect: null,
    }
    userAnswers.value = {
      ...userAnswers.value,
      [questionId]: { ...prev, answer: value.trim() },
    }
  }

  function setGrade(questionId: string, answer: string, score: number, feedback: string) {
    userAnswers.value = {
      ...userAnswers.value,
      [questionId]: {
        questionId,
        answer,
        isCorrect: score >= 60,
        aiScore: score,
        aiFeedback: feedback,
      },
    }
  }

  function clearAnswer(questionId: string) {
    const { [questionId]: _dropped, ...rest } = userAnswers.value
    userAnswers.value = rest
  }

  function reset() {
    userAnswers.value = {}
    textInputs.value = {}
  }

  return {
    userAnswers,
    textInputs,
    allQuestions,
    stats,
    selectAnswer,
    setTextAnswer,
    setGrade,
    clearAnswer,
    reset,
  }
}
