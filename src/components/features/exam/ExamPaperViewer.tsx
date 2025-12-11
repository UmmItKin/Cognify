import { useState, useEffect, useCallback } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { getExamPaper, type ExamPaperSet, type ExamQuestion } from "@/lib/api/exam-paper"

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

  // Generate professional PDF with answer spaces
  const downloadPDF = useCallback((includeAnswers: boolean) => {
    if (!paper) return
    
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("Please allow popups to download PDF")
      return
    }

    // Calculate section info
    const sectionSummary = paper.sections?.map((s, i) => 
      `Section ${String.fromCharCode(65 + i)}: ${s.questions?.length || 0} questions × ${s.marks_per_question} marks = ${(s.questions?.length || 0) * s.marks_per_question} marks`
    ).join("<br>") || ""

    // Generate questions HTML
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
        
        // MCQ Options
        if (q.type === "multiple-choice" && q.options) {
          questionHtml += `<div class="options">`
          q.options.forEach((opt) => {
            const isAnswer = includeAnswers && opt.startsWith(q.answer)
            questionHtml += `<div class="option ${isAnswer ? 'correct' : ''}">${opt}</div>`
          })
          questionHtml += `</div>`
        }
        
        // True/False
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
        
        // Fill in the blank
        if (q.type === "fill-blank") {
          if (includeAnswers) {
            questionHtml += `<div class="answer-box correct">${q.answer}</div>`
          } else {
            questionHtml += `<div class="blank-line"></div>`
          }
        }
        
        // Short answer - provide answer lines
        if (q.type === "short-answer") {
          if (includeAnswers) {
            questionHtml += `
              <div class="model-answer">
                <strong>Model Answer:</strong> ${q.answer}
                ${q.key_points && q.key_points.length > 0 ? `<br><strong>Key Points:</strong> ${q.key_points.join("; ")}` : ""}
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
        
        // Essay - provide larger answer space
        if (q.type === "essay") {
          if (includeAnswers) {
            questionHtml += `
              <div class="model-answer">
                <strong>Model Answer:</strong><br>${q.answer}
                ${q.key_points && q.key_points.length > 0 ? `<br><br><strong>Key Points:</strong><br>• ${q.key_points.join("<br>• ")}` : ""}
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
      }).join("") || ""

      return `
        <div class="section">
          <div class="section-header">
            <h2>Section ${sectionLetter} – ${section.title} (${section.marks_per_question} mark${section.marks_per_question > 1 ? 's' : ''} each, total ${totalSectionMarks} marks)</h2>
            ${section.description ? `<p class="section-instruction">${section.description}</p>` : ""}
          </div>
          ${sectionQuestions}
        </div>
      `
    }).join("") || ""

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${paper.title}${includeAnswers ? " - Answer Key" : ""}</title>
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
          <h1>${paper.title}</h1>
          
          <div class="course-info">
            ${paper.subject ? `<p><strong>${paper.subject}</strong></p>` : ""}
          </div>
          
          <div class="exam-details">
            <table>
              <tr>
                <td>Time Allowed:</td>
                <td>${paper.duration}</td>
              </tr>
              <tr>
                <td>Total Marks:</td>
                <td>${paper.total_marks} marks</td>
              </tr>
              <tr>
                <td>Number of Questions:</td>
                <td>${paper.total_questions}</td>
              </tr>
            </table>
          </div>
          
          <div class="instructions">
            <h3>Please note the following:</h3>
            <ul>
              <li>Answer ALL questions.</li>
              <li>Write clearly and legibly.</li>
              ${paper.sections?.map((s, i) => 
                `<li>Section ${String.fromCharCode(65 + i)}: ${s.questions?.length || 0} questions × ${s.marks_per_question} marks = ${(s.questions?.length || 0) * s.marks_per_question} marks</li>`
              ).join("") || ""}
              <li>Show all working where applicable.</li>
              <li>All questions must be answered in the spaces provided.</li>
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
  }, [paper])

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
          <Button variant="outline" size="sm" onClick={() => downloadPDF(false)}>
            <Icon icon="lucide:file-text" className="mr-2 size-4" />
            Student Version
          </Button>
          <Button variant="outline" size="sm" onClick={() => downloadPDF(true)}>
            <Icon icon="lucide:file-check" className="mr-2 size-4" />
            Answer Key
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
