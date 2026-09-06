import type { ExamPaperSet } from "@/lib/api/exam-paper"

/**
 * Builds the printable exam paper. Extracted from ExamPaperViewer.tsx, which
 * inlined ~200 lines of HTML-string building inside the component (and
 * ExamPaperGenerator.tsx carried a second near-identical copy).
 *
 * Everything interpolated here is model-generated or user-supplied, and it goes
 * into `document.write` on a new window, so every value is escaped. The React
 * version interpolated raw.
 *
 * ponytail: escaping is a five-replace chain, which holds because every
 * interpolation site is element text or a plain attribute value under our own
 * control. Upgrade to a real serializer if the printed paper ever renders
 * author-supplied HTML, or if a value lands in a URL, style or event-handler
 * position, where entity escaping is not sufficient.
 */

const esc = (v: unknown): string =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

const PRINT_CSS = `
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
`

function buildExamPaperHtml(paper: ExamPaperSet, includeAnswers: boolean): string {
  const questionsHtml =
    paper.sections
      ?.map((section, sIdx) => {
        const sectionLetter = String.fromCharCode(65 + sIdx)
        const totalSectionMarks = (section.questions?.length || 0) * section.marks_per_question

        const sectionQuestions =
          section.questions
            ?.map((q, idx) => {
              let html = `
          <div class="question">
            <div class="q-header">
              <span class="q-num">${idx + 1}.</span>
              <span class="q-text">${esc(q.question)}</span>
              <span class="q-marks">(${section.marks_per_question} marks)</span>
            </div>`

              if (q.type === "multiple-choice" && q.options) {
                html += `<div class="options">`
                for (const opt of q.options) {
                  const isAnswer = includeAnswers && opt.startsWith(q.answer)
                  html += `<div class="option ${isAnswer ? "correct" : ""}">${esc(opt)}</div>`
                }
                html += `</div>`
              }

              if (q.type === "true-false") {
                const isTrue = includeAnswers && q.answer === "true"
                const isFalse = includeAnswers && q.answer === "false"
                html += `
            <div class="tf-options">
              <div class="tf-option ${isTrue ? "correct" : ""}">&#9744; True</div>
              <div class="tf-option ${isFalse ? "correct" : ""}">&#9744; False</div>
            </div>`
              }

              if (q.type === "fill-blank") {
                html += includeAnswers
                  ? `<div class="answer-box correct">${esc(q.answer)}</div>`
                  : `<div class="blank-line"></div>`
              }

              if (q.type === "short-answer") {
                html += includeAnswers
                  ? `<div class="model-answer">
                <strong>Model Answer:</strong> ${esc(q.answer)}
                ${
                  q.key_points?.length
                    ? `<br><strong>Key Points:</strong> ${esc(q.key_points.join("; "))}`
                    : ""
                }
              </div>`
                  : `<div class="answer-lines">${Array(4)
                      .fill('<div class="answer-line"></div>')
                      .join("")}</div>`
              }

              if (q.type === "essay") {
                html += includeAnswers
                  ? `<div class="model-answer"><strong>Model Answer:</strong><br>${esc(
                      q.answer
                    )}</div>`
                  : `<div class="answer-lines essay">${Array(10)
                      .fill('<div class="answer-line"></div>')
                      .join(
                        ""
                      )}</div><p class="continue-text">(Continue on a separate sheet if necessary)</p>`
              }

              return `${html}</div>`
            })
            .join("") || ""

        return `
        <div class="section">
          <div class="section-header">
            <h2>Section ${sectionLetter} &ndash; ${esc(section.title)} (${
              section.marks_per_question
            } marks each, total ${totalSectionMarks} marks)</h2>
            ${
              section.description
                ? `<p class="section-instruction">${esc(section.description)}</p>`
                : ""
            }
          </div>
          ${sectionQuestions}
        </div>`
      })
      .join("") || ""

  return `<!DOCTYPE html><html><head><title>${esc(paper.title)}${
    includeAnswers ? " - Answer Key" : ""
  }</title><style>${PRINT_CSS}</style></head>
      <body>
        ${includeAnswers ? '<div class="answer-key-badge">ANSWER KEY</div>' : ""}
        <div class="cover-page">
          <h1>${esc(paper.title)}</h1>
          ${paper.subject ? `<p><strong>${esc(paper.subject)}</strong></p>` : ""}
          <div class="exam-details">
            <table>
              <tr><td>Time Allowed:</td><td>${esc(paper.duration)}</td></tr>
              <tr><td>Total Marks:</td><td>${esc(paper.total_marks)} marks</td></tr>
              <tr><td>Number of Questions:</td><td>${esc(paper.total_questions)}</td></tr>
            </table>
          </div>
          <div class="instructions">
            <h3>Please note the following:</h3>
            <ul>
              <li>Answer ALL questions.</li>
              <li>Write clearly and legibly.</li>
              ${
                paper.sections
                  ?.map(
                    (s, i) =>
                      `<li>Section ${String.fromCharCode(65 + i)}: ${
                        s.questions?.length || 0
                      } questions &times; ${s.marks_per_question} marks</li>`
                  )
                  .join("") || ""
              }
            </ul>
          </div>
        </div>
        ${questionsHtml}
        <div style="text-align: center; margin-top: 50px; font-weight: bold;">&mdash; END OF PAPER &mdash;</div>
      </body></html>`
}

/** Opens the paper in a new window and triggers the print dialog. */
export function printExamPaper(paper: ExamPaperSet, includeAnswers: boolean): boolean {
  const printWindow = window.open("", "_blank")
  if (!printWindow) return false

  printWindow.document.write(buildExamPaperHtml(paper, includeAnswers))
  printWindow.document.close()
  printWindow.onload = () => printWindow.print()
  return true
}
