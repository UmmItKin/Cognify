import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { useParams, useNavigate, useLocation } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { createExamPaper, getExamPaper, getExamPapers, type ExamPaperSet, type ExamQuestion } from "@/lib/api/exam-paper"
import { getGeminiKey, getGeminiExamModel } from "@/lib/api/settings"
import { examStatsApi } from "@/lib/api/exam-stats"
import { GoogleGenAI } from "@google/genai"

interface UserAnswer {
  questionId: string
  answer: string | null
  isCorrect: boolean | null
  aiScore?: number | null      // AI score for essay/short-answer (0-100)
  aiFeedback?: string | null   // AI feedback text
}

interface TextInputState {
  [questionId: string]: string
}

interface SupplementaryPracticeQuestion {
  type: string
  question: string
  options?: string[]
  answer: string
  explanation?: string
  hint?: string
  key_points?: string[]
}

interface SupplementaryPracticeResult {
  title: string
  questions: SupplementaryPracticeQuestion[]
}

const normalizeMcqOptions = (options?: string[] | null): string[] => {
  if (!options || options.length === 0) return []

  const cleaned = options
    .map((o) => (o ?? "").toString().trim())
    .filter(Boolean)

  if (cleaned.length === 0) return []

  const combined = cleaned.join(" | ").replace(/\s+/g, " ").trim()

  let parts: string[] = []

  if (cleaned.length === 4 && cleaned.every((p) => /^[A-D]\.\s+/.test(p))) {
    parts = cleaned
  } else if (combined.includes("|")) {
    parts = combined
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean)
  } else if ((combined.match(/\b[A-D]\./g) || []).length >= 2) {
    parts = combined
      .split(/(?=\b[A-D]\.\s)/g)
      .map((p) => p.trim())
      .filter(Boolean)
  } else {
    parts = cleaned
  }

  if (parts.length < 2) {
    parts = cleaned
  }

  const withPrefixes = parts.map((p, idx) => {
    const letter = String.fromCharCode(65 + idx) // A-D
    const normalized = p.replace(/^([A-D])\s*[\)\-:\.]\s*/i, "$1. ")
    if (/^[A-D]\.\s+/.test(normalized)) return normalized
    return `${letter}. ${normalized}`
  })

  const first4 = withPrefixes.slice(0, 4)
  if (first4.length === 4) return first4
  return withPrefixes
}

