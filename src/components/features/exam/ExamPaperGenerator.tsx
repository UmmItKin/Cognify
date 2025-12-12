import { useState, useCallback, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { GoogleGenAI } from "@google/genai"
import { getGeminiKey, getGeminiExamModel } from "@/lib/api/settings"
import { isAuthenticated } from "@/lib/api/auth"
import {
  getExamPapers,
  getExamPaper,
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
  hint?: string
}

interface TFQuestion {
  id: number
  type: "true-false"
  question: string
  answer: boolean
  explanation?: string
  hint?: string
}

interface FillBlankQuestion {
  id: number
  type: "fill-blank"
  question: string
  answer: string
  acceptableAnswers?: string[]
  explanation?: string
  hint?: string
}

interface ShortAnswerQuestion {
  id: number
  type: "short-answer"
  question: string
  answer: string
  keyPoints?: string[]
  hint?: string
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
  hint?: string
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

const QUESTION_TYPE_OPTIONS = [
  { id: "multiple-choice", label: "Multiple Choice Questions" },
  { id: "true-false", label: "True or False" },
  { id: "fill-blank", label: "Fill in the Blanks" },
  { id: "short-answer", label: "Short Answer Questions" },
  { id: "essay", label: "Essay Questions" },
  { id: "practical", label: "Practical Questions" },
] as const

type QuestionTypeId = (typeof QUESTION_TYPE_OPTIONS)[number]["id"]

type GenerationProgress = {
  stage: string
  detail?: string
  generatedQuestions: number
  targetQuestions: number
}

import examPaperPrompt from "@/prompts/exam-paper-generator.md?raw"

export function ExamPaperGenerator() {
  const navigate = useNavigate()
  const [inputText, setInputText] = useState("")
  const [mockPaperText, setMockPaperText] = useState("")
  const [customFocusAreas, setCustomFocusAreas] = useState("")
  const [examPaper, setExamPaper] = useState<ExamPaper | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [generationProgress, setGenerationProgress] = useState<GenerationProgress>({
    stage: "Preparing...",
    detail: undefined,
    generatedQuestions: 0,
    targetQuestions: 20,
  })
  const [loadingStartedAt, setLoadingStartedAt] = useState<number | null>(null)
  const [loadingNow, setLoadingNow] = useState<number>(() => Date.now())
  const [progressLog, setProgressLog] = useState<Array<{ at: number; message: string }>>([])
  const [viewMode, setViewMode] = useState<ViewMode>("input")
  const [questionCount, setQuestionCount] = useState<number>(20)
  const [totalMarks, setTotalMarks] = useState<number>(100)
  const [difficulty, setDifficulty] = useState<string>("medium")
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<QuestionTypeId[]>([])
  // Store selected PDF files only. Convert to base64 ONLY when generating.
  const [pdfFiles, setPdfFiles] = useState<File[]>([])
  const [mockPdfFiles, setMockPdfFiles] = useState<File[]>([])
  const [showAnswers, setShowAnswers] = useState(false)
  
  // Practice mode state
  const [previewStyle, setPreviewStyle] = useState<"paper" | "practice">("paper")
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({})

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

  useEffect(() => {
    if (!isLoading) {
      setLoadingStartedAt(null)
      return
    }
    setLoadingStartedAt(Date.now())
    setLoadingNow(Date.now())
    const id = window.setInterval(() => setLoadingNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [isLoading])

  const appendLog = useCallback((message: string) => {
    const trimmed = message.trim()
    if (!trimmed) return
    setProgressLog((prev) => {
      // Avoid spamming identical consecutive lines
      if (prev.length > 0 && prev[prev.length - 1]?.message === trimmed) return prev
      return [...prev.slice(-30), { at: Date.now(), message: trimmed }]
    })
  }, [])

  const formatMmSs = (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds))
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
  }

  // Navigate to exam paper viewer
  const openExamPaper = async (paperId: string) => {
    try {
      // Prefetch to avoid a "full reload" feel (viewer can render immediately)
      const fullPaper = await getExamPaper(paperId)
      navigate(`/exam-paper/${paperId}`, { state: { prefetchedPaper: fullPaper } })
    } catch {
      // Fallback: still navigate; viewer will fetch
      navigate(`/exam-paper/${paperId}`)
    }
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
    const files = e.target.files
    if (!files || files.length === 0) return

    const file = files[0]

    // Handle text files (single file only)
    if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
      const text = await file.text()
      setInputText(text)
      setPdfFiles([])
      toast.success("File loaded")
      e.target.value = ""
      return
    }

    // Handle PDF files (can upload multiple)
    const pdfFilesArray = Array.from(files).filter(f => f.type === "application/pdf")
    
    if (pdfFilesArray.length === 0) {
      toast.error("Unsupported file type", { description: "Please upload PDF, TXT, or MD files" })
      e.target.value = ""
      return
    }

    const maxSize = 50 * 1024 * 1024
    const oversizedFiles = pdfFilesArray.filter(f => f.size > maxSize)
    if (oversizedFiles.length > 0) {
      toast.error("PDF too large", { description: `Maximum file size is 50 MB per file` })
      e.target.value = ""
      return
    }

    // IMPORTANT: Do not process/read PDFs on upload.
    // Only select them here, then convert to base64 on Generate.
    setPdfFiles(pdfFilesArray)
    setInputText("")
    toast.success(`${pdfFilesArray.length} PDF file(s) selected`, {
      description: pdfFilesArray.map((f) => f.name).join(", "),
    })

    e.target.value = ""
  }, [])

  // Mock paper upload handler (optional reference)
  const handleMockPaperUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const file = files[0]

    // Handle text files (single file only)
    if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
      const text = await file.text()
      setMockPaperText(text)
      setMockPdfFiles([])
      toast.success("Mock paper loaded")
      e.target.value = ""
      return
    }

    // Handle PDF files (can upload multiple)
    const pdfFilesArray = Array.from(files).filter((f) => f.type === "application/pdf")

    if (pdfFilesArray.length === 0) {
      toast.error("Unsupported file type", { description: "Please upload PDF, TXT, or MD files" })
      e.target.value = ""
      return
    }

    const maxSize = 50 * 1024 * 1024
    const oversizedFiles = pdfFilesArray.filter((f) => f.size > maxSize)
    if (oversizedFiles.length > 0) {
      toast.error("PDF too large", { description: `Maximum file size is 50 MB per file` })
      e.target.value = ""
      return
    }

    // IMPORTANT: Do not process/read PDFs on upload.
    // Only select them here, then convert to base64 on Generate.
    setMockPdfFiles(pdfFilesArray)
    setMockPaperText("")
    toast.success(`${pdfFilesArray.length} mock PDF file(s) selected`, {
      description: pdfFilesArray.map((f) => f.name).join(", "),
    })

    e.target.value = ""
  }, [])

  // Generate exam paper
  const generateExamPaper = async () => {
    if (!inputText.trim() && pdfFiles.length === 0) {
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
    setGenerationProgress({
      stage: "Preparing request...",
      detail: undefined,
      generatedQuestions: 0,
      targetQuestions: questionCount,
    })
    setProgressLog([])
    appendLog(`Target: ${questionCount} questions`)
    setExamPaper(null)
    setViewMode("input")
    setShowAnswers(false)

    try {
      const truncateForPrompt = (text: string, maxChars: number) => {
        if (text.length <= maxChars) return text
        return `${text.slice(0, maxChars)}\n\n[TRUNCATED: ${text.length - maxChars} characters omitted]`
      }

      const readPdfAsBase64 = (file: File) =>
        new Promise<{ name: string; base64: string }>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = (event) => {
            const base64 = event.target?.result as string
            const base64Data = base64.split(",")[1]
            resolve({ name: file.name, base64: base64Data })
          }
          reader.onerror = () => reject(new Error(`Failed to read ${file.name}`))
          reader.readAsDataURL(file)
        })

      const difficultyLabel = DIFFICULTY_LEVELS.find(d => d.id === difficulty)?.label || "Medium"

      const effectiveQuestionTypes: QuestionTypeId[] = selectedQuestionTypes.length
        ? selectedQuestionTypes
        : (QUESTION_TYPE_OPTIONS.map((t) => t.id) as QuestionTypeId[])

      const practicalEnabled = effectiveQuestionTypes.includes("practical")

      let allowedJsonTypes = effectiveQuestionTypes.filter((t) => t !== "practical")
      if (practicalEnabled && allowedJsonTypes.length === 0) {
        // Practical questions must still map to existing JSON types.
        allowedJsonTypes = ["short-answer", "essay"]
      }

      const questionTypesText = selectedQuestionTypes.length
        ? `\n\nQUESTION TYPES (USER SELECTED, MUST FOLLOW):\n- ONLY use these JSON types: ${allowedJsonTypes.join(", ")}\n- Do NOT include any other question types.\n${practicalEnabled ? "- Practical Questions: include hands-on, applied tasks. Implement them as type: short-answer or essay, and prefix the question text with 'Practical:'" : ""}`
        : `\n\nQUESTION TYPES (DEFAULT):\n- Use a balanced mix of: multiple-choice, true-false, fill-blank, short-answer, essay.\n- Practical Questions (style): include some hands-on, applied tasks. Implement them as type: short-answer or essay, and prefix the question text with 'Practical:'`

      const settingsText = `SETTINGS (MUST FOLLOW EXACTLY):
- Number of questions: ${questionCount} (YOU MUST GENERATE EXACTLY ${questionCount} QUESTIONS TOTAL)
- Total marks: ${totalMarks}
- Difficulty: ${difficultyLabel}

IMPORTANT: Count all questions across all sections. The total MUST be exactly ${questionCount}.`
      
      const hasMockPaper = Boolean(mockPaperText.trim() || mockPdfFiles.length > 0)
      const hasSourcePdfs = pdfFiles.length > 0

      const focusAreasText = customFocusAreas.trim()
        ? `\n\nCUSTOM FOCUS AREAS (SECOND PRIORITY, AFTER MOCK TEMPLATE):\n${customFocusAreas}\n\nApply these focus areas within the mock paper's structure and question types. If focus areas conflict with the mock format, keep the mock format but choose topics that match the focus areas.`
        : ""

      const mockPaperGuidance = hasMockPaper
        ? `\n\nPRIORITY ORDER (MUST FOLLOW):\n1) MOCK PAPER (PRIMARY TEMPLATE)\n2) CUSTOM FOCUS AREAS\n3) SOURCE CONTENT (LECTURE NOTES / MATERIALS)\n\nMOCK PAPER RULES (MUST FOLLOW STRICTLY):\n- Match the mock paper's overall structure, sectioning, and ordering.\n- Match the mock paper's question type mix (e.g., long questions, MCQ, TF, short answer, essay).\n- Match marks-per-question patterns as closely as possible while respecting the chosen Total marks setting.\n- Match tone, phrasing style, and difficulty cues.\n- DO NOT copy any exact questions, options, answers, or wording. Create NEW questions that are clearly different.\n\nSOURCE CONTENT RULES:\n- Use source content to decide WHAT the questions are about (concepts, facts, skills).\n- If mock paper includes a question style that the source content cannot support, create a closely-related question using the nearest relevant concept from the source content.`
        : `\n\nPRIORITY ORDER (MUST FOLLOW):\n1) CUSTOM FOCUS AREAS\n2) SOURCE CONTENT (LECTURE NOTES / MATERIALS)\n\nGenerate the exam based on the provided source content.`
      let geminiModel = "gemini-2.0-flash"
      try {
        geminiModel = await getGeminiExamModel()
      } catch {
        console.warn("Failed to get Gemini model, using default")
      }
      
      const ai = new GoogleGenAI({ apiKey: geminiApiKey })
      
      const questionCountReminder = `\n\nREMINDER: You MUST generate EXACTLY ${questionCount} questions total. Count them before outputting!`
      
      const baseText = `${examPaperPrompt}\n\n${settingsText}${mockPaperGuidance}${focusAreasText}${questionTypesText}${questionCountReminder}`

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [{ text: baseText }]

      // Mock paper reference (PRIMARY TEMPLATE)
      if (mockPaperText.trim()) {
        const trimmedMock = truncateForPrompt(mockPaperText.trim(), 30000)
        parts.push({ text: `\n\nMOCK PAPER (PRIMARY TEMPLATE, DO NOT COPY):\n${trimmedMock}` })
      }

      if (mockPdfFiles.length > 0) {
        toast.info(`Processing ${mockPdfFiles.length} mock PDF file(s)...`, { description: "This may take a moment" })
        appendLog(`Processing ${mockPdfFiles.length} mock PDF file(s)...`)
        parts.push({ text: `\n\nMOCK PAPER PDF(s) (PRIMARY TEMPLATE, DO NOT COPY): ${mockPdfFiles.length} PDF file(s) follow.` })

        for (let i = 0; i < mockPdfFiles.length; i++) {
          const file = mockPdfFiles[i]
          setGenerationProgress((p) => ({
            ...p,
            stage: "Processing mock paper PDFs...",
            detail: `${i + 1}/${mockPdfFiles.length}: ${file.name}`,
          }))
          appendLog(`Mock PDF ${i + 1}/${mockPdfFiles.length}: ${file.name}`)
          const pdf = await readPdfAsBase64(file)
          parts.push({ text: `MOCK PDF: ${pdf.name}` })
          parts.push({ inlineData: { mimeType: "application/pdf", data: pdf.base64 } })
        }
      }

      // Source content (LECTURE NOTES / MATERIALS)
      if (hasSourcePdfs) {
        toast.info(`Processing ${pdfFiles.length} PDF file(s)...`, { description: "This may take a moment" })
        appendLog(`Processing ${pdfFiles.length} source PDF file(s)...`)
        parts.push({ text: `\n\nSOURCE DOCUMENTS (USE FOR CONTENT): ${pdfFiles.length} PDF file(s) follow.` })

        for (let i = 0; i < pdfFiles.length; i++) {
          const file = pdfFiles[i]
          setGenerationProgress((p) => ({
            ...p,
            stage: "Processing source PDFs...",
            detail: `${i + 1}/${pdfFiles.length}: ${file.name}`,
          }))
          appendLog(`Source PDF ${i + 1}/${pdfFiles.length}: ${file.name}`)
          const pdf = await readPdfAsBase64(file)
          parts.push({ text: `SOURCE PDF: ${pdf.name}` })
          parts.push({ inlineData: { mimeType: "application/pdf", data: pdf.base64 } })
        }
      } else {
        const trimmedSource = truncateForPrompt(inputText.trim(), 40000)
        parts.push({ text: `\n\nSOURCE CONTENT (USE FOR CONTENT):\n${trimmedSource}` })
      }

      const contents = [{ role: "user", parts }]

      setGenerationProgress((p) => ({
        ...p,
        stage: "Generating exam paper...",
        detail: "Waiting for Gemini response",
      }))
      appendLog("Waiting for Gemini response...")
      
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents,
      })
      
      let content = response.text || ""

      setGenerationProgress((p) => ({
        ...p,
        stage: "Parsing response...",
        detail: undefined,
      }))
      appendLog("Parsing response...")

      if (!content) {
        toast.error("No response from API")
        return
      }

      // Parse JSON
      try {
        content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
        let parsed = JSON.parse(content) as ExamPaper

        if (parsed.error) {
          toast.error("Cannot generate exam paper", { description: parsed.error })
          return
        }

        if (!parsed.sections || parsed.sections.length === 0) {
          toast.error("No questions generated", { description: "Try providing more detailed content." })
          return
        }

        // Count total questions
        let totalQuestions = parsed.sections.reduce((acc, s) => acc + s.questions.length, 0)

        setGenerationProgress((p) => ({
          ...p,
          stage: "Generated initial questions",
          detail: `${totalQuestions}/${questionCount} questions`,
          generatedQuestions: totalQuestions,
          targetQuestions: questionCount,
        }))
        appendLog(`Generated ${totalQuestions}/${questionCount} questions`)
        
        // If not enough questions, try to generate more
        const maxRetries = 3
        let retryCount = 0
        
        while (totalQuestions < questionCount && retryCount < maxRetries) {
          retryCount++
          const needed = questionCount - totalQuestions
          const supplementMsg = `Generated ${totalQuestions}/${questionCount} questions, generating ${needed} more...`
          toast.info(supplementMsg)
          appendLog(supplementMsg)

          setGenerationProgress((p) => ({
            ...p,
            stage: `Generating more questions (attempt ${retryCount}/${maxRetries})...`,
            detail: `Need ${needed} more questions`,
            generatedQuestions: totalQuestions,
            targetQuestions: questionCount,
          }))
          appendLog(`Generating more questions (attempt ${retryCount}/${maxRetries})...`)
          
          const effectiveQuestionTypes: QuestionTypeId[] = selectedQuestionTypes.length
            ? selectedQuestionTypes
            : (QUESTION_TYPE_OPTIONS.map((t) => t.id) as QuestionTypeId[])

          const practicalEnabled = effectiveQuestionTypes.includes("practical")
          let allowedJsonTypes = effectiveQuestionTypes.filter((t) => t !== "practical")
          if (practicalEnabled && allowedJsonTypes.length === 0) {
            allowedJsonTypes = ["short-answer", "essay"]
          }

          const supplementQuestionTypesText = selectedQuestionTypes.length
            ? `\n\nQUESTION TYPES (USER SELECTED, MUST FOLLOW):\n- ONLY use these JSON types: ${allowedJsonTypes.join(", ")}\n- Do NOT include any other question types.\n${practicalEnabled ? "- Practical Questions: include hands-on, applied tasks. Implement them as type: short-answer or essay, and prefix the question text with 'Practical:'" : ""}`
            : `\n\nQUESTION TYPES (DEFAULT):\n- Use a balanced mix of: multiple-choice, true-false, fill-blank, short-answer, essay.\n- Practical Questions (style): include some hands-on, applied tasks. Implement them as type: short-answer or essay, and prefix the question text with 'Practical:'`

          // Use a simpler prompt that returns questions directly in an array
          const supplementPrompt = `Generate exactly ${needed} MORE exam questions as a JSON array.

These new questions must match the style, question types, and structure of the existing paper that was just generated.
${hasMockPaper ? "Also follow the mock paper template rules (structure/type mix) without copying wording." : ""}
${supplementQuestionTypesText}

Topic/Content: ${pdfFiles.length > 0 ? "Based on the uploaded document(s)" : inputText.substring(0, 1000)}

Return ONLY a JSON array of question objects (no wrapper object, no markdown):
[
  {
    "id": 1,
    "type": "multiple-choice",
    "question": "Question text here?",
    "options": ["A. Option1", "B. Option2", "C. Option3", "D. Option4"],
    "answer": "A",
    "hint": "A helpful hint",
    "explanation": "Why this is correct"
  },
  {
    "id": 2,
    "type": "true-false",
    "question": "Statement here?",
    "answer": true,
    "hint": "Think about...",
    "explanation": "Explanation"
  }
]

Generate EXACTLY ${needed} questions.
Return ONLY the JSON array, nothing else.`

          try {
            const supplementResponse = await ai.models.generateContent({
              model: geminiModel,
              contents: [{ role: "user", parts: [{ text: supplementPrompt }] }],
            })
            
            let supplementContent = supplementResponse.text || ""
            supplementContent = supplementContent.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
            
            console.log("Supplement response:", supplementContent.substring(0, 200))
            
            const supplementQuestions = JSON.parse(supplementContent)
            
            if (Array.isArray(supplementQuestions) && supplementQuestions.length > 0) {
              // Add to first section (or create a new one)
              const targetSection = parsed.sections[0]
              
              for (const q of supplementQuestions) {
                if (q.question) {
                  // Assign new unique ID
                  const allIds = parsed.sections.flatMap(s => s.questions.map(sq => sq.id))
                  const maxId = Math.max(...allIds, 0)
                  q.id = maxId + 1
                  targetSection.questions.push(q)
                }
              }
              
              totalQuestions = parsed.sections.reduce((acc, s) => acc + s.questions.length, 0)
              setGenerationProgress((p) => ({
                ...p,
                stage: "Adding generated questions...",
                detail: `${totalQuestions}/${questionCount} questions`,
                generatedQuestions: totalQuestions,
                targetQuestions: questionCount,
              }))
              appendLog(`Now at ${totalQuestions}/${questionCount} questions`)
              console.log(`Added ${supplementQuestions.length} questions, total now: ${totalQuestions}`)
            }
          } catch (supplementError) {
            console.error("Failed to generate supplementary questions:", supplementError)
            appendLog("Supplement generation failed, retrying...")
            // Continue trying
          }
        }
        
        // Final count warning if still not enough
        if (totalQuestions < questionCount) {
          toast.warning(`Could only generate ${totalQuestions}/${questionCount} questions from the provided content`)
        }
        
        setExamPaper(parsed)
        setViewMode("preview")
        toast.success(`Generated exam paper with ${totalQuestions} questions!`)
        appendLog(`Generated exam paper with ${totalQuestions} questions`)

        // Auto-save if authenticated and navigate to viewer
        if (isAuthenticated()) {
          const difficultyLabel = DIFFICULTY_LEVELS.find((d) => d.id === difficulty)?.label || "Medium"
          try {
            setGenerationProgress((p) => ({
              ...p,
              stage: "Saving exam paper...",
              detail: "Saving to your account",
            }))
            appendLog("Saving exam paper...")
            const savedPaper = await createExamPaper({
              title: parsed.title,
              subject: parsed.subject,
              duration: parsed.duration,
              total_marks: parsed.totalMarks,
              difficulty: difficultyLabel,
              source_type: pdfFiles.length > 0 ? "pdf" : "text",
              source_name: pdfFiles.length > 0 ? pdfFiles.map((f) => f.name).join(", ") : undefined,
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
                  hint: "hint" in q ? q.hint : undefined,
                  key_points: q.type === "short-answer" ? (q as ShortAnswerQuestion).keyPoints : undefined,
                  rubric: q.type === "essay" ? (q as EssayQuestion).rubric : undefined,
                })),
              })),
            })
            toast.success("Exam paper auto-saved!")
            appendLog("Exam paper auto-saved")
            // Navigate to the interactive viewer
            setGenerationProgress((p) => ({
              ...p,
              stage: "Opening viewer...",
              detail: "Almost there",
            }))
            appendLog("Opening viewer...")
            navigate(`/exam-paper/${savedPaper.id}`)
          } catch (saveError) {
            console.error("Auto-save failed:", saveError)
            appendLog("Auto-save failed")
          }
        }
      } catch {
        toast.error("Failed to parse response", { description: "The AI response was not in the expected format." })
        appendLog("Failed to parse response")
      }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect",
      })
      appendLog("Connection error")
    } finally {
      setIsLoading(false)
    }
  }

  // Download as professional PDF (using browser print)
  const downloadPDF = useCallback((includeAnswers: boolean) => {
    if (!examPaper) return
    
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("Please allow popups to download PDF")
      return
    }

    // Generate questions HTML with answer spaces
    const questionsHtml = examPaper.sections.map((section, sIdx) => {
      const sectionLetter = String.fromCharCode(65 + sIdx)
      const totalSectionMarks = section.questions.length * section.marksPerQuestion
      
      const sectionQuestions = section.questions.map((q, idx) => {
        const qNum = idx + 1
        let questionHtml = `
          <div class="question">
            <div class="q-header">
              <span class="q-num">${qNum}.</span>
              <span class="q-text">${q.question}</span>
              <span class="q-marks">(${section.marksPerQuestion} marks)</span>
            </div>
        `
        
        // MCQ Options
        if (q.type === "multiple-choice") {
          const mcq = q as MCQuestion
          questionHtml += `<div class="options">`
          mcq.options.forEach((opt) => {
            const isAnswer = includeAnswers && opt.startsWith(mcq.answer)
            questionHtml += `<div class="option ${isAnswer ? 'correct' : ''}">${opt}</div>`
          })
          questionHtml += `</div>`
        }
        
        // True/False
        if (q.type === "true-false") {
          const tf = q as TFQuestion
          const isTrue = includeAnswers && tf.answer === true
          const isFalse = includeAnswers && tf.answer === false
          questionHtml += `
            <div class="tf-options">
              <div class="tf-option ${isTrue ? 'correct' : ''}">☐ True</div>
              <div class="tf-option ${isFalse ? 'correct' : ''}">☐ False</div>
            </div>
          `
        }
        
        // Fill in the blank
        if (q.type === "fill-blank") {
          const fb = q as FillBlankQuestion
          if (includeAnswers) {
            questionHtml += `<div class="answer-box correct">${fb.answer}</div>`
          } else {
            questionHtml += `<div class="blank-line"></div>`
          }
        }
        
        // Short answer
        if (q.type === "short-answer") {
          const sa = q as ShortAnswerQuestion
          if (includeAnswers) {
            questionHtml += `
              <div class="model-answer">
                <strong>Model Answer:</strong> ${sa.answer}
                ${sa.keyPoints && sa.keyPoints.length > 0 ? `<br><strong>Key Points:</strong> ${sa.keyPoints.join("; ")}` : ""}
              </div>
            `
          } else {
            questionHtml += `
              <div class="answer-lines">
                <div class="answer-line"></div>
                <div class="answer-line"></div>
                <div class="answer-line"></div>
                <div class="answer-line"></div>
              </div>
            `
          }
        }
        
        // Essay
        if (q.type === "essay") {
          const essay = q as EssayQuestion
          if (includeAnswers) {
            const rubricHtml = essay.rubric ? `<br><br><strong>Marking Rubric:</strong><br>${Object.entries(essay.rubric).map(([level, desc]) => `• ${level}: ${desc}`).join("<br>")}` : ""
            questionHtml += `
              <div class="model-answer">
                <strong>Model Answer:</strong><br>${essay.answer}
                ${rubricHtml}
              </div>
            `
          } else {
            questionHtml += `
              <div class="answer-lines essay">
                ${Array(10).fill('<div class="answer-line"></div>').join("")}
              </div>
              <p class="continue-text">(Continue on a separate sheet if necessary)</p>
            `
          }
        }
        
        questionHtml += "</div>"
        return questionHtml
      }).join("")

      return `
        <div class="section">
          <div class="section-header">
            <h2>Section ${sectionLetter} – ${section.title} (${section.marksPerQuestion} mark${section.marksPerQuestion > 1 ? 's' : ''} each, total ${totalSectionMarks} marks)</h2>
            ${section.description ? `<p class="section-instruction">${section.description}</p>` : ""}
          </div>
          ${sectionQuestions}
        </div>
      `
    }).join("")

    const totalQuestions = examPaper.sections.reduce((sum, s) => sum + s.questions.length, 0)

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${examPaper.title}${includeAnswers ? " - Answer Key" : ""}</title>
        <style>
          * { box-sizing: border-box; }
          body { 
            font-family: "Times New Roman", Times, serif; 
            max-width: 210mm; 
            margin: 0 auto; 
            padding: 20mm; 
            line-height: 1.5;
            font-size: 12pt;
            color: #000;
          }
          
          /* Cover Page */
          .cover-page {
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            text-align: center;
            page-break-after: always;
          }
          .cover-page h1 {
            font-size: 24pt;
            font-weight: bold;
            margin-bottom: 30px;
            text-transform: uppercase;
          }
          .cover-page .course-info {
            margin: 40px 0;
            font-size: 14pt;
          }
          .cover-page .course-info p {
            margin: 10px 0;
          }
          .cover-page .exam-details {
            border: 2px solid #000;
            padding: 20px 40px;
            margin: 30px 0;
          }
          .cover-page .exam-details table {
            width: 100%;
            text-align: left;
          }
          .cover-page .exam-details td {
            padding: 8px 0;
          }
          .cover-page .exam-details td:first-child {
            font-weight: bold;
            width: 40%;
          }
          
          /* Instructions Box */
          .instructions {
            border: 1px solid #000;
            padding: 15px;
            margin: 30px 0;
            text-align: left;
          }
          .instructions h3 {
            font-weight: bold;
            text-decoration: underline;
            margin-bottom: 10px;
          }
          .instructions ul {
            margin: 0;
            padding-left: 20px;
          }
          .instructions li {
            margin: 5px 0;
          }
          
          /* Section Styling */
          .section {
            margin-bottom: 30px;
          }
          .section-header {
            background: #e0e0e0;
            border: 1px solid #000;
            padding: 10px 15px;
            margin-bottom: 15px;
          }
          .section-header h2 {
            font-size: 14pt;
            font-weight: bold;
            margin: 0;
          }
          .section-instruction {
            font-style: italic;
            margin: 5px 0 0 0;
            font-size: 11pt;
          }
          
          /* Question Styling */
          .question {
            margin: 20px 0;
            padding-bottom: 15px;
            page-break-inside: avoid;
          }
          .q-header {
            display: flex;
            align-items: flex-start;
            gap: 10px;
            margin-bottom: 10px;
          }
          .q-num {
            font-weight: bold;
            min-width: 25px;
          }
          .q-text {
            flex: 1;
          }
          .q-marks {
            font-size: 10pt;
            color: #666;
            white-space: nowrap;
          }
          
          /* Options for MCQ */
          .options {
            margin-left: 35px;
            margin-top: 10px;
          }
          .option {
            margin: 8px 0;
            padding: 5px 0;
          }
          .option.correct {
            font-weight: bold;
            background: #d4edda;
            padding: 5px 10px;
            border-radius: 3px;
          }
          
          /* True/False */
          .tf-options {
            display: flex;
            gap: 30px;
            margin-left: 35px;
            margin-top: 10px;
          }
          .tf-option {
            padding: 5px 15px;
          }
          .tf-option.correct {
            font-weight: bold;
            background: #d4edda;
            border-radius: 3px;
          }
          
          /* Answer lines for short answer/essay */
          .answer-lines {
            margin: 15px 0 15px 35px;
          }
          .answer-line {
            border-bottom: 1px solid #999;
            height: 30px;
            margin: 5px 0;
          }
          .answer-lines.essay .answer-line {
            height: 25px;
          }
          
          /* Fill in blank */
          .blank-line {
            display: inline-block;
            border-bottom: 2px solid #000;
            width: 200px;
            height: 25px;
            margin-left: 35px;
          }
          
          /* Model answer (for answer key) */
          .model-answer {
            margin: 10px 0 10px 35px;
            padding: 10px;
            background: #d4edda;
            border-left: 4px solid #28a745;
            font-size: 11pt;
          }
          .answer-box.correct {
            margin: 10px 0 10px 35px;
            padding: 8px 15px;
            background: #d4edda;
            display: inline-block;
            font-weight: bold;
          }
          
          .continue-text {
            font-style: italic;
            font-size: 10pt;
            color: #666;
            margin-left: 35px;
          }
          
          /* Answer key badge */
          .answer-key-badge {
            position: fixed;
            top: 10px;
            right: 10px;
            background: #dc3545;
            color: white;
            padding: 5px 15px;
            font-weight: bold;
            font-size: 12pt;
          }
          
          /* Print styles */
          @media print {
            body { padding: 15mm; }
            .section { page-break-inside: avoid; }
            .question { page-break-inside: avoid; }
            .cover-page { min-height: auto; page-break-after: always; }
          }
        </style>
      </head>
      <body>
        ${includeAnswers ? '<div class="answer-key-badge">ANSWER KEY</div>' : ''}
        
        <!-- Cover Page -->
        <div class="cover-page">
          <h1>${examPaper.title}</h1>
          
          <div class="course-info">
            ${examPaper.subject ? `<p><strong>${examPaper.subject}</strong></p>` : ""}
          </div>
          
          <div class="exam-details">
            <table>
              <tr>
                <td>Time Allowed:</td>
                <td>${examPaper.duration}</td>
              </tr>
              <tr>
                <td>Total Marks:</td>
                <td>${examPaper.totalMarks} marks</td>
              </tr>
              <tr>
                <td>Number of Questions:</td>
                <td>${totalQuestions}</td>
              </tr>
            </table>
          </div>
          
          <div class="instructions">
            <h3>Please note the following:</h3>
            <ul>
              ${examPaper.instructions.map(i => `<li>${i}</li>`).join("")}
              ${examPaper.sections.map((s, i) => 
                `<li>Section ${String.fromCharCode(65 + i)}: ${s.questions.length} questions × ${s.marksPerQuestion} marks = ${s.questions.length * s.marksPerQuestion} marks</li>`
              ).join("")}
            </ul>
          </div>
        </div>
        
        <!-- Questions -->
        ${questionsHtml}
        
        <div style="text-align: center; margin-top: 50px; font-weight: bold;">
          — END OF PAPER —
        </div>
      </body>
      </html>
    `

    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.onload = () => printWindow.print()
    toast.success("Print dialog opened", { description: "Save as PDF in print options" })
  }, [examPaper])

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

  const elapsedSeconds = loadingStartedAt ? Math.max(0, Math.floor((loadingNow - loadingStartedAt) / 1000)) : 0
  const elapsedLabel = formatMmSs(elapsedSeconds)

  const steps = [
    "Preparing",
    "Processing PDFs",
    "Waiting for Gemini",
    "Parsing response",
    "Supplementing questions",
    "Saving (if logged in)",
    "Opening viewer",
  ]

  const currentStepIndex = (() => {
    const s = generationProgress.stage.toLowerCase()
    if (s.includes("saving")) return 5
    if (s.includes("opening")) return 6
    if (s.includes("generating more") || s.includes("adding generated")) return 4
    if (s.includes("parsing") || s.includes("generated initial")) return 3
    if (s.includes("waiting for gemini") || s.includes("generating exam paper")) return 2
    if (s.includes("processing mock") || s.includes("processing source")) return 1
    return 0
  })()

  const progressPercent =
    generationProgress.targetQuestions > 0
      ? Math.min(
          100,
          Math.round(
            (generationProgress.generatedQuestions / generationProgress.targetQuestions) * 100
          )
        )
      : 0
  const hasDeterminateProgress = generationProgress.generatedQuestions > 0

  return (
    <div className="flex flex-col gap-4 h-full">
      <Dialog open={isLoading}>
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          className="sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle className="text-xl">Generating exam paper</DialogTitle>
            <DialogDescription>
              {generationProgress.stage}
              {generationProgress.detail ? ` — ${generationProgress.detail}` : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-3">
            <Spinner className="size-6" />
            <div className="text-sm text-muted-foreground">
              {hasDeterminateProgress
                ? `Progress: ${generationProgress.generatedQuestions}/${generationProgress.targetQuestions} questions (${progressPercent}%)`
                : `Target: ${generationProgress.targetQuestions} questions`}
              {loadingStartedAt ? ` • Elapsed: ${elapsedLabel}` : ""}
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            {hasDeterminateProgress ? (
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            ) : (
              <div className="h-full w-1/3 bg-primary/80 animate-pulse" />
            )}
          </div>

          <div className="text-xs text-muted-foreground">
            This can take a while for long notes or multiple PDFs.
          </div>

          <div className="mt-2 rounded-lg border bg-muted/20 p-3">
            <div className="text-xs font-medium text-muted-foreground mb-2">Process</div>
            <div className="grid gap-1">
              {steps.map((label, i) => {
                const isDone = i < currentStepIndex
                const isActive = i === currentStepIndex
                return (
                  <div key={label} className="flex items-center gap-2">
                    <span
                      className={
                        "inline-flex size-4 items-center justify-center rounded-full border " +
                        (isDone
                          ? "bg-primary text-primary-foreground border-primary"
                          : isActive
                            ? "border-primary"
                            : "border-muted-foreground/30")
                      }
                    >
                      {isDone ? (
                        <Icon icon="lucide:check" className="size-3" />
                      ) : isActive ? (
                        <span className="size-2 rounded-full bg-primary" />
                      ) : null}
                    </span>
                    <span className={"text-sm " + (isActive ? "text-foreground" : "text-muted-foreground")}>
                      {label}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {progressLog.length > 0 && (
            <div className="mt-3 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-medium text-muted-foreground">Log</div>
                <div className="text-xs text-muted-foreground">{progressLog.length} updates</div>
              </div>
              <div className="max-h-40 overflow-auto pr-1">
                <div className="grid gap-1">
                  {progressLog.map((item, idx) => {
                    const t = loadingStartedAt ? (item.at - loadingStartedAt) / 1000 : 0
                    return (
                      <div key={`${item.at}-${idx}`} className="flex items-start gap-2 text-sm">
                        <span className="mt-1 inline-flex size-2 rounded-full bg-muted-foreground/40" />
                        <div className="flex-1">
                          <div className="text-xs text-muted-foreground">+{formatMmSs(t)}</div>
                          <div className="text-foreground/90">{item.message}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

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
                  <p className="text-sm text-muted-foreground">TXT, MD, or PDF files (max 50MB per file)</p>
                  <p className="text-xs text-muted-foreground mt-1">Supports multiple PDF files</p>
                </div>
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              
              {/* Tip box - Always visible */}
              <div className="mt-3 flex items-start gap-2 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                <Icon icon="lucide:lightbulb" className="size-4 text-blue-500 shrink-0 mt-0.5" />
                <p className="text-xs text-blue-600 dark:text-blue-400">
                  <strong>Tip:</strong> Merging multiple PDFs into one can help the AI analyze content more intelligently.
                </p>
              </div>
              
              {/* Show loaded PDFs */}
              {pdfFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {pdfFiles.map((pdf, index) => (
                    <div key={index} className="flex items-center gap-2 p-3 rounded-lg bg-primary/10 border border-primary/20">
                      <Icon icon="lucide:file-text" className="size-5 text-primary" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{pdf.name}</p>
                        <p className="text-xs text-muted-foreground">PDF selected (will be processed on Generate)</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0"
                        onClick={() => setPdfFiles(prev => prev.filter((_, i) => i !== index))}
                      >
                        <Icon icon="lucide:x" className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mock Paper (Optional) */}
            <div className="mb-4">
              <label className="relative flex flex-col items-center justify-center gap-3 p-5 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-all group">
                <Icon icon="lucide:files" className="size-7 text-muted-foreground group-hover:text-primary transition-colors" />
                <div className="text-center">
                  <p className="font-medium">Upload mock paper (optional)</p>
                  <p className="text-sm text-muted-foreground">PDF, TXT, or MD files (max 50MB per file)</p>
                  <p className="text-xs text-muted-foreground mt-1">Used as a format reference only (not copied)</p>
                </div>
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  multiple
                  onChange={handleMockPaperUpload}
                  className="hidden"
                />
              </label>

              {/* Show loaded mock PDFs */}
              {mockPdfFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {mockPdfFiles.map((pdf, index) => (
                    <div key={index} className="flex items-center gap-2 p-3 rounded-lg bg-muted/40 border border-muted">
                      <Icon icon="lucide:file-text" className="size-5 text-muted-foreground" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{pdf.name}</p>
                        <p className="text-xs text-muted-foreground">Mock PDF selected (processed on Generate)</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0"
                        onClick={() => setMockPdfFiles((prev) => prev.filter((_, i) => i !== index))}
                      >
                        <Icon icon="lucide:x" className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Mock text input (only when no mock PDFs) */}
              {mockPdfFiles.length === 0 && (
                <textarea
                  value={mockPaperText}
                  onChange={(e) => setMockPaperText(e.target.value)}
                  placeholder="Or paste a mock paper here (optional)..."
                  className="w-full min-h-[110px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mt-3"
                />
              )}
            </div>

            {/* Text Input */}
            {pdfFiles.length === 0 && (
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Or type / paste your notes here..."
                className="w-full min-h-[150px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mb-4"
              />
            )}

            {/* Custom Focus Areas */}
            <div className="mb-4">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Custom Focus Areas (Optional)
              </label>
              <p className="text-xs text-muted-foreground mb-2">
                Priority: Mock paper (if provided) &gt; Focus areas &gt; Lecture notes. Focus areas are applied on top of the mock paper template.
              </p>
              <textarea
                value={customFocusAreas}
                onChange={(e) => setCustomFocusAreas(e.target.value)}
                placeholder="e.g., Shell Programming: writing scripts in different styles, reading scripts, modifying scripts, writing output, debugging, Vi editor usage..."
                className="w-full min-h-[80px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              />
            </div>

            {/* Question Types */}
            <div className="mb-4">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Question Types</label>
              <p className="text-xs text-muted-foreground mb-3">
                If none selected, uses the default mix. If selected, only the checked types will be generated.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {QUESTION_TYPE_OPTIONS.map((t) => {
                  const checked = selectedQuestionTypes.includes(t.id)
                  return (
                    <div key={t.id} className="flex items-center gap-2">
                      <Checkbox
                        id={`qt-${t.id}`}
                        checked={checked}
                        onCheckedChange={(next) => {
                          const isChecked = next === true
                          setSelectedQuestionTypes((prev) => {
                            if (isChecked) {
                              return prev.includes(t.id) ? prev : [...prev, t.id]
                            }
                            return prev.filter((x) => x !== t.id)
                          })
                        }}
                      />
                      <Label htmlFor={`qt-${t.id}`} className="text-sm">
                        {t.label}
                      </Label>
                    </div>
                  )
                })}
              </div>
            </div>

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
              disabled={isLoading || (!inputText.trim() && pdfFiles.length === 0)}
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

            {inputText.trim() && pdfFiles.length === 0 && (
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
              <p className="text-sm text-muted-foreground">Manage your previously generated exam papers</p>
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
              <Button variant="outline" size="sm" onClick={() => downloadPDF(false)}>
                <Icon icon="lucide:file-text" className="mr-2 size-4" />
                Student PDF
              </Button>
              <Button variant="outline" size="sm" onClick={() => downloadPDF(true)}>
                <Icon icon="lucide:file-check" className="mr-2 size-4" />
                Answer Key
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
