import { computed, onUnmounted, ref, watch } from "vue"
import { toast } from "vue-sonner"
import { GoogleGenAI } from "@google/genai"
import { getGeminiKey, getGeminiExamModel } from "@/lib/api/settings"
import { isAuthenticated } from "@/lib/api/auth"
import { createExamPaper } from "@/lib/api/exam-paper"
import { countQuestions, toCreatePayload, type GeneratedPaper } from "@/lib/exam-types"
import examPaperPrompt from "@/prompts/exam-paper-generator.md?raw"

export const DIFFICULTY_LEVELS = [
  { id: "easy", label: "Easy", description: "Basic recall, MCQ/TF focused" },
  { id: "medium", label: "Medium", description: "Understanding, mixed types" },
  { id: "hard", label: "Hard", description: "Application, more essays" },
  { id: "insane", label: "Insane", description: "Analysis & synthesis" },
] as const

export const QUESTION_COUNT_OPTIONS = [10, 15, 20, 30, 40, 50] as const
export const TOTAL_MARKS_OPTIONS = [50, 100, 150, 200] as const

export const QUESTION_TYPE_OPTIONS = [
  { id: "multiple-choice", label: "Multiple Choice Questions" },
  { id: "true-false", label: "True or False" },
  { id: "fill-blank", label: "Fill in the Blanks" },
  { id: "short-answer", label: "Short Answer Questions" },
  { id: "essay", label: "Essay Questions" },
  { id: "practical", label: "Practical Questions" },
] as const

export type QuestionTypeId = (typeof QUESTION_TYPE_OPTIONS)[number]["id"]

export const MAX_PDF_BYTES = 50 * 1024 * 1024
const MAX_RETRIES = 3

export interface GenerationInputs {
  inputText: string
  mockPaperText: string
  customFocusAreas: string
  pdfFiles: File[]
  mockPdfFiles: File[]
  questionCount: number
  totalMarks: number
  difficulty: string
  selectedQuestionTypes: QuestionTypeId[]
}

const PROGRESS_STEPS = [
  "Preparing",
  "Processing PDFs",
  "Waiting for Gemini",
  "Parsing response",
  "Supplementing questions",
  "Saving (if logged in)",
  "Opening viewer",
] as const

function truncateForPrompt(text: string, maxChars: number) {
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars)}\n\n[TRUNCATED: ${text.length - maxChars} characters omitted]`
}

function readPdfAsBase64(file: File) {
  return new Promise<{ name: string; base64: string }>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target?.result as string
      resolve({ name: file.name, base64: base64.split(",")[1] })
    }
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`))
    reader.readAsDataURL(file)
  })
}

/** Builds the "which JSON types are allowed" clause shared by both prompts. */
function questionTypesClause(selected: QuestionTypeId[]) {
  const effective: QuestionTypeId[] = selected.length
    ? selected
    : (QUESTION_TYPE_OPTIONS.map((t) => t.id) as QuestionTypeId[])

  const practicalEnabled = effective.includes("practical")
  let allowed = effective.filter((t) => t !== "practical")
  // "practical" is a style, not a JSON type; it has to land on a real one.
  if (practicalEnabled && allowed.length === 0) allowed = ["short-answer", "essay"]

  const practicalLine = practicalEnabled
    ? "- Practical Questions: include hands-on, applied tasks. Implement them as type: short-answer or essay, and prefix the question text with 'Practical:'"
    : ""

  return selected.length
    ? `\n\nQUESTION TYPES (USER SELECTED, MUST FOLLOW):\n- ONLY use these JSON types: ${allowed.join(", ")}\n- Do NOT include any other question types.\n${practicalLine}`
    : `\n\nQUESTION TYPES (DEFAULT):\n- Use a balanced mix of: multiple-choice, true-false, fill-blank, short-answer, essay.\n- Practical Questions (style): include some hands-on, applied tasks. Implement them as type: short-answer or essay, and prefix the question text with 'Practical:'`
}

