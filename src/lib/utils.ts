import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Convert Cheatsheet to Markdown format
export function cheatsheetToMarkdown(cheatsheet: {
  title: string
  subject?: string
  content: {
    sections: Array<{
      title: string
      subsections: Array<{
        title: string
        content: string
        keyTerms?: string[]
        memoryAid?: string
        examples?: Array<{
          title: string
          content: string
        }>
      }>
    }>
    quickReference?: {
      formulas?: string[]
      definitions?: string[]
      mnemonics?: string[]
    }
  }
}): string {
  let markdown = `# ${cheatsheet.title}\n\n`

  if (cheatsheet.subject) {
    markdown += `**Subject**: ${cheatsheet.subject}\n\n`
  }

  // Sections
  cheatsheet.content.sections.forEach((section) => {
    markdown += `## ${section.title}\n\n`

    section.subsections.forEach((subsection) => {
      markdown += `### ${subsection.title}\n\n`
      markdown += `${subsection.content}\n\n`

      if (subsection.keyTerms && subsection.keyTerms.length > 0) {
        markdown += `**Key Terms**: ${subsection.keyTerms.join(", ")}\n\n`
      }

      if (subsection.memoryAid) {
        markdown += `💡 **Memory Aid**: ${subsection.memoryAid}\n\n`
      }

      if (subsection.examples && subsection.examples.length > 0) {
        markdown += `#### Examples\n\n`
        subsection.examples.forEach((example) => {
          markdown += `**${example.title}**: ${example.content}\n\n`
        })
      }
    })
  })

  // Quick Reference
  if (cheatsheet.content.quickReference) {
    markdown += `## Quick Reference\n\n`

    if (
      cheatsheet.content.quickReference.formulas &&
      cheatsheet.content.quickReference.formulas.length > 0
    ) {
      markdown += `### Formulas\n\n`
      cheatsheet.content.quickReference.formulas.forEach((formula) => {
        markdown += `- \`${formula}\`\n`
      })
      markdown += `\n`
    }

    if (
      cheatsheet.content.quickReference.definitions &&
      cheatsheet.content.quickReference.definitions.length > 0
    ) {
      markdown += `### Definitions\n\n`
      cheatsheet.content.quickReference.definitions.forEach((def) => {
        markdown += `- ${def}\n`
      })
      markdown += `\n`
    }

    if (
      cheatsheet.content.quickReference.mnemonics &&
      cheatsheet.content.quickReference.mnemonics.length > 0
    ) {
      markdown += `### Mnemonics\n\n`
      cheatsheet.content.quickReference.mnemonics.forEach((mnemonic) => {
        markdown += `- ${mnemonic}\n`
      })
      markdown += `\n`
    }
  }

  return markdown
}

// Download text as file
export function downloadTextFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
