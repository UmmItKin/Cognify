import { useState, useEffect, useCallback, useRef } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { getExamPaper, type ExamPaperSet, type ExamQuestion } from "@/lib/api/exam-paper"
import { getGeminiKey, getGeminiExamModel } from "@/lib/api/settings"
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

type DisplayMode = "practice" | "paper"

export function ExamPaperViewer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [paper, setPaper] = useState<ExamPaperSet | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  
  // Display mode: practice (one by one) or paper (full view)
  const [displayMode, setDisplayMode] = useState<DisplayMode>("practice")
  const [showAnswers, setShowAnswers] = useState(false)
  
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

  // Flatten all questions with section info
  const allQuestions: Array<{ question: ExamQuestion; sectionTitle: string; marks: number }> = []
  paper?.sections?.forEach(section => {
    section.questions?.forEach(q => {
      allQuestions.push({
        question: q,
        sectionTitle: section.title,
        marks: section.marks_per_question,
      })
    })
  })

  const currentQ = allQuestions[currentQuestionIndex]
  const totalQuestions = allQuestions.length

  useEffect(() => {
    if (!id) {
      navigate("/exam-paper")
      return
    }

    const loadPaper = async () => {
      try {
        const data = await getExamPaper(id)
        setPaper(data)
      } catch (error) {
        toast.error("Failed to load exam paper", {
          description: error instanceof Error ? error.message : "Unknown error",
        })
        navigate("/exam-paper")
      } finally {
        setIsLoading(false)
      }
    }

    loadPaper()
  }, [id, navigate])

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

      const prompt = `You are a fair exam grader. Compare the student's answer against the model answer.

## Grading Rules:
1. If the student's answer matches or is very similar to the model answer = 90-100 points
2. If the student covers most key concepts but with different wording = 70-89 points  
3. If the student covers some key concepts = 50-69 points
4. If the student's answer is too brief or misses major points = 20-49 points
5. If the answer is wrong or irrelevant = 0-19 points

## Question:
${question.question}

## Model Answer:
${question.answer}${keyPointsSection}

## Student's Answer:
${userText}

## Your Task:
Compare the student's answer with the model answer. Focus on whether the KEY CONCEPTS match, not exact wording.

Respond ONLY with this JSON (no markdown, no code blocks):
{"score": <0-100>, "feedback": "<1-2 sentence feedback>"}`

      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          temperature: 0.3,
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
  const calculateScore = () => {
    let correct = 0
    let answered = 0
    
    allQuestions.forEach(({ question }) => {
      const ua = userAnswers[question.id]
      if (ua?.answer !== null && ua?.answer !== undefined) {
        answered++
        if (ua.isCorrect) correct++
      }
    })
    
    return { correct, answered, total: totalQuestions }
  }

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

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-8" />
      </div>
    )
  }

  if (!paper || !currentQ) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <Icon icon="lucide:file-x" className="size-16 text-muted-foreground" />
        <p className="text-muted-foreground">Exam paper not found</p>
        <Button onClick={() => navigate("/exam-paper")}>
          Back to Exam Papers
        </Button>
      </div>
    )
  }

  const answerState = getCurrentAnswerState()
  const score = calculateScore()
  const q = currentQ.question

  // Render Paper Mode (full exam view)
  const renderPaperMode = () => (
    <div className="flex-1 overflow-y-auto pb-8">
      {/* Instructions */}
      <div className="p-4 rounded-xl bg-muted/50 border mb-6">
        <h3 className="font-medium mb-2 flex items-center gap-2">
          <Icon icon="lucide:info" className="size-4" />
          Instructions
        </h3>
        <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li>Answer all questions</li>
          <li>Read each question carefully</li>
          <li>Note the marks allocated for each question</li>
        </ul>
      </div>

      {/* Sections */}
      {paper?.sections?.map((section, sIdx) => (
        <div key={section.id} className="mb-8">
          {/* Section Header */}
          <div className="p-4 rounded-t-xl bg-primary/10 border border-b-0">
            <h3 className="font-semibold text-lg">
              Section {String.fromCharCode(65 + sIdx)}: {section.title}
            </h3>
            {section.description && (
              <p className="text-sm text-muted-foreground mt-1">{section.description}</p>
            )}
            <p className="text-xs text-muted-foreground mt-2">
              {section.questions?.length || 0} questions • {section.marks_per_question} marks each
            </p>
          </div>
          
          {/* Questions */}
          <div className="border border-t-0 rounded-b-xl divide-y">
            {section.questions?.map((question, qIdx) => {
              const qAnswerState = userAnswers[question.id]
              const hasAnswered = qAnswerState?.answer != null
              
              return (
                <div key={question.id} className="p-4">
                  <div className="flex gap-3">
                    <span className="shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center text-sm font-medium">
                      {qIdx + 1}
                    </span>
                    <div className="flex-1 space-y-3">
                      <p className="font-medium">{question.question}</p>
                      
                      {/* MCQ Options */}
                      {question.type === "multiple-choice" && question.options && (
                        <div className="space-y-2">
                          {question.options.map((opt, i) => {
                            const optLetter = opt.charAt(0)
                            const isSelected = qAnswerState?.answer === optLetter
                            const isCorrectAnswer = question.answer === optLetter || opt.startsWith(question.answer)
                            const userGotItRight = hasAnswered && qAnswerState?.isCorrect === true
                            const userGotItWrong = hasAnswered && qAnswerState?.isCorrect === false
                            
                            return (
                              <div
                                key={i}
                                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                                  // Show green for correct answer (either user got it right or showAnswers is on)
                                  (userGotItRight && isSelected) || (showAnswers && isCorrectAnswer) ? "bg-green-500/20 border-green-500" :
                                  // Show red for user's wrong selection
                                  userGotItWrong && isSelected ? "bg-red-500/20 border-red-500" :
                                  // Show primary for current selection (not yet answered)
                                  isSelected ? "bg-primary/20 border-primary" :
                                  "bg-muted/30 hover:bg-muted/50"
                                }`}
                                onClick={() => !hasAnswered && handleSelectAnswer(question.id, optLetter, question.answer)}
                              >
                                {opt}
                              </div>
                            )
                          })}
                        </div>
                      )}
                      
                      {/* True/False */}
                      {question.type === "true-false" && (
                        <div className="flex gap-3">
                          {["true", "false"].map((opt) => {
                            const isSelected = qAnswerState?.answer === opt
                            const isCorrectAnswer = question.answer === opt || question.answer.toLowerCase() === opt
                            const userGotItRight = hasAnswered && qAnswerState?.isCorrect === true
                            const userGotItWrong = hasAnswered && qAnswerState?.isCorrect === false
                            
                            return (
                              <div
                                key={opt}
                                className={`flex-1 p-3 rounded-lg border cursor-pointer text-center transition-all ${
                                  // Show green for correct answer (either user got it right or showAnswers is on)
                                  (userGotItRight && isSelected) || (showAnswers && isCorrectAnswer) ? "bg-green-500/20 border-green-500" :
                                  // Show red for user's wrong selection
                                  userGotItWrong && isSelected ? "bg-red-500/20 border-red-500" :
                                  // Show primary for current selection (not yet answered)
                                  isSelected ? "bg-primary/20 border-primary" :
                                  "bg-muted/30 hover:bg-muted/50"
                                }`}
                                onClick={() => !hasAnswered && handleSelectAnswer(question.id, opt, question.answer)}
                              >
                                {opt === "true" ? "True" : "False"}
                              </div>
                            )
                          })}
                        </div>
                      )}
                      
                      {/* Short Answer / Essay / Fill-blank */}
                      {(question.type === "short-answer" || question.type === "essay" || question.type === "fill-blank") && (
                        <div className={`p-3 rounded-lg border bg-muted/30 ${
                          question.type === "essay" ? "min-h-[100px]" : "min-h-[60px]"
                        }`}>
                          {showAnswers ? (
                            <div className="space-y-2">
                              <p className="text-sm text-green-400 font-medium">Model Answer:</p>
                              <p className="text-sm">{question.answer}</p>
                            </div>
                          ) : (
                            <p className="text-muted-foreground text-sm">(Write your answer here)</p>
                          )}
                        </div>
                      )}
                      
                      {/* Marks */}
                      <p className="text-xs text-muted-foreground">[{section.marks_per_question} marks]</p>
                      
                      {/* Show explanation if showAnswers is on */}
                      {showAnswers && question.explanation && (
                        <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-sm">
                          <strong>Explanation:</strong> {question.explanation}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col h-full max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between py-4 border-b shrink-0">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/exam-paper")}>
            <Icon icon="lucide:arrow-left" className="size-5" />
          </Button>
          <div>
            <h2 className="text-lg font-semibold line-clamp-1">{paper.title}</h2>
            <p className="text-xs text-muted-foreground">
              {score.correct}/{score.answered} correct • {totalQuestions} questions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Mode Toggle */}
          <div className="flex rounded-lg border p-0.5">
            <Button
              variant={displayMode === "practice" ? "default" : "ghost"}
              size="sm"
              className="h-7 px-3"
              onClick={() => setDisplayMode("practice")}
            >
              <Icon icon="lucide:layers" className="size-4 mr-1" />
              Practice
            </Button>
            <Button
              variant={displayMode === "paper" ? "default" : "ghost"}
              size="sm"
              className="h-7 px-3"
              onClick={() => setDisplayMode("paper")}
            >
              <Icon icon="lucide:file-text" className="size-4 mr-1" />
              Paper
            </Button>
          </div>
          
          {/* Show Answers (Paper mode only) */}
          {displayMode === "paper" && (
            <Button
              variant={showAnswers ? "default" : "outline"}
              size="sm"
              onClick={() => setShowAnswers(!showAnswers)}
            >
              <Icon icon={showAnswers ? "lucide:eye-off" : "lucide:eye"} className="size-4" />
            </Button>
          )}
          
          <Button variant="outline" size="sm" onClick={() => downloadPDF(false)} title="Student PDF">
            <Icon icon="lucide:file-text" className="size-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => downloadPDF(true)} title="Answer Key">
            <Icon icon="lucide:file-check" className="size-4" />
          </Button>
        </div>
      </div>

      {/* Content based on mode */}
      {displayMode === "paper" ? (
        renderPaperMode()
      ) : (
        /* Practice Mode - Question Card */
        <div 
          ref={containerRef}
          className="flex-1 flex flex-col overflow-hidden py-6"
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
                {q.options.map((opt, i) => {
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
                {!answerState?.aiScore && (
                  <>
                    {q.type === "essay" ? (
                      <textarea
                        className="w-full min-h-[200px] p-4 rounded-xl border-2 border-muted bg-muted/30 resize-none focus:border-primary focus:outline-none transition-colors"
                        placeholder="Type your answer here..."
                        value={textInputs[q.id] || ""}
                        onChange={(e) => setTextInputs(prev => ({ ...prev, [q.id]: e.target.value }))}
                        disabled={isGrading}
                      />
                    ) : (
                      <textarea
                        className="w-full min-h-[100px] p-4 rounded-xl border-2 border-muted bg-muted/30 resize-none focus:border-primary focus:outline-none transition-colors"
                        placeholder={q.type === "fill-blank" ? "Type the missing word(s)..." : "Type your short answer..."}
                        value={textInputs[q.id] || ""}
                        onChange={(e) => setTextInputs(prev => ({ ...prev, [q.id]: e.target.value }))}
                        disabled={isGrading}
                      />
                    )}
                    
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
                          answerState.aiScore >= 80 ? "text-green-400" :
                          answerState.aiScore >= 60 ? "text-yellow-400" :
                          "text-red-400"
                        }`}>
                          {answerState.aiScore}/100
                        </span>
                      </div>
                      {/* Progress bar */}
                      <div className="w-full bg-muted rounded-full h-2">
                        <div 
                          className={`h-2 rounded-full transition-all ${
                            answerState.aiScore >= 80 ? "bg-green-500" :
                            answerState.aiScore >= 60 ? "bg-yellow-500" :
                            "bg-red-500"
                          }`}
                          style={{ width: `${answerState.aiScore}%` }}
                        />
                      </div>
                    </div>

                    {/* Your Answer */}
                    <div className="p-4 rounded-xl bg-muted/30 border border-muted">
                      <p className="text-xs text-muted-foreground font-medium mb-1">Your Answer:</p>
                      <p className="text-sm">{answerState.answer}</p>
                    </div>

                    {/* AI Feedback */}
                    {answerState.aiFeedback && (
                      <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30">
                        <div className="flex items-start gap-2">
                          <Icon icon="lucide:message-circle" className="size-5 text-blue-400 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-medium text-blue-400 text-sm">AI Feedback</p>
                            <p className="text-sm mt-1">{answerState.aiFeedback}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Model Answer */}
                    <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/30">
                      <p className="font-medium text-green-400 text-sm mb-2">Model Answer:</p>
                      <p className="text-sm">{q.answer}</p>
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
      )}

      {/* Score Bar */}
      {score.answered > 0 && (
        <div className="border-t py-3 px-4 bg-muted/30 shrink-0">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Progress: {score.answered}/{totalQuestions}</span>
            <span className={score.correct / Math.max(score.answered, 1) >= 0.7 ? "text-green-400" : "text-amber-400"}>
              Score: {Math.round((score.correct / Math.max(score.answered, 1)) * 100)}%
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
            <div 
              className="h-full bg-primary transition-all" 
              style={{ width: `${(score.answered / totalQuestions) * 100}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
