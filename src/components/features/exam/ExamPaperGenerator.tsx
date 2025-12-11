import { useState, useCallback, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { GoogleGenAI } from "@google/genai"
import { getGeminiKey, getGeminiExamModel } from "@/lib/api/settings"
import { isAuthenticated } from "@/lib/api/auth"
import {
  getExamPapers,
  createExamPaper,
  deleteExamPaper,
  type ExamPaperSet as SavedExamPaper,
} from "@/lib/api/exam-paper"

// Types
interface MCQuestion {
  id: number
  type: "multiple-choice"
  question: string
  options: string[]
  answer: string
  explanation?: string
}

interface TFQuestion {
  id: number
  type: "true-false"
  question: string
  answer: boolean
  explanation?: string
}

interface FillBlankQuestion {
  id: number
  type: "fill-blank"
  question: string
  answer: string
  acceptableAnswers?: string[]
  explanation?: string
}

interface ShortAnswerQuestion {
  id: number
  type: "short-answer"
  question: string
  answer: string
  keyPoints?: string[]
}

interface EssayQuestion {
  id: number
  type: "essay"
  question: string
  answer: string
  rubric?: {
    excellent?: string
    good?: string
    satisfactory?: string
    poor?: string
  }
}

type ExamQuestion = MCQuestion | TFQuestion | FillBlankQuestion | ShortAnswerQuestion | EssayQuestion

interface ExamSection {
  id: number
  title: string
  description?: string
  marksPerQuestion: number
  questions: ExamQuestion[]
}

interface ExamPaper {
  title: string
  subject?: string
  duration: string
  totalMarks: number
  instructions: string[]
  sections: ExamSection[]
  error?: string
}

type ViewMode = "input" | "preview" | "history"

const DIFFICULTY_LEVELS = [
  { id: "easy", label: "Easy", description: "Basic recall, MCQ/TF focused" },
  { id: "medium", label: "Medium", description: "Understanding, mixed types" },
  { id: "hard", label: "Hard", description: "Application, more essays" },
  { id: "insane", label: "Insane", description: "Analysis & synthesis" },
] as const

const QUESTION_COUNT_OPTIONS = [10, 15, 20, 30, 40, 50] as const
const TOTAL_MARKS_OPTIONS = [50, 100, 150, 200] as const

import examPaperPrompt from "@/prompts/exam-paper-generator.md?raw"

export function ExamPaperGenerator() {
  const navigate = useNavigate()
  const [inputText, setInputText] = useState("")
  const [examPaper, setExamPaper] = useState<ExamPaper | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>("input")
  const [questionCount, setQuestionCount] = useState<number>(20)
  const [totalMarks, setTotalMarks] = useState<number>(100)
  const [difficulty, setDifficulty] = useState<string>("medium")
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null)
  const [showAnswers, setShowAnswers] = useState(false)

  // History state
  const [savedPapers, setSavedPapers] = useState<SavedExamPaper[]>([])
  const [isLoadingPapers, setIsLoadingPapers] = useState(false)

  // Load saved exam papers
  const loadSavedPapers = useCallback(async () => {
    if (!isAuthenticated()) return

    setIsLoadingPapers(true)
    try {
      const response = await getExamPapers(50, 0)
      setSavedPapers(response.papers || [])
    } catch (error) {
      console.error("Failed to load saved papers:", error)
    } finally {
      setIsLoadingPapers(false)
    }
  }, [])

  // Load saved papers on mount if authenticated
  useEffect(() => {
    if (isAuthenticated()) {
      loadSavedPapers()
    }
  }, [loadSavedPapers])

  // Navigate to exam paper viewer
  const openExamPaper = (paperId: string) => {
    navigate(`/exam-paper/${paperId}`)
  }

  // Delete a saved exam paper
  const handleDeletePaper = async (paperId: string) => {
    if (!confirm("確定要刪除這份考卷嗎？")) return

    try {
      await deleteExamPaper(paperId)
      setSavedPapers((prev) => prev.filter((p) => p.id !== paperId))
      toast.success("Exam paper deleted")
    } catch (error) {
      toast.error("Failed to delete", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    }
  }

  // File upload handler
  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
      const text = await file.text()
      setInputText(text)
      setPdfFile(null)
      toast.success("File loaded")
    } else if (file.type === "application/pdf") {
      const maxSize = 50 * 1024 * 1024
      if (file.size > maxSize) {
        toast.error("PDF too large", { description: "Maximum file size is 50 MB" })
        e.target.value = ""
        return
      }

      toast.info("Processing PDF...", { description: "This may take a moment" })
      
      try {
        const reader = new FileReader()
        reader.onload = (event) => {
          const base64 = event.target?.result as string
          const base64Data = base64.split(",")[1]
          setPdfFile({ name: file.name, base64: base64Data })
          setInputText("")
          toast.success("PDF loaded", { description: file.name })
        }
        reader.onerror = () => {
          toast.error("Failed to read PDF", { description: "Please try again" })
        }
        reader.readAsDataURL(file)
      } catch (error) {
        toast.error("Failed to process PDF", { 
          description: error instanceof Error ? error.message : "Unknown error" 
        })
      }
    } else {
      toast.error("Unsupported file type", { description: "Please upload TXT, MD, or PDF files" })
    }
    
    e.target.value = ""
  }, [])

  // Generate exam paper
  const generateExamPaper = async () => {
    if (!inputText.trim() && !pdfFile) {
      toast.warning("Please provide some content")
      return
    }

    let geminiApiKey: string | null = null
    try {
      geminiApiKey = await getGeminiKey()
    } catch {
      toast.error("Gemini API key not configured", {
        description: "Please ask admin to set up Gemini API key in Settings"
      })
      return
    }

    setIsLoading(true)
    setExamPaper(null)
    setViewMode("input")
    setShowAnswers(false)

    try {
      const difficultyLabel = DIFFICULTY_LEVELS.find(d => d.id === difficulty)?.label || "Medium"
      const settingsText = `SETTINGS:\n- Number of questions: ${questionCount}\n- Total marks: ${totalMarks}\n- Difficulty: ${difficultyLabel}`
      
      let geminiModel = "gemini-2.0-flash"
      try {
        geminiModel = await getGeminiExamModel()
      } catch {
        console.warn("Failed to get Gemini model, using default")
      }
      
      const ai = new GoogleGenAI({ apiKey: geminiApiKey })
      
      let contents
      if (pdfFile) {
        contents = [
          {
            role: "user",
            parts: [
              { text: `${examPaperPrompt}\n\n${settingsText}\n\nGenerate an exam paper from the following PDF document.` },
              {
                inlineData: {
                  mimeType: "application/pdf",
                  data: pdfFile.base64,
                },
              },
            ],
          },
        ]
      } else {
        contents = [
          {
            role: "user",
            parts: [
              { text: `${examPaperPrompt}\n\n${settingsText}\n\nCONTENT:\n${inputText}` },
            ],
          },
        ]
      }
      
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents,
      })
      
      let content = response.text || ""

      if (!content) {
        toast.error("No response from API")
        return
      }

      // Parse JSON
      try {
        content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
        const parsed = JSON.parse(content) as ExamPaper

        if (parsed.error) {
          toast.error("Cannot generate exam paper", { description: parsed.error })
          return
        }

        if (!parsed.sections || parsed.sections.length === 0) {
          toast.error("No questions generated", { description: "Try providing more detailed content." })
          return
        }

        // Count total questions
        const totalQuestions = parsed.sections.reduce((acc, s) => acc + s.questions.length, 0)
        
        setExamPaper(parsed)
        setViewMode("preview")
        toast.success(`Generated exam paper with ${totalQuestions} questions!`)

        // Auto-save if authenticated
        if (isAuthenticated()) {
          const difficultyLabel = DIFFICULTY_LEVELS.find((d) => d.id === difficulty)?.label || "Medium"
          try {
            await createExamPaper({
              title: parsed.title,
              subject: parsed.subject,
              duration: parsed.duration,
              total_marks: parsed.totalMarks,
              difficulty: difficultyLabel,
              source_type: pdfFile ? "pdf" : "text",
              source_name: pdfFile?.name,
              sections: parsed.sections.map((section) => ({
                title: section.title,
                description: section.description,
                marks_per_question: section.marksPerQuestion,
                questions: section.questions.map((q) => ({
                  type: q.type,
                  question: q.question,
                  options: q.type === "multiple-choice" ? (q as MCQuestion).options : undefined,
                  answer: q.type === "true-false" ? String((q as TFQuestion).answer) : (q as MCQuestion | FillBlankQuestion | ShortAnswerQuestion | EssayQuestion).answer,
                  explanation: "explanation" in q ? q.explanation : undefined,
                  key_points: q.type === "short-answer" ? (q as ShortAnswerQuestion).keyPoints : undefined,
                  rubric: q.type === "essay" ? (q as EssayQuestion).rubric : undefined,
                })),
              })),
            })
            toast.success("Exam paper auto-saved!")
            loadSavedPapers()
          } catch (saveError) {
            console.error("Auto-save failed:", saveError)
          }
        }
      } catch {
        toast.error("Failed to parse response", { description: "The AI response was not in the expected format." })
      }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect",
      })
    } finally {
      setIsLoading(false)
    }
  }

  // Download as PDF (using browser print)
  const downloadPDF = useCallback(() => {
    if (!examPaper) return
    
    // Create a new window with print-friendly content
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("Please allow popups to download PDF")
      return
    }

    const questionsHtml = examPaper.sections.map(section => {
      const sectionQuestions = section.questions.map((q, idx) => {
        let questionHtml = `<div class="question"><strong>${idx + 1}.</strong> ${q.question}`
        
        if (q.type === "multiple-choice") {
          const mcq = q as MCQuestion
          questionHtml += `<div class="options">${mcq.options.map(opt => `<div class="option">${opt}</div>`).join("")}</div>`
        }
        
        if (showAnswers) {
          let answerText = ""
          if (q.type === "multiple-choice") answerText = `Answer: ${(q as MCQuestion).answer}`
          else if (q.type === "true-false") answerText = `Answer: ${(q as TFQuestion).answer ? "True" : "False"}`
          else if (q.type === "fill-blank") answerText = `Answer: ${(q as FillBlankQuestion).answer}`
          else if (q.type === "short-answer") answerText = `Answer: ${(q as ShortAnswerQuestion).answer}`
          else if (q.type === "essay") answerText = `Model Answer: ${(q as EssayQuestion).answer}`
          
          questionHtml += `<div class="answer">${answerText}</div>`
        }
        
        questionHtml += "</div>"
        return questionHtml
      }).join("")

      return `
        <div class="section">
          <h2>${section.title}</h2>
          ${section.description ? `<p class="section-desc">${section.description}</p>` : ""}
          <p class="marks-info">(${section.marksPerQuestion} marks each)</p>
          ${sectionQuestions}
        </div>
      `
    }).join("")

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${examPaper.title}</title>
        <style>
          body { font-family: "Times New Roman", serif; max-width: 800px; margin: 0 auto; padding: 40px 20px; line-height: 1.6; }
          h1 { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .meta { text-align: center; margin-bottom: 30px; }
          .instructions { background: #f5f5f5; padding: 15px; margin-bottom: 30px; border-left: 4px solid #333; }
          .instructions h3 { margin-top: 0; }
          .instructions ul { margin-bottom: 0; }
          .section { margin-bottom: 30px; page-break-inside: avoid; }
          .section h2 { border-bottom: 1px solid #ccc; padding-bottom: 5px; }
          .section-desc { font-style: italic; color: #666; }
          .marks-info { font-size: 0.9em; color: #666; }
          .question { margin: 15px 0; padding: 10px 0; border-bottom: 1px dotted #ddd; }
          .options { margin-left: 20px; margin-top: 10px; }
          .option { margin: 5px 0; }
          .answer { margin-top: 10px; padding: 10px; background: #e8f5e9; border-left: 3px solid #4caf50; font-size: 0.9em; }
          @media print {
            body { padding: 0; }
            .section { page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <h1>${examPaper.title}</h1>
        <div class="meta">
          ${examPaper.subject ? `<p><strong>Subject:</strong> ${examPaper.subject}</p>` : ""}
          <p><strong>Duration:</strong> ${examPaper.duration} | <strong>Total Marks:</strong> ${examPaper.totalMarks}</p>
        </div>
        <div class="instructions">
          <h3>Instructions:</h3>
          <ul>
            ${examPaper.instructions.map(i => `<li>${i}</li>`).join("")}
          </ul>
        </div>
        ${questionsHtml}
      </body>
      </html>
    `

    printWindow.document.write(html)
    printWindow.document.close()
    
    // Wait for content to load then print
    printWindow.onload = () => {
      printWindow.print()
    }
    
    toast.success("Print dialog opened", { description: "Save as PDF in print options" })
  }, [examPaper, showAnswers])

  // Render question based on type
  const renderQuestion = (q: ExamQuestion, idx: number, sectionMarks: number) => {
    return (
      <div key={q.id} className="py-4 border-b last:border-b-0">
        <div className="flex items-start gap-3">
          <span className="shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center text-sm font-medium">
            {idx + 1}
          </span>
          <div className="flex-1 space-y-3">
            <p className="font-medium">{q.question}</p>
            
            {/* MCQ Options */}
            {q.type === "multiple-choice" && (
              <div className="grid gap-2 ml-2">
                {(q as MCQuestion).options.map((opt, i) => (
                  <div 
                    key={i} 
                    className={`p-2 rounded border ${showAnswers && opt.startsWith((q as MCQuestion).answer) ? "bg-green-500/20 border-green-500" : "bg-muted/50"}`}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            )}
            
            {/* True/False */}
            {q.type === "true-false" && (
              <div className="flex gap-4 ml-2">
                <div className={`px-4 py-2 rounded border ${showAnswers && (q as TFQuestion).answer ? "bg-green-500/20 border-green-500" : "bg-muted/50"}`}>
                  True
                </div>
                <div className={`px-4 py-2 rounded border ${showAnswers && !(q as TFQuestion).answer ? "bg-green-500/20 border-green-500" : "bg-muted/50"}`}>
                  False
                </div>
              </div>
            )}
            
            {/* Fill Blank */}
            {q.type === "fill-blank" && (
              <div className="ml-2">
                {showAnswers ? (
                  <div className="p-2 rounded bg-green-500/20 border border-green-500">
                    <strong>Answer:</strong> {(q as FillBlankQuestion).answer}
                  </div>
                ) : (
                  <div className="border-b-2 border-dashed w-48 py-2 text-muted-foreground">
                    (Your answer)
                  </div>
                )}
              </div>
            )}
            
            {/* Short Answer */}
            {q.type === "short-answer" && (
              <div className="ml-2">
                {showAnswers ? (
                  <div className="p-3 rounded bg-green-500/20 border border-green-500 space-y-2">
                    <p><strong>Answer:</strong> {(q as ShortAnswerQuestion).answer}</p>
                    {(q as ShortAnswerQuestion).keyPoints && (
                      <div className="text-sm text-muted-foreground">
                        <strong>Key Points:</strong> {(q as ShortAnswerQuestion).keyPoints?.join(", ")}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border rounded p-3 min-h-[80px] bg-muted/30 text-muted-foreground">
                    (Write your answer here)
                  </div>
                )}
              </div>
            )}
            
            {/* Essay */}
            {q.type === "essay" && (
              <div className="ml-2">
                {showAnswers ? (
                  <div className="p-3 rounded bg-green-500/20 border border-green-500 space-y-3">
                    <p><strong>Model Answer:</strong> {(q as EssayQuestion).answer}</p>
                    {(q as EssayQuestion).rubric && (
                      <div className="text-sm space-y-1 border-t pt-2 mt-2">
                        <p className="font-medium">Marking Rubric:</p>
                        {Object.entries((q as EssayQuestion).rubric || {}).map(([level, desc]) => (
                          <p key={level} className="text-muted-foreground">
                            <span className="capitalize font-medium">{level}:</span> {desc}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border rounded p-3 min-h-[120px] bg-muted/30 text-muted-foreground">
                    (Write your essay here)
                  </div>
                )}
              </div>
            )}
            
            {/* Show explanation if answers shown */}
            {showAnswers && "explanation" in q && q.explanation && (
              <div className="ml-2 p-2 rounded bg-blue-500/10 border border-blue-500/30 text-sm">
                <strong>Explanation:</strong> {q.explanation}
              </div>
            )}
            
            {/* Marks indicator */}
            <div className="text-xs text-muted-foreground ml-2">
              [{sectionMarks} marks]
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 h-full">
      {viewMode === "input" ? (
        /* Input Screen */
        <div className="flex-1 flex flex-col items-center justify-center gap-6 py-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-semibold">Generate Exam Papers</h2>
            <p className="text-muted-foreground">Upload your lecture notes or study materials to create a professional exam paper</p>
          </div>

          {/* History Button - Show if authenticated and has saved papers */}
          {isAuthenticated() && savedPapers.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setViewMode("history")}
              className="mb-2"
            >
              <Icon icon="lucide:history" className="mr-2 size-4" />
              View Saved Papers ({savedPapers.length})
            </Button>
          )}

          <div className="w-full max-w-xl px-4">
            {/* Upload Card */}
            <div className="mb-4">
              <label className="relative flex flex-col items-center justify-center gap-3 p-6 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-all group">
                <Icon icon="lucide:upload" className="size-8 text-muted-foreground group-hover:text-primary transition-colors" />
                <div className="text-center">
                  <p className="font-medium">Upload your notes</p>
                  <p className="text-sm text-muted-foreground">TXT, MD, or PDF files (max 50MB)</p>
                </div>
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              
              {/* Show loaded PDF */}
              {pdfFile && (
                <div className="mt-3 flex items-center gap-2 p-3 rounded-lg bg-primary/10 border border-primary/20">
                  <Icon icon="lucide:file-text" className="size-5 text-primary" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{pdfFile.name}</p>
                    <p className="text-xs text-muted-foreground">PDF loaded</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    onClick={() => setPdfFile(null)}
                  >
                    <Icon icon="lucide:x" className="size-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Text Input */}
            {!pdfFile && (
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Or type / paste your notes here..."
                className="w-full min-h-[150px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mb-4"
              />
            )}

            {/* Settings */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              {/* Question Count */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Questions</label>
                <Select value={String(questionCount)} onValueChange={(v) => setQuestionCount(Number(v))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUESTION_COUNT_OPTIONS.map((count) => (
                      <SelectItem key={count} value={String(count)}>{count} questions</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Total Marks */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Total Marks</label>
                <Select value={String(totalMarks)} onValueChange={(v) => setTotalMarks(Number(v))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TOTAL_MARKS_OPTIONS.map((marks) => (
                      <SelectItem key={marks} value={String(marks)}>{marks} marks</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Difficulty */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Difficulty</label>
                <Select value={difficulty} onValueChange={setDifficulty}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIFFICULTY_LEVELS.map((level) => (
                      <SelectItem key={level.id} value={level.id}>{level.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Generate Button */}
            <Button 
              onClick={generateExamPaper} 
              disabled={isLoading || (!inputText.trim() && !pdfFile)}
              className="w-full"
              size="lg"
            >
              {isLoading ? (
                <>
                  <Spinner className="mr-2" />
                  Generating Exam Paper...
                </>
              ) : (
                <>
                  <Icon icon="lucide:file-question" className="mr-2 size-4" />
                  Generate Exam Paper
                </>
              )}
            </Button>

            {inputText.trim() && !pdfFile && (
              <p className="text-xs text-muted-foreground text-center mt-2">
                {inputText.length} characters
              </p>
            )}
          </div>
        </div>
      ) : viewMode === "history" ? (
        /* History View */
        <div className="flex-1 flex flex-col gap-4 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={() => setViewMode("input")}>
                <Icon icon="lucide:arrow-left" className="size-5" />
              </Button>
              <h2 className="text-xl font-semibold">Saved Exam Papers</h2>
            </div>
            <Button variant="outline" size="sm" onClick={loadSavedPapers} disabled={isLoadingPapers}>
              <Icon icon="lucide:refresh-cw" className={`size-4 mr-2 ${isLoadingPapers ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>

          {isLoadingPapers ? (
            <div className="flex-1 flex items-center justify-center">
              <Spinner className="size-8" />
            </div>
          ) : savedPapers.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground">
              <Icon icon="lucide:folder-open" className="size-16 opacity-50" />
              <p>No saved exam papers yet</p>
              <Button variant="outline" onClick={() => setViewMode("input")}>
                Create your first exam paper
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {savedPapers.map((paper) => (
                <div
                  key={paper.id}
                  className="group relative rounded-xl border bg-card p-4 hover:border-primary/50 hover:shadow-md transition-all cursor-pointer"
                  onClick={() => openExamPaper(paper.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{paper.title}</h3>
                      <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                        <span>{paper.total_questions} questions</span>
                        <span>•</span>
                        <span>{paper.total_marks} marks</span>
                        {paper.difficulty && (
                          <>
                            <span>•</span>
                            <span>{paper.difficulty}</span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        {new Date(paper.created_at).toLocaleDateString("zh-TW", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeletePaper(paper.id)
                      }}
                    >
                      <Icon icon="lucide:trash-2" className="size-4 text-destructive" />
                    </Button>
                  </div>
                  {paper.source_name && (
                    <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
                      <Icon icon={paper.source_type === "pdf" ? "lucide:file-text" : "lucide:file"} className="size-3" />
                      <span className="truncate">{paper.source_name}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Preview Mode */
        <div className="flex-1 flex flex-col gap-4">
          {/* Header */}
          <div className="flex items-center justify-between border-b pb-4">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={() => setViewMode("input")}>
                <Icon icon="lucide:arrow-left" className="size-5" />
              </Button>
              <div>
                <h2 className="text-xl font-semibold">{examPaper?.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {examPaper?.duration} • {examPaper?.totalMarks} marks
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={showAnswers ? "default" : "outline"}
                size="sm"
                onClick={() => setShowAnswers(!showAnswers)}
              >
                <Icon icon={showAnswers ? "lucide:eye-off" : "lucide:eye"} className="mr-2 size-4" />
                {showAnswers ? "Hide Answers" : "Show Answers"}
              </Button>
              <Button variant="outline" size="sm" onClick={downloadPDF}>
                <Icon icon="lucide:download" className="mr-2 size-4" />
                Download PDF
              </Button>
              {isAuthenticated() && savedPapers.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => setViewMode("history")}>
                  <Icon icon="lucide:history" className="mr-2 size-4" />
                  History
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setViewMode("input")}>
                <Icon icon="lucide:plus" className="mr-2 size-4" />
                New
              </Button>
            </div>
          </div>

          {/* Instructions */}
          {examPaper?.instructions && examPaper.instructions.length > 0 && (
            <div className="p-4 rounded-lg bg-muted/50 border">
              <h3 className="font-medium mb-2">Instructions:</h3>
              <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
                {examPaper.instructions.map((inst, i) => (
                  <li key={i}>{inst}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Sections */}
          <div className="flex-1 overflow-y-auto space-y-6 pb-8">
            {examPaper?.sections.map((section) => (
              <div key={section.id} className="rounded-xl border bg-card">
                <div className="p-4 border-b bg-muted/30">
                  <h3 className="font-semibold">{section.title}</h3>
                  {section.description && (
                    <p className="text-sm text-muted-foreground mt-1">{section.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">
                    {section.questions.length} questions • {section.marksPerQuestion} marks each
                  </p>
                </div>
                <div className="p-4">
                  {section.questions.map((q, idx) => renderQuestion(q, idx, section.marksPerQuestion))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
