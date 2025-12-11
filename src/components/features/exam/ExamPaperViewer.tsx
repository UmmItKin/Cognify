import { useState, useEffect, useCallback } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { getExamPaper, type ExamPaperSet, type ExamSection, type ExamQuestion } from "@/lib/api/exam-paper"

export function ExamPaperViewer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [paper, setPaper] = useState<ExamPaperSet | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [showAnswers, setShowAnswers] = useState(false)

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

  // Download as PDF (using browser print)
  const downloadPDF = useCallback(() => {
    if (!paper) return
    
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("Please allow popups to download PDF")
      return
    }

    const questionsHtml = paper.sections?.map(section => {
      const sectionQuestions = section.questions?.map((q, idx) => {
        let questionHtml = `<div class="question"><strong>${idx + 1}.</strong> ${q.question}`
        
        if (q.type === "multiple-choice" && q.options) {
          questionHtml += `<div class="options">${q.options.map(opt => `<div class="option">${opt}</div>`).join("")}</div>`
        }
        
        if (showAnswers) {
          let answerText = `Answer: ${q.answer}`
          questionHtml += `<div class="answer">${answerText}</div>`
        }
        
        questionHtml += "</div>"
        return questionHtml
      }).join("") || ""

      return `
        <div class="section">
          <h2>${section.title}</h2>
          ${section.description ? `<p class="section-desc">${section.description}</p>` : ""}
          <p class="marks-info">(${section.marks_per_question} marks each)</p>
          ${sectionQuestions}
        </div>
      `
    }).join("") || ""

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${paper.title}</title>
        <style>
          body { font-family: "Times New Roman", serif; max-width: 800px; margin: 0 auto; padding: 40px 20px; line-height: 1.6; }
          h1 { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .meta { text-align: center; margin-bottom: 30px; }
          .section { margin-bottom: 30px; page-break-inside: avoid; }
          .section h2 { border-bottom: 1px solid #ccc; padding-bottom: 5px; }
          .section-desc { font-style: italic; color: #666; }
          .marks-info { font-size: 0.9em; color: #666; }
          .question { margin: 15px 0; padding: 10px 0; border-bottom: 1px dotted #ddd; }
          .options { margin-left: 20px; margin-top: 10px; }
          .option { margin: 5px 0; }
          .answer { margin-top: 10px; padding: 10px; background: #e8f5e9; border-left: 3px solid #4caf50; font-size: 0.9em; }
          @media print { body { padding: 0; } .section { page-break-inside: avoid; } }
        </style>
      </head>
      <body>
        <h1>${paper.title}</h1>
        <div class="meta">
          ${paper.subject ? `<p><strong>Subject:</strong> ${paper.subject}</p>` : ""}
          <p><strong>Duration:</strong> ${paper.duration} | <strong>Total Marks:</strong> ${paper.total_marks}</p>
        </div>
        ${questionsHtml}
      </body>
      </html>
    `

    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.onload = () => printWindow.print()
    toast.success("Print dialog opened", { description: "Save as PDF in print options" })
  }, [paper, showAnswers])

  // Render question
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
            {q.type === "multiple-choice" && q.options && (
              <div className="grid gap-2 ml-2">
                {q.options.map((opt, i) => (
                  <div 
                    key={i} 
                    className={`p-2 rounded border ${showAnswers && opt.startsWith(q.answer) ? "bg-green-500/20 border-green-500" : "bg-muted/50"}`}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            )}
            
            {/* True/False */}
            {q.type === "true-false" && (
              <div className="flex gap-4 ml-2">
                <div className={`px-4 py-2 rounded border ${showAnswers && q.answer === "true" ? "bg-green-500/20 border-green-500" : "bg-muted/50"}`}>
                  True
                </div>
                <div className={`px-4 py-2 rounded border ${showAnswers && q.answer === "false" ? "bg-green-500/20 border-green-500" : "bg-muted/50"}`}>
                  False
                </div>
              </div>
            )}
            
            {/* Fill Blank */}
            {q.type === "fill-blank" && (
              <div className="ml-2">
                {showAnswers ? (
                  <div className="p-2 rounded bg-green-500/20 border border-green-500">
                    <strong>Answer:</strong> {q.answer}
                  </div>
                ) : (
                  <div className="border-b-2 border-dashed w-48 py-2 text-muted-foreground">
                    (Your answer)
                  </div>
                )}
              </div>
            )}
            
            {/* Short Answer / Essay */}
            {(q.type === "short-answer" || q.type === "essay") && (
              <div className="ml-2">
                {showAnswers ? (
                  <div className="p-3 rounded bg-green-500/20 border border-green-500 space-y-2">
                    <p><strong>{q.type === "essay" ? "Model Answer" : "Answer"}:</strong> {q.answer}</p>
                    {q.key_points && q.key_points.length > 0 && (
                      <div className="text-sm text-muted-foreground">
                        <strong>Key Points:</strong> {q.key_points.join(", ")}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={`border rounded p-3 bg-muted/30 text-muted-foreground ${q.type === "essay" ? "min-h-[120px]" : "min-h-[80px]"}`}>
                    (Write your answer here)
                  </div>
                )}
              </div>
            )}
            
            {/* Show explanation */}
            {showAnswers && q.explanation && (
              <div className="ml-2 p-2 rounded bg-blue-500/10 border border-blue-500/30 text-sm">
                <strong>Explanation:</strong> {q.explanation}
              </div>
            )}
            
            <div className="text-xs text-muted-foreground ml-2">
              [{sectionMarks} marks]
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-8" />
      </div>
    )
  }

  if (!paper) {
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

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Header */}
      <div className="flex items-center justify-between border-b pb-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/exam-paper")}>
            <Icon icon="lucide:arrow-left" className="size-5" />
          </Button>
          <div>
            <h2 className="text-xl font-semibold">{paper.title}</h2>
            <p className="text-sm text-muted-foreground">
              {paper.duration} • {paper.total_marks} marks • {paper.total_questions} questions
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
        </div>
      </div>

      {/* Sections */}
      <div className="flex-1 overflow-y-auto space-y-6 pb-8">
        {paper.sections?.map((section) => (
          <div key={section.id} className="rounded-xl border bg-card">
            <div className="p-4 border-b bg-muted/30">
              <h3 className="font-semibold">{section.title}</h3>
              {section.description && (
                <p className="text-sm text-muted-foreground mt-1">{section.description}</p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                {section.questions?.length || 0} questions • {section.marks_per_question} marks each
              </p>
            </div>
            <div className="p-4">
              {section.questions?.map((q, idx) => renderQuestion(q, idx, section.marks_per_question))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