export function useExamGeneration() {
  const isLoading = ref(false)
  const examPaper = ref<GeneratedPaper | null>(null)

  const stage = ref("Preparing...")
  const detail = ref<string | undefined>(undefined)
  const generatedQuestions = ref(0)
  const targetQuestions = ref(20)

  const startedAt = ref<number | null>(null)
  const now = ref(Date.now())
  const log = ref<Array<{ at: number; message: string }>>([])

  let timer: number | undefined

  watch(isLoading, (loading) => {
    window.clearInterval(timer)
    if (!loading) {
      startedAt.value = null
      return
    }
    startedAt.value = Date.now()
    now.value = Date.now()
    timer = window.setInterval(() => (now.value = Date.now()), 1000)
  })

  onUnmounted(() => window.clearInterval(timer))

  function appendLog(message: string) {
    const trimmed = message.trim()
    if (!trimmed) return
    // Skip identical consecutive lines so retries don't spam the panel.
    if (log.value.at(-1)?.message === trimmed) return
    log.value = [...log.value.slice(-30), { at: Date.now(), message: trimmed }]
  }

  function setProgress(next: { stage?: string; detail?: string; generated?: number }) {
    if (next.stage !== undefined) stage.value = next.stage
    if (next.detail !== undefined) detail.value = next.detail
    if (next.generated !== undefined) generatedQuestions.value = next.generated
  }

  const elapsedSeconds = computed(() =>
    startedAt.value ? Math.max(0, Math.floor((now.value - startedAt.value) / 1000)) : 0
  )

  const currentStepIndex = computed(() => {
    const s = stage.value.toLowerCase()
    if (s.includes("saving")) return 5
    if (s.includes("opening")) return 6
    if (s.includes("generating more") || s.includes("adding generated")) return 4
    if (s.includes("parsing") || s.includes("generated initial")) return 3
    if (s.includes("waiting for gemini") || s.includes("generating exam paper")) return 2
    if (s.includes("processing mock") || s.includes("processing source")) return 1
    return 0
  })

  const progressPercent = computed(() =>
    targetQuestions.value > 0
      ? Math.min(100, Math.round((generatedQuestions.value / targetQuestions.value) * 100))
      : 0
  )

  async function generate(inputs: GenerationInputs) {
    if (!inputs.inputText.trim() && inputs.pdfFiles.length === 0) {
      toast.warning("Please provide some content")
      return
    }

    let geminiApiKey: string
    try {
      geminiApiKey = await getGeminiKey()
    } catch {
      toast.error("Gemini API key not configured", {
        description: "Please ask admin to set up Gemini API key in Settings",
      })
      return
    }

    isLoading.value = true
    examPaper.value = null
    targetQuestions.value = inputs.questionCount
    generatedQuestions.value = 0
    log.value = []
    setProgress({ stage: "Preparing request...", detail: undefined })
    appendLog(`Target: ${inputs.questionCount} questions`)

    try {
      const difficultyLabel =
        DIFFICULTY_LEVELS.find((d) => d.id === inputs.difficulty)?.label || "Medium"
      const typesClause = questionTypesClause(inputs.selectedQuestionTypes)
      const hasMockPaper = Boolean(inputs.mockPaperText.trim() || inputs.mockPdfFiles.length > 0)

      const settingsText = `SETTINGS (MUST FOLLOW EXACTLY):
- Number of questions: ${inputs.questionCount} (YOU MUST GENERATE EXACTLY ${inputs.questionCount} QUESTIONS TOTAL)
- Total marks: ${inputs.totalMarks}
- Difficulty: ${difficultyLabel}

IMPORTANT: Count all questions across all sections. The total MUST be exactly ${inputs.questionCount}.`

      const focusAreasText = inputs.customFocusAreas.trim()
        ? `\n\nCUSTOM FOCUS AREAS (SECOND PRIORITY, AFTER MOCK TEMPLATE):\n${inputs.customFocusAreas}\n\nApply these focus areas within the mock paper's structure and question types. If focus areas conflict with the mock format, keep the mock format but choose topics that match the focus areas.`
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

      const baseText = `${examPaperPrompt}\n\n${settingsText}${mockPaperGuidance}${focusAreasText}${typesClause}\n\nREMINDER: You MUST generate EXACTLY ${inputs.questionCount} questions total. Count them before outputting!`

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [{ text: baseText }]

      if (inputs.mockPaperText.trim()) {
        parts.push({
          text: `\n\nMOCK PAPER (PRIMARY TEMPLATE, DO NOT COPY):\n${truncateForPrompt(
            inputs.mockPaperText.trim(),
            30000
          )}`,
        })
      }

      if (inputs.mockPdfFiles.length > 0) {
        toast.info(`Processing ${inputs.mockPdfFiles.length} mock PDF file(s)...`, {
          description: "This may take a moment",
        })
        appendLog(`Processing ${inputs.mockPdfFiles.length} mock PDF file(s)...`)
        parts.push({
          text: `\n\nMOCK PAPER PDF(s) (PRIMARY TEMPLATE, DO NOT COPY): ${inputs.mockPdfFiles.length} PDF file(s) follow.`,
        })

        for (const [i, file] of inputs.mockPdfFiles.entries()) {
          setProgress({
            stage: "Processing mock paper PDFs...",
            detail: `${i + 1}/${inputs.mockPdfFiles.length}: ${file.name}`,
          })
          appendLog(`Mock PDF ${i + 1}/${inputs.mockPdfFiles.length}: ${file.name}`)
          const pdf = await readPdfAsBase64(file)
          parts.push({ text: `MOCK PDF: ${pdf.name}` })
          parts.push({ inlineData: { mimeType: "application/pdf", data: pdf.base64 } })
        }
      }

      if (inputs.pdfFiles.length > 0) {
        toast.info(`Processing ${inputs.pdfFiles.length} PDF file(s)...`, {
          description: "This may take a moment",
        })
        appendLog(`Processing ${inputs.pdfFiles.length} source PDF file(s)...`)
        parts.push({
          text: `\n\nSOURCE DOCUMENTS (USE FOR CONTENT): ${inputs.pdfFiles.length} PDF file(s) follow.`,
        })

        for (const [i, file] of inputs.pdfFiles.entries()) {
          setProgress({
            stage: "Processing source PDFs...",
            detail: `${i + 1}/${inputs.pdfFiles.length}: ${file.name}`,
          })
          appendLog(`Source PDF ${i + 1}/${inputs.pdfFiles.length}: ${file.name}`)
          const pdf = await readPdfAsBase64(file)
          parts.push({ text: `SOURCE PDF: ${pdf.name}` })
          parts.push({ inlineData: { mimeType: "application/pdf", data: pdf.base64 } })
        }
      } else {
        parts.push({
          text: `\n\nSOURCE CONTENT (USE FOR CONTENT):\n${truncateForPrompt(
            inputs.inputText.trim(),
            40000
          )}`,
        })
      }

      setProgress({ stage: "Generating exam paper...", detail: "Waiting for Gemini response" })
      appendLog("Waiting for Gemini response...")

      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: [{ role: "user", parts }],
      })

      const raw = response.text || ""
      setProgress({ stage: "Parsing response...", detail: undefined })
      appendLog("Parsing response...")

      if (!raw) {
        toast.error("No response from the AI service")
        return
      }

      let parsed: GeneratedPaper
      try {
        parsed = JSON.parse(
          raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
        ) as GeneratedPaper
      } catch {
        toast.error("Failed to parse response", {
          description: "The AI response was not in the expected format.",
        })
        appendLog("Failed to parse response")
        return
      }

      if (parsed.error) {
        toast.error("Cannot generate exam paper", { description: parsed.error })
        return
      }
      if (!parsed.sections?.length) {
        toast.error("No questions generated", {
          description: "Try providing more detailed content.",
        })
        return
      }

      let total = countQuestions(parsed)
      setProgress({
        stage: "Generated initial questions",
        detail: `${total}/${inputs.questionCount} questions`,
        generated: total,
      })
      appendLog(`Generated ${total}/${inputs.questionCount} questions`)

      /*
       * Models do not reliably honour "generate exactly N". Count what came
       * back and request the shortfall, up to three attempts.
       */
      for (let attempt = 1; total < inputs.questionCount && attempt <= MAX_RETRIES; attempt++) {
        const needed = inputs.questionCount - total
        const msg = `Generated ${total}/${inputs.questionCount} questions, generating ${needed} more...`
        toast.info(msg)
        appendLog(msg)
        setProgress({
          stage: `Generating more questions (attempt ${attempt}/${MAX_RETRIES})...`,
          detail: `Need ${needed} more questions`,
          generated: total,
        })

        const supplementPrompt = `Generate exactly ${needed} MORE exam questions as a JSON array.

These new questions must match the style, question types, and structure of the existing paper that was just generated.
${hasMockPaper ? "Also follow the mock paper template rules (structure/type mix) without copying wording." : ""}
${typesClause}

Topic/Content: ${
          inputs.pdfFiles.length > 0
            ? "Based on the uploaded document(s)"
            : inputs.inputText.substring(0, 1000)
        }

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
  }
]

Generate EXACTLY ${needed} questions.
Return ONLY the JSON array, nothing else.`

        try {
          const supplementResponse = await ai.models.generateContent({
            model: geminiModel,
            contents: [{ role: "user", parts: [{ text: supplementPrompt }] }],
          })

          const supplementQuestions = JSON.parse(
            (supplementResponse.text || "")
              .replace(/```json\n?/g, "")
              .replace(/```\n?/g, "")
              .trim()
          )

          if (Array.isArray(supplementQuestions) && supplementQuestions.length > 0) {
            const target = parsed.sections[0]
            let maxId = Math.max(
              0,
              ...parsed.sections.flatMap((s) => s.questions.map((sq) => sq.id ?? 0))
            )
            for (const q of supplementQuestions) {
              if (!q.question) continue
              target.questions.push({ ...q, id: ++maxId })
            }

            total = countQuestions(parsed)
            setProgress({
              stage: "Adding generated questions...",
              detail: `${total}/${inputs.questionCount} questions`,
              generated: total,
            })
            appendLog(`Now at ${total}/${inputs.questionCount} questions`)
          }
        } catch (supplementError) {
          console.error("Failed to generate supplementary questions:", supplementError)
          appendLog("Supplement generation failed, retrying...")
        }
      }

      if (total < inputs.questionCount) {
        toast.warning(
          `Could only generate ${total}/${inputs.questionCount} questions from the provided content`
        )
      }

      examPaper.value = parsed
      toast.success(`Generated exam paper with ${total} questions!`)
      appendLog(`Generated exam paper with ${total} questions`)

      if (isAuthenticated()) {
        try {
          setProgress({ stage: "Saving exam paper...", detail: "Saving to your account" })
          appendLog("Saving exam paper...")
          const saved = await createExamPaper(
            toCreatePayload(parsed, {
              difficulty: difficultyLabel,
              sourceType: inputs.pdfFiles.length > 0 ? "pdf" : "text",
              sourceName:
                inputs.pdfFiles.length > 0
                  ? inputs.pdfFiles.map((f) => f.name).join(", ")
                  : undefined,
            })
          )
          toast.success("Exam paper auto-saved!")
          appendLog("Exam paper auto-saved")
          setProgress({ stage: "Opening viewer...", detail: "Almost there" })
          appendLog("Opening viewer...")
          window.location.href = `/exam-paper/${saved.id}`
          return
        } catch (saveError) {
          // Non-fatal: the preview is still usable and can be downloaded.
          console.error("Auto-save failed:", saveError)
          appendLog("Auto-save failed")
        }
      }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect",
      })
      appendLog("Connection error")
    } finally {
      isLoading.value = false
    }
  }

  return {
    isLoading,
    examPaper,
    stage,
    detail,
    generatedQuestions,
    targetQuestions,
    startedAt,
    log,
    elapsedSeconds,
    currentStepIndex,
    progressPercent,
    steps: PROGRESS_STEPS,
    generate,
  }
}