export function ExamPaperViewer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [paper, setPaper] = useState<ExamPaperSet | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  
  // View mode: "practice" or "stats"
  const [viewMode, setViewMode] = useState<"practice" | "stats">("practice")
  
  // Track if stats have been saved
  const [statsSaved, setStatsSaved] = useState(false)
  const [isSavingStats, setIsSavingStats] = useState(false)

  // Supplementary practice generation
  const [isGeneratingSupplementary, setIsGeneratingSupplementary] = useState(false)
  const [lastSupplementaryPaperId, setLastSupplementaryPaperId] = useState<string | null>(null)
  const [lastSupplementaryPaperTitle, setLastSupplementaryPaperTitle] = useState<string | null>(null)
  const [supplementaryDialogOpen, setSupplementaryDialogOpen] = useState(false)
  
  // Sidebar state
  const [showSidebar, setShowSidebar] = useState(true)
  
  // Practice mode state
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [userAnswers, setUserAnswers] = useState<Record<string, UserAnswer>>({})
  const [showHint, setShowHint] = useState(false)
  
  // Text input for essay/short-answer questions
  const [textInputs, setTextInputs] = useState<TextInputState>({})
  const [isGrading, setIsGrading] = useState(false)
  
  // Touch/swipe handling
  const containerRef = useRef<HTMLDivElement>(null)
  const touchStartX = useRef<number>(0)
  const touchEndX = useRef<number>(0)

  // Flatten all questions with section info (memoized to prevent recalculation)
  const allQuestions = useMemo(() => {
    const questions: Array<{ question: ExamQuestion; sectionTitle: string; marks: number }> = []
    paper?.sections?.forEach(section => {
      section.questions?.forEach(q => {
        questions.push({
          question: q,
          sectionTitle: section.title,
          marks: section.marks_per_question,
        })
      })
    })
    return questions
  }, [paper])

  // Calculate statistics with memoization to prevent unnecessary recalculations
  // (Must be above any early returns to keep hook order stable.)
  const stats = useMemo(() => {
    const calculatedStats = {
      totalQuestions: allQuestions.length,
      answered: 0,
      correct: 0,
      wrong: 0,
      totalMarks: 0,
      earnedMarks: 0,
      byQuestion: allQuestions.map((q, idx) => {
        const answer = userAnswers[q.question.id]
        const marks = q.marks
        let earnedMarks = 0

        if (answer?.isCorrect === true) {
          earnedMarks = marks
        } else if (answer?.aiScore !== undefined && answer.aiScore !== null) {
          earnedMarks = Math.round((answer.aiScore / 100) * marks)
        }

        return {
          number: idx + 1,
          sectionTitle: q.sectionTitle,
          question: q.question,
          answered: answer !== undefined,
          correct: answer?.isCorrect === true,
          wrong: answer?.isCorrect === false,
          aiScore: answer?.aiScore,
          marks,
          earnedMarks,
        }
      }),
    }

    calculatedStats.byQuestion.forEach(q => {
      calculatedStats.totalMarks += q.marks
      calculatedStats.earnedMarks += q.earnedMarks
      if (q.answered) calculatedStats.answered++
      if (q.correct) calculatedStats.correct++
      if (q.wrong) calculatedStats.wrong++
    })

    return calculatedStats
  }, [allQuestions, userAnswers])

  const currentQ = allQuestions[currentQuestionIndex]
  const totalQuestions = allQuestions.length

  useEffect(() => {
    if (!id) {
      navigate("/exam-paper")
      return
    }

    const prefetchedPaper = (location.state as { prefetchedPaper?: ExamPaperSet } | null)?.prefetchedPaper
    const hasPrefetch = Boolean(prefetchedPaper && prefetchedPaper.id === id)

    // Reset state when switching to a different paper to avoid blank UI
    // (e.g. when the previous paper had more questions than the new one).
    setIsLoading(!hasPrefetch)
    setPaper(hasPrefetch ? (prefetchedPaper as ExamPaperSet) : null)
    setViewMode("practice")
    setCurrentQuestionIndex(0)
    setUserAnswers({})
    setTextInputs({})
    setShowHint(false)
    setStatsSaved(false)
    setIsSavingStats(false)

    setLastSupplementaryPaperId(null)
    setLastSupplementaryPaperTitle(null)

    const loadPaper = async () => {
      let navigatedAway = false
      try {
        const data = await getExamPaper(id)
        setPaper(data)
        // Ensure loading spinner doesn't linger if we used prefetch
        setIsLoading(false)
      } catch (error) {
        navigatedAway = true
        toast.error("Failed to load exam paper", {
          description: error instanceof Error ? error.message : "Unknown error",
        })
        navigate("/exam-paper")
      } finally {
        if (!navigatedAway) {
          // If we didn't prefetch, stop loading here.
          if (!hasPrefetch) {
            setIsLoading(false)
          }
        }
      }
    }

    loadPaper()
  }, [id, navigate, location.state])

  // Navigation functions
  const goToNext = useCallback(() => {
    if (currentQuestionIndex < totalQuestions - 1) {
      setCurrentQuestionIndex(prev => prev + 1)
      setShowHint(false)
    }
  }, [currentQuestionIndex, totalQuestions])

  const goToPrevious = useCallback(() => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1)
      setShowHint(false)
    }
  }, [currentQuestionIndex])

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore keyboard shortcuts when typing in an input/textarea
      const target = e.target as HTMLElement
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return
      }
      
      if (e.key === "ArrowLeft") {
        goToPrevious()
      } else if (e.key === "ArrowRight") {
        goToNext()
      } else if (e.key === "h" || e.key === "H") {
        setShowHint(prev => !prev)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [goToNext, goToPrevious])

  // Touch handlers for swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX
  }

  const handleTouchEnd = () => {
    const diff = touchStartX.current - touchEndX.current
    const threshold = 50

    if (Math.abs(diff) > threshold) {
      if (diff > 0) {
        goToNext()
      } else {
        goToPrevious()
      }
    }
  }

  // Handle answer selection for MCQ/TF
  const handleSelectAnswer = (questionId: string, answer: string, correctAnswer: string) => {
    const isCorrect = answer === correctAnswer || correctAnswer.startsWith(answer) || answer.startsWith(correctAnswer)
    
    setUserAnswers(prev => ({
      ...prev,
      [questionId]: {
        questionId,
        answer,
        isCorrect,
      },
    }))
  }

  // Handle AI grading for essay/short-answer using Gemini
  const handleAIGrade = async (question: ExamQuestion) => {
    const userText = textInputs[question.id]?.trim()
    if (!userText) {
      toast.error("Please enter your answer first")
      return
    }

    setIsGrading(true)

    try {
      // Get Gemini API key from server
      const apiKey = await getGeminiKey()
      if (!apiKey) {
        throw new Error("Gemini API key not configured. Please contact admin.")
      }
      
      const modelName = await getGeminiExamModel()
      const ai = new GoogleGenAI({ apiKey })

      // Build key points section if available
      const keyPointsSection = question.key_points?.length 
        ? `\nKey Points (for reference): ${question.key_points.join("; ")}`
        : ""

      const prompt = `You are a strict exam grader. Your task is to evaluate whether the student's answer correctly addresses the question.

## CRITICAL RULES:
- If the student's answer is gibberish, random symbols (???, ::: etc), or completely off-topic = 0 points
- If the answer shows NO attempt to answer the question = 0 points
- Only give points (1-100) if the student genuinely tried to answer and shows some understanding

## Grading Scale:
0-19: Wrong/irrelevant/gibberish/no attempt
20-49: Attempted but severely lacking, misses most concepts
50-69: Covers some key concepts but incomplete
70-89: Covers most key concepts
90-100: Matches or very closely matches model answer

## Question:
${question.question}

## Model Answer:
${question.answer}${keyPointsSection}

## Student's Answer:
${userText}

## Your Task:
1. First, determine if this is a genuine attempt to answer the question
2. If gibberish/random symbols/completely off-topic = 0 points
3. Otherwise, compare against model answer focusing on KEY CONCEPTS

Respond ONLY with JSON (no markdown):
{"score": <0-100>, "feedback": "<1-2 sentence feedback>"}`

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          temperature: 0.2,
        },
      })
      
      let content = response.text || ""
      console.log("Gemini Grade Response:", content)

      // Clean up the content - remove markdown code blocks if present
      content = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim()

      // Parse AI response
      const jsonMatch = content.match(/\{[\s\S]*?\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        const score = Math.min(100, Math.max(0, Number(parsed.score) || 0))
        const feedback = parsed.feedback || "No feedback provided"

        setUserAnswers(prev => ({
          ...prev,
          [question.id]: {
            questionId: question.id,
            answer: userText,
            isCorrect: score >= 60,
            aiScore: score,
            aiFeedback: feedback,
          },
        }))

        toast.success(`Score: ${score}/100`)
      } else {
        console.error("No JSON found in response:", content)
        throw new Error("AI response format error. Please try again.")
      }
    } catch (error) {
      console.error("AI Grading Error:", error)
      toast.error("Failed to grade answer", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsGrading(false)
    }
  }

  // Get current answer state
  const getCurrentAnswerState = () => {
    if (!currentQ) return null
    return userAnswers[currentQ.question.id]
  }

  // Calculate score
  // Generate PDF
  const downloadPDF = useCallback((includeAnswers: boolean) => {
    if (!paper) return
    
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("Please allow popups to download PDF")
      return
    }

    const questionsHtml = paper.sections?.map((section, sIdx) => {
      const sectionLetter = String.fromCharCode(65 + sIdx)
      const totalSectionMarks = (section.questions?.length || 0) * section.marks_per_question
      
      const sectionQuestions = section.questions?.map((q, idx) => {
        const qNum = idx + 1
        let questionHtml = `
          <div class="question">
            <div class="q-header">
              <span class="q-num">${qNum}.</span>
              <span class="q-text">${q.question}</span>
              <span class="q-marks">(${section.marks_per_question} marks)</span>
            </div>
        `
        
        if (q.type === "multiple-choice" && q.options) {
          questionHtml += `<div class="options">`
          q.options.forEach((opt) => {
            const isAnswer = includeAnswers && opt.startsWith(q.answer)
            questionHtml += `<div class="option ${isAnswer ? 'correct' : ''}">${opt}</div>`
          })
          questionHtml += `</div>`
        }
        
        if (q.type === "true-false") {
          const isTrue = includeAnswers && q.answer === "true"
          const isFalse = includeAnswers && q.answer === "false"
          questionHtml += `
            <div class="tf-options">
              <div class="tf-option ${isTrue ? 'correct' : ''}">☐ True</div>
              <div class="tf-option ${isFalse ? 'correct' : ''}">☐ False</div>
            </div>
          `
        }
        
        if (q.type === "fill-blank") {
          if (includeAnswers) {
            questionHtml += `<div class="answer-box correct">${q.answer}</div>`
          } else {
            questionHtml += `<div class="blank-line"></div>`
          }
        }
        
        if (q.type === "short-answer") {
          if (includeAnswers) {
            questionHtml += `
              <div class="model-answer">
                <strong>Model Answer:</strong> ${q.answer}
                ${q.key_points && q.key_points.length > 0 ? `<br><strong>Key Points:</strong> ${q.key_points.join("; ")}` : ""}
              </div>
            `
          } else {
            questionHtml += `<div class="answer-lines">${Array(4).fill('<div class="answer-line"></div>').join("")}</div>`
          }
        }
        
        if (q.type === "essay") {
          if (includeAnswers) {
            questionHtml += `
              <div class="model-answer">
                <strong>Model Answer:</strong><br>${q.answer}
              </div>
            `
          } else {
            questionHtml += `<div class="answer-lines essay">${Array(10).fill('<div class="answer-line"></div>').join("")}</div>
              <p class="continue-text">(Continue on a separate sheet if necessary)</p>`
          }
        }
        
        questionHtml += "</div>"
        return questionHtml
      }).join("") || ""

      return `
        <div class="section">
          <div class="section-header">
            <h2>Section ${sectionLetter} – ${section.title} (${section.marks_per_question} marks each, total ${totalSectionMarks} marks)</h2>
            ${section.description ? `<p class="section-instruction">${section.description}</p>` : ""}
          </div>
          ${sectionQuestions}
        </div>
      `
    }).join("") || ""

    const html = `<!DOCTYPE html><html><head><title>${paper.title}${includeAnswers ? " - Answer Key" : ""}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: "Times New Roman", serif; max-width: 210mm; margin: 0 auto; padding: 20mm; line-height: 1.5; font-size: 12pt; }
        .cover-page { min-height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; page-break-after: always; }
        .cover-page h1 { font-size: 24pt; font-weight: bold; margin-bottom: 30px; text-transform: uppercase; }
        .exam-details { border: 2px solid #000; padding: 20px 40px; margin: 30px 0; }
        .exam-details table { width: 100%; text-align: left; }
        .exam-details td { padding: 8px 0; }
        .exam-details td:first-child { font-weight: bold; width: 40%; }
        .instructions { border: 1px solid #000; padding: 15px; margin: 30px 0; text-align: left; }
        .instructions h3 { font-weight: bold; text-decoration: underline; margin-bottom: 10px; }
        .instructions ul { margin: 0; padding-left: 20px; }
        .section { margin-bottom: 30px; }
        .section-header { background: #e0e0e0; border: 1px solid #000; padding: 10px 15px; margin-bottom: 15px; }
        .section-header h2 { font-size: 14pt; font-weight: bold; margin: 0; }
        .section-instruction { font-style: italic; margin: 5px 0 0 0; font-size: 11pt; }
        .question { margin: 20px 0; padding-bottom: 15px; page-break-inside: avoid; }
        .q-header { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 10px; }
        .q-num { font-weight: bold; min-width: 25px; }
        .q-text { flex: 1; }
        .q-marks { font-size: 10pt; color: #666; }
        .options { margin-left: 35px; margin-top: 10px; }
        .option { margin: 8px 0; padding: 5px 0; }
        .option.correct { font-weight: bold; background: #d4edda; padding: 5px 10px; border-radius: 3px; }
        .tf-options { display: flex; gap: 30px; margin-left: 35px; margin-top: 10px; }
        .tf-option { padding: 5px 15px; }
        .tf-option.correct { font-weight: bold; background: #d4edda; border-radius: 3px; }
        .answer-lines { margin: 15px 0 15px 35px; }
        .answer-line { border-bottom: 1px solid #999; height: 30px; margin: 5px 0; }
        .blank-line { display: inline-block; border-bottom: 2px solid #000; width: 200px; height: 25px; margin-left: 35px; }
        .model-answer { margin: 10px 0 10px 35px; padding: 10px; background: #d4edda; border-left: 4px solid #28a745; font-size: 11pt; }
        .answer-box.correct { margin: 10px 0 10px 35px; padding: 8px 15px; background: #d4edda; display: inline-block; font-weight: bold; }
        .continue-text { font-style: italic; font-size: 10pt; color: #666; margin-left: 35px; }
        .answer-key-badge { position: fixed; top: 10px; right: 10px; background: #dc3545; color: white; padding: 5px 15px; font-weight: bold; }
        @media print { body { padding: 15mm; } .section, .question { page-break-inside: avoid; } .cover-page { min-height: auto; page-break-after: always; } }
      </style></head>
      <body>
        ${includeAnswers ? '<div class="answer-key-badge">ANSWER KEY</div>' : ''}
        <div class="cover-page">
          <h1>${paper.title}</h1>
          ${paper.subject ? `<p><strong>${paper.subject}</strong></p>` : ""}
          <div class="exam-details">
            <table>
              <tr><td>Time Allowed:</td><td>${paper.duration}</td></tr>
              <tr><td>Total Marks:</td><td>${paper.total_marks} marks</td></tr>
              <tr><td>Number of Questions:</td><td>${paper.total_questions}</td></tr>
            </table>
          </div>
          <div class="instructions">
            <h3>Please note the following:</h3>
            <ul>
              <li>Answer ALL questions.</li>
              <li>Write clearly and legibly.</li>
              ${paper.sections?.map((s, i) => `<li>Section ${String.fromCharCode(65 + i)}: ${s.questions?.length || 0} questions × ${s.marks_per_question} marks</li>`).join("") || ""}
            </ul>
          </div>
        </div>
        ${questionsHtml}
        <div style="text-align: center; margin-top: 50px; font-weight: bold;">— END OF PAPER —</div>
      </body></html>`

    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.onload = () => printWindow.print()
    toast.success("Print dialog opened")
  }, [paper])

  const handleGenerateSupplementary = async () => {
    if (!paper || !id) return

    const stripRePrefix = (title: string) => {
      let t = title.trim()
      // Remove repeated prefixes like: "Re1: ", "Re12 (Weakness Practice): ", etc.
      // Run multiple times in case older titles got stacked.
      for (let i = 0; i < 5; i++) {
        const next = t
          .replace(/^Re\d+\s*\(Weakness Practice\)\s*:\s*/i, "")
          .replace(/^Weakness Practice\s*\(Re\d+\)\s*:\s*/i, "")
          .replace(/^Re\d+\s*:\s*/i, "")
          .trim()
        if (next === t) break
        t = next
      }
      return t
    }

    const rootPaperId = paper.source_type === "supplementary" && paper.source_name ? paper.source_name : id
    const baseTitle = stripRePrefix(paper.title)

    const wrongQuestions = stats.byQuestion.filter(q => q.wrong)
    if (wrongQuestions.length === 0) {
      toast.error("No wrong questions", {
        description: "Answer at least one question incorrectly to generate practice questions.",
      })
      return
    }

    setIsGeneratingSupplementary(true)
    try {
      const apiKey = await getGeminiKey()
      if (!apiKey) {
        throw new Error("Gemini API key not configured. Please contact admin.")
      }

      const modelName = await getGeminiExamModel()
      const ai = new GoogleGenAI({ apiKey })

      const targetCount = Math.min(10, Math.max(5, wrongQuestions.length))

      const sourceText = wrongQuestions
        .map((q, idx) => {
          const question = q.question
          return [
            `# Wrong Question ${idx + 1}`,
            `TYPE: ${question.type}`,
            `QUESTION: ${question.question}`,
            question.options?.length ? `OPTIONS: ${question.options.join(" | ")}` : "",
            `MODEL_ANSWER: ${question.answer}`,
            question.explanation ? `EXPLANATION: ${question.explanation}` : "",
            question.key_points?.length ? `KEY_POINTS: ${question.key_points.join("; ")}` : "",
            question.hint ? `HINT: ${question.hint}` : "",
          ]
            .filter(Boolean)
            .join("\n")
        })
        .join("\n\n")

      const prompt = `You are an exam practice question generator.

Task: Based on the WRONG questions below, generate EXACTLY ${targetCount} supplementary practice questions that target the same concepts and common mistakes.

Requirements:
1. Output ONLY valid JSON. No markdown. No code fences.
2. Return an object with this shape:
   {"title": string, "questions": [{"type": string, "question": string, "options"?: string[], "answer": string, "explanation"?: string, "hint"?: string, "key_points"?: string[]}]}
3. Use these types only: "multiple-choice", "true-false", "fill-blank", "short-answer", "essay".
4. If type is "multiple-choice", include "options" as an array of 4 strings. Each option MUST start with "A. ", "B. ", "C. ", "D. ".
5. For "true-false", answer must be "true" or "false".
6. Keep questions self-contained.

WRONG QUESTIONS SOURCE:\n${sourceText}`

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          temperature: 0.6,
        },
      })

      let content = response.text || ""
      content = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim()

      const jsonMatch = content.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        throw new Error("AI response format error. Please try again.")
      }

      const parsed = JSON.parse(jsonMatch[0]) as SupplementaryPracticeResult
      const questions = Array.isArray(parsed.questions) ? parsed.questions : []
      if (!parsed.title || questions.length === 0) {
        throw new Error("AI returned empty practice questions. Please try again.")
      }

      // Compute ReN numbering based on existing supplementary sets for this paper
      let existingCount = 0
      try {
        const list = await getExamPapers(200, 0)
        existingCount = (list.papers || []).filter(p => p.source_type === "supplementary" && p.source_name === rootPaperId).length
      } catch {
        // Non-fatal: fallback to Re1 if listing fails
      }

      const reNumber = existingCount + 1
      const title = `Re${reNumber} (Weakness Practice): ${baseTitle}`

      const normalizedQuestions = questions.slice(0, targetCount).map((q) => ({
        type: String(q.type || "short-answer"),
        question: String(q.question || ""),
        options:
          String(q.type || "").toLowerCase() === "multiple-choice"
            ? normalizeMcqOptions(Array.isArray(q.options) ? q.options.map(String) : undefined)
            : Array.isArray(q.options)
              ? q.options.map(String)
              : undefined,
        answer: String(q.answer || ""),
        explanation: q.explanation ? String(q.explanation) : undefined,
        hint: q.hint ? String(q.hint) : undefined,
        key_points: Array.isArray(q.key_points) ? q.key_points.map(String) : undefined,
      }))

      const created = await createExamPaper({
        title,
        subject: paper.subject,
        duration: paper.duration,
        total_marks: normalizedQuestions.length,
        difficulty: paper.difficulty,
        source_type: "supplementary",
        source_name: rootPaperId,
        sections: [
          {
            title: String(parsed.title || "Supplementary Practice"),
            description: "Generated from wrong questions",
            marks_per_question: 1,
            questions: normalizedQuestions,
          },
        ],
      })

      setLastSupplementaryPaperId(created.id)
      setLastSupplementaryPaperTitle(created.title)
      toast.success("Practice set created")
      setSupplementaryDialogOpen(true)
    } catch (error) {
      console.error("Failed to generate supplementary questions:", error)
      toast.error("Failed to generate practice questions", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsGeneratingSupplementary(false)
    }

  }

  // Save stats to database when switching to stats view
  // (Must be above any early returns to keep hook order stable.)
  useEffect(() => {
    const saveStatsToDatabase = async () => {
      if (viewMode !== "stats" || statsSaved || !paper || !id) {
        return
      }

      // If not logged in, skip silently
      const token = localStorage.getItem("auth-token")
      if (!token) {
        return
      }

      try {
        setIsSavingStats(true)

        const saveRequest = {
          paper_id: id,
          total_questions: stats.totalQuestions,
          answered: stats.answered,
          correct: stats.correct,
          wrong: stats.wrong,
          total_marks: stats.totalMarks,
          earned_marks: stats.earnedMarks,
          percentage: stats.totalMarks > 0 ? Math.round((stats.earnedMarks / stats.totalMarks) * 100) : 0,
          questions: stats.byQuestion.map((q) => ({
            question_id: q.question.id,
            question_number: q.number,
            section_title: q.sectionTitle,
            is_answered: q.answered,
            is_correct: q.correct ? true : q.wrong ? false : null,
            ai_score: q.aiScore ?? null,
            marks: q.marks,
            earned_marks: q.earnedMarks,
          })),
        }

        await examStatsApi.saveStats(saveRequest)
        setStatsSaved(true)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)

        // If token is missing/invalid/expired, the API will return 401.
        // Don't spam retries in the console; skip silently for this session.
        if (message.toLowerCase().includes("not authenticated") || message.toLowerCase().includes("unauthorized")) {
          setStatsSaved(true)
          return
        }

        console.error("Failed to save exam stats:", error)
      } finally {
        setIsSavingStats(false)
      }
    }

    saveStatsToDatabase()
  }, [viewMode, statsSaved, paper, id, stats])

  const goToQuestion = useCallback((index: number) => {
    setCurrentQuestionIndex(index)
    setShowHint(false)
  }, [])

  const renderSidebar = () => {
    if (!paper) return null

    let questionCounter = 0
    return (
      <div className={`border-r bg-card shrink-0 overflow-hidden transition-all duration-300 ease-out ${
        showSidebar ? "w-80 opacity-100 blur-none" : "w-0 opacity-0 blur-lg"
      }`}>
        <div className="p-4 border-b">
          <h3 className="font-semibold">Questions</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Jump to any question
          </p>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {paper.sections?.map((section) => (
            <div key={section.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{section.title}</p>
                <span className="text-xs text-muted-foreground">{section.questions?.length || 0}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {section.questions?.map((question) => {
                  const qIndex = questionCounter
                  questionCounter++
                  const qAnswer = userAnswers[question.id]
                  const isActive = currentQuestionIndex === qIndex
                  const isCorrect = qAnswer?.isCorrect === true
                  const isWrong = qAnswer?.isCorrect === false
                  const isAnswered = qAnswer?.answer != null

                  return (
                    <button
                      key={question.id}
                      onClick={() => goToQuestion(qIndex)}
                      className={`w-9 h-9 rounded-lg text-xs font-medium transition-all
                        ${isActive ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}
                        ${isCorrect ? "bg-green-500/20 text-green-600 dark:text-green-400" : ""}
                        ${isWrong ? "bg-red-500/20 text-red-600 dark:text-red-400" : ""}
                        ${!isAnswered && !isActive ? "bg-muted hover:bg-muted/80" : ""}
                        ${isAnswered && !isCorrect && !isWrong ? "bg-primary text-primary-foreground" : ""}
                      `}
                    >
                      {qIndex + 1}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="pt-4 border-t">
            <div className="text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Progress</span>
                <span>
                  {stats.answered}/{totalQuestions}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Correct</span>
                <span className="text-green-400">{stats.correct}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Incorrect</span>
                <span className="text-red-400">{stats.wrong}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Missing</span>
                <span className="text-muted-foreground">{totalQuestions - stats.answered}</span>
              </div>
              {stats.answered > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Score</span>
                  <span className={stats.correct / stats.answered >= 0.7 ? "text-green-400" : "text-amber-400"}>
                    {Math.round((stats.correct / stats.answered) * 100)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[70vh]">
        <Spinner className="size-6" />
      </div>
    )
  }

  if (!paper || !currentQ) {
    return null
  }

  const q = currentQ.question
  const answerState = getCurrentAnswerState()

  // Stats view
  if (viewMode === "stats") {
    return (
      <div className="flex h-full transition-all duration-300 ease-out">
        {/* Sidebar */}
        {renderSidebar()}
        
        {/* Stats Content */}
        <div className="flex-1 flex flex-col gap-4 p-4 overflow-y-auto">
        <AlertDialog
          open={supplementaryDialogOpen}
          onOpenChange={(open) => {
            setSupplementaryDialogOpen(open)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Open the new practice set?</AlertDialogTitle>
              <AlertDialogDescription>
                {lastSupplementaryPaperTitle
                  ? `A new weakness practice paper was created: ${lastSupplementaryPaperTitle}`
                  : "A new weakness practice paper was created."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Not now</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (lastSupplementaryPaperId) {
                    navigate(`/exam-paper/${lastSupplementaryPaperId}`)
                  }
                }}
              >
                Open
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => setViewMode("practice")}>
              <Icon icon="lucide:arrow-left" className="size-5" />
            </Button>
            <h2 className="text-2xl font-semibold">Performance Report</h2>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-4 gap-3">
          <div className="rounded-xl bg-card border p-4">
            <p className="text-xs text-muted-foreground mb-1">Score</p>
            <p className="text-2xl font-bold">
              {stats.earnedMarks}/{stats.totalMarks}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.totalMarks > 0 ? Math.round((stats.earnedMarks / stats.totalMarks) * 100) : 0}%
            </p>
          </div>
          
          <div className="rounded-xl bg-card border p-4">
            <p className="text-xs text-muted-foreground mb-1">Correct</p>
            <p className="text-2xl font-bold text-green-500">{stats.correct}</p>
            <p className="text-xs text-muted-foreground mt-1">{stats.totalQuestions} questions</p>
          </div>
          
          <div className="rounded-xl bg-card border p-4">
            <p className="text-xs text-muted-foreground mb-1">Wrong</p>
            <p className="text-2xl font-bold text-red-500">{stats.wrong}</p>
            <p className="text-xs text-muted-foreground mt-1">{stats.totalQuestions} questions</p>
          </div>
          
          <div className="rounded-xl bg-card border p-4">
            <p className="text-xs text-muted-foreground mb-1">Unanswered</p>
            <p className="text-2xl font-bold text-muted-foreground">{stats.totalQuestions - stats.answered}</p>
            <p className="text-xs text-muted-foreground mt-1">{stats.totalQuestions} questions</p>
          </div>
        </div>

        {/* Detailed Question Breakdown */}
        <div className="rounded-xl bg-card border">
          <div className="p-4 border-b bg-muted/30">
            <h3 className="font-semibold">Question Breakdown</h3>
          </div>
          <div className="divide-y">
            {stats.byQuestion.map((q) => (
              <div key={q.number} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm">
                      <span className="text-muted-foreground">Q{q.number}:</span> {q.question.question.substring(0, 80)}...
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">{q.sectionTitle}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {q.correct && <Icon icon="lucide:check-circle" className="size-5 text-green-500" />}
                    {q.wrong && <Icon icon="lucide:x-circle" className="size-5 text-red-500" />}
                    {!q.answered && <Icon icon="lucide:circle" className="size-5 text-muted-foreground" />}
                  </div>
                </div>
                
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {q.answered ? `Score: ${q.earnedMarks}/${q.marks}` : "Not answered"}
                  </span>
                  {q.aiScore !== undefined && q.aiScore !== null && (
                    <span className={`font-medium ${q.aiScore >= 80 ? "text-green-500" : q.aiScore >= 60 ? "text-yellow-500" : "text-red-500"}`}>
                      AI: {q.aiScore}/100
                    </span>
                  )}
                </div>
                
                {q.wrong && (
                  <div className="text-xs bg-red-500/10 border border-red-500/20 rounded p-2 text-red-700 dark:text-red-400">
                    <strong>Area to improve:</strong> Review this question type and related concepts
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Supplementary Practice (saved to database) */}
        <div className="rounded-xl bg-card border">
          <div className="p-4 border-b bg-muted/30 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Supplementary Practice</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Generates a new practice set based on your wrong answers, saved to database.
              </p>
            </div>
            <Button variant="outline" onClick={handleGenerateSupplementary} disabled={isGeneratingSupplementary}>
              {isGeneratingSupplementary ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Generating...
                </>
              ) : (
                <>
                  <Icon icon="lucide:sparkles" className="mr-2 size-4" />
                  Generate Practice Set
                </>
              )}
            </Button>
          </div>
          <div className="p-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              After generating, you can choose whether to open it.
            </p>
            {lastSupplementaryPaperId && (
              <div className="flex items-center justify-between gap-3 rounded-lg border p-3 bg-muted/20">
                <p className="text-sm">
                  Latest created: <span className="font-medium">{lastSupplementaryPaperTitle || "Practice set"}</span>
                </p>
                <Button variant="outline" size="sm" onClick={() => navigate(`/exam-paper/${lastSupplementaryPaperId}`)}>
                  Open
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2 pt-4 border-t">
          <Button variant="outline" onClick={() => setViewMode("practice")} className="flex-1">
            <Icon icon="lucide:arrow-left" className="mr-2 size-4" />
            Back to Practice
          </Button>
          <Button variant="outline" onClick={() => navigate("/exam-paper")} className="flex-1">
            <Icon icon="lucide:plus" className="mr-2 size-4" />
            New Exam
          </Button>
        </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full transition-all duration-300 ease-out">
      {/* Sidebar */}
      {renderSidebar()}
      
      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between py-4 px-4 border-b shrink-0">
          <div className="flex items-center gap-3">
            {/* Sidebar Toggle */}
            <Button variant="ghost" size="icon" onClick={() => setShowSidebar(!showSidebar)}>
              <Icon icon={showSidebar ? "lucide:panel-left-close" : "lucide:panel-left"} className="size-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => navigate("/exam-paper")}>
              <Icon icon="lucide:arrow-left" className="size-5" />
            </Button>
            <div>
              <h2 className="text-lg font-semibold line-clamp-1">{paper.title}</h2>
              <p className="text-xs text-muted-foreground">
                {stats.correct}/{stats.answered} correct • {totalQuestions} questions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => downloadPDF(false)} title="Student PDF">
              <Icon icon="lucide:file-text" className="size-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => downloadPDF(true)} title="Answer Key">
              <Icon icon="lucide:file-check" className="size-4" />
            </Button>
            <Button 
              variant="default" 
              size="sm" 
              onClick={() => setViewMode("stats")}
              className="ml-auto"
            >
              <Icon icon="lucide:bar-chart-3" className="mr-2 size-4" />
              View Stats
            </Button>
          </div>
        </div>

        {/* Practice Mode - Question Card */}
        <div 
          ref={containerRef}
          className="flex-1 flex flex-col overflow-hidden py-6 px-4"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* Progress */}
          <div className="text-center text-sm text-muted-foreground mb-4">
            {currentQuestionIndex + 1} / {totalQuestions}
          </div>

        {/* Question */}
        <div className="flex-1 overflow-y-auto">
          <div className="rounded-2xl border bg-card p-6 space-y-6">
            {/* Question text */}
            <p className="text-lg font-medium leading-relaxed">{q.question}</p>

            {/* MCQ Options */}
            {q.type === "multiple-choice" && q.options && (
              <div className="space-y-3">
                {normalizeMcqOptions(q.options).map((opt, i) => {
                  const optionLetter = opt.charAt(0)
                  const isSelected = answerState?.answer === optionLetter
                  const isCorrect = q.answer === optionLetter || opt.startsWith(q.answer)
                  const hasAnswered = answerState?.answer != null
                  
                  let className = "p-4 rounded-xl border-2 cursor-pointer transition-all "
                  
                  if (hasAnswered) {
                    if (isCorrect) {
                      className += "bg-green-500/20 border-green-500 "
                    } else if (isSelected && !isCorrect) {
                      className += "bg-red-500/20 border-red-500 "
                    } else {
                      className += "bg-muted/30 border-muted opacity-50 "
                    }
                  } else {
                    className += "bg-muted/50 border-muted hover:border-primary hover:bg-primary/10 "
                  }
                  
                  return (
                    <div
                      key={i}
                      className={className}
                      onClick={() => !hasAnswered && handleSelectAnswer(q.id, optionLetter, q.answer)}
                    >
                      <div className="flex items-start gap-3">
                        <span className="shrink-0 w-7 h-7 rounded-full bg-background border flex items-center justify-center text-sm font-medium">
                          {optionLetter}
                        </span>
                        <span className="flex-1 pt-0.5">{opt.substring(3)}</span>
                        {hasAnswered && isCorrect && (
                          <Icon icon="lucide:check-circle" className="size-5 text-green-500 shrink-0" />
                        )}
                        {hasAnswered && isSelected && !isCorrect && (
                          <Icon icon="lucide:x-circle" className="size-5 text-red-500 shrink-0" />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* True/False */}
            {q.type === "true-false" && (
              <div className="grid grid-cols-2 gap-4">
                {["true", "false"].map((option) => {
                  const isSelected = answerState?.answer === option
                  const isCorrect = q.answer === option || q.answer.toLowerCase() === option
                  const hasAnswered = answerState?.answer != null
                  
                  let className = "p-4 rounded-xl border-2 cursor-pointer transition-all text-center font-medium "
                  
                  if (hasAnswered) {
                    if (isCorrect) {
                      className += "bg-green-500/20 border-green-500 "
                    } else if (isSelected && !isCorrect) {
                      className += "bg-red-500/20 border-red-500 "
                    } else {
                      className += "bg-muted/30 border-muted opacity-50 "
                    }
                  } else {
                    className += "bg-muted/50 border-muted hover:border-primary hover:bg-primary/10 "
                  }
                  
                  return (
                    <div
                      key={option}
                      className={className}
                      onClick={() => !hasAnswered && handleSelectAnswer(q.id, option, q.answer)}
                    >
                      {option === "true" ? "True" : "False"}
                      {hasAnswered && isCorrect && (
                        <Icon icon="lucide:check-circle" className="inline ml-2 size-5 text-green-500" />
                      )}
                      {hasAnswered && isSelected && !isCorrect && (
                        <Icon icon="lucide:x-circle" className="inline ml-2 size-5 text-red-500" />
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Fill-blank / Short Answer / Essay - Text input with AI grading */}
            {(q.type === "fill-blank" || q.type === "short-answer" || q.type === "essay") && (
              <div className="space-y-4">
                {/* Text Input */}
                {answerState?.aiScore == null && (
                  <>
                    {q.type === "essay" ? (
                      <textarea
                        className="w-full min-h-[200px] p-4 rounded-xl border-2 border-muted bg-muted/30 resize-y focus:border-primary focus:outline-none transition-colors"
                        placeholder="Type your answer here..."
                        value={textInputs[q.id] || ""}
                        onChange={(e) => {
                          const value = e.target.value
                          setTextInputs(prev => ({ ...prev, [q.id]: value }))
                          // Auto-save text answer (without AI grading)
                          if (value.trim()) {
                            setUserAnswers(prev => ({
                              ...prev,
                              [q.id]: {
                                ...(prev[q.id] || { questionId: q.id, answer: null, isCorrect: null }),
                                answer: value.trim(),
                              },
                            }))
                          }
                        }}
                        disabled={isGrading}
                      />
                    ) : (
                      <textarea
                        className="w-full min-h-[100px] p-4 rounded-xl border-2 border-muted bg-muted/30 resize-y focus:border-primary focus:outline-none transition-colors"
                        placeholder={q.type === "fill-blank" ? "Type the missing word(s)..." : "Type your short answer..."}
                        value={textInputs[q.id] || ""}
                        onChange={(e) => {
                          const value = e.target.value
                          setTextInputs(prev => ({ ...prev, [q.id]: value }))
                          // Auto-save text answer (without AI grading)
                          if (value.trim()) {
                            setUserAnswers(prev => ({
                              ...prev,
                              [q.id]: {
                                ...(prev[q.id] || { questionId: q.id, answer: null, isCorrect: null }),
                                answer: value.trim(),
                              },
                            }))
                          }
                        }}
                        disabled={isGrading}
                      />
                    )}
                    
                    {/* Submit Button - Only show if not graded yet */}
                    <Button
                      className="w-full"
                      onClick={() => handleAIGrade(q)}
                      disabled={isGrading || !textInputs[q.id]?.trim()}
                    >
                      {isGrading ? (
                        <>
                          <Spinner className="mr-2 size-4" />
                          AI Grading...
                        </>
                      ) : (
                        <>
                          <Icon icon="lucide:sparkles" className="mr-2 size-4" />
                          Submit for AI Grading
                        </>
                      )}
                    </Button>
                  </>
                )}

                {/* AI Grading Result */}
                {answerState?.aiScore != null && (
                  <div className="space-y-4">
                    {/* Score Badge */}
                    <div className={`p-4 rounded-xl border-2 ${
                      answerState.aiScore >= 80 ? "bg-green-500/20 border-green-500" :
                      answerState.aiScore >= 60 ? "bg-yellow-500/20 border-yellow-500" :
                      "bg-red-500/20 border-red-500"
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium">AI Score</span>
                        <span className={`text-2xl font-bold ${
                          answerState.aiScore >= 80 ? "text-green-500" :
                          answerState.aiScore >= 60 ? "text-yellow-500" :
                          "text-red-500"
                        }`}>
                          {answerState.aiScore}/100
                        </span>
                      </div>
                      {/* Progress bar */}
                      <div className="w-full bg-muted rounded-full h-2">
                        <div 
                          className={`h-2 rounded-full transition-all ${
                            answerState.aiScore >= 80 ? "bg-green-500/40" :
                            answerState.aiScore >= 60 ? "bg-yellow-500/40" :
                            "bg-red-500/40"
                          }`}
                          style={{ width: `${answerState.aiScore}%` }}
                        />
                      </div>
                    </div>

                    {/* Your Answer */}
                    <div className="p-4 rounded-xl bg-muted/30 border border-muted">
                      <p className="text-xs text-muted-foreground font-medium mb-1">Your Answer:</p>
                      <pre className="text-sm whitespace-pre-wrap break-words max-h-64 overflow-auto">{answerState.answer}</pre>
                    </div>

                    {/* AI Feedback */}
                    {answerState.aiFeedback && (
                      <>
                        <div className="py-3 px-4 border-t border-b border-muted/50" />
                        <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30">
                          <div className="flex items-start gap-2">
                            <Icon icon="lucide:message-circle" className="size-5 text-blue-400 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-medium text-blue-400 text-sm">AI Feedback</p>
                              <pre className="text-sm mt-1 whitespace-pre-wrap break-words max-h-64 overflow-auto">{answerState.aiFeedback}</pre>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Model Answer */}
                    <div className="py-3 px-4 border-t border-muted/50" />
                    <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/30">
                      <p className="font-medium text-green-400 text-sm mb-2">Model Answer:</p>
                      <pre className="text-sm whitespace-pre-wrap break-words max-h-64 overflow-auto">{q.answer}</pre>
                      {q.key_points && q.key_points.length > 0 && (
                        <div className="mt-3 pt-2 border-t border-green-500/30">
                          <p className="text-xs text-muted-foreground font-medium">Key Points:</p>
                          <ul className="text-sm list-disc list-inside mt-1">
                            {q.key_points.map((kp, i) => (
                              <li key={i}>{kp}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Retry Button */}
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setUserAnswers(prev => {
                          const { [q.id]: _, ...rest } = prev
                          return rest
                        })
                      }}
                    >
                      <Icon icon="lucide:refresh-cw" className="mr-2 size-4" />
                      Try Again
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Explanation (for MCQ/TF after answering) */}
            {answerState?.answer != null && q.explanation && (q.type === "multiple-choice" || q.type === "true-false") && (
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30">
                <div className="flex items-start gap-2">
                  <Icon icon="lucide:lightbulb" className="size-5 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-blue-400 text-sm">Explanation</p>
                    <p className="text-sm mt-1">{q.explanation}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="flex items-center justify-between pt-4 shrink-0">
          {/* Hint Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (q.hint) {
                setShowHint(!showHint)
              } else {
                toast.info("No hint available for this question")
              }
            }}
            className={`gap-2 ${!q.hint ? "opacity-50" : ""}`}
          >
            <Icon icon={showHint ? "lucide:chevron-up" : "lucide:chevron-down"} className="size-4" />
            Hint
          </Button>

          {/* Navigation */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={goToPrevious}
              disabled={currentQuestionIndex === 0}
            >
              Previous
            </Button>
            <Button
              size="sm"
              onClick={goToNext}
              disabled={currentQuestionIndex === totalQuestions - 1}
            >
              Next
            </Button>
          </div>
        </div>

        {/* Hint Panel */}
        {showHint && q.hint && (
          <div className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <div className="flex items-start gap-2">
              <Icon icon="lucide:lightbulb" className="size-5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-sm">{q.hint}</p>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
