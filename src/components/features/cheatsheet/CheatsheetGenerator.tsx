import { useState, useCallback, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { GoogleGenAI } from "@google/genai"
import { getGeminiKey, getGeminiFlashcardModel } from "@/lib/api/settings"
import { isAuthenticated } from "@/lib/api/auth"
import {
  getCheatsheets,
  createCheatsheet,
  deleteCheatsheet,
  type CheatsheetData,
  type CheatsheetSection,
  type CheatsheetQuickReference,
} from "@/lib/api/cheatsheet"
import { cheatsheetToMarkdown, downloadTextFile } from "@/lib/utils"
import cheatsheetPrompt from "@/prompts/cheatsheet-generator.md?raw"

interface CheatsheetContent {
  sections: CheatsheetSection[]
  quickReference?: CheatsheetQuickReference
}

interface GeneratedCheatsheet {
  title: string
  subject?: string
  content: CheatsheetContent
  error?: string
}

type ViewMode = "input" | "preview" | "history"

export function CheatsheetGenerator() {
  const navigate = useNavigate()
  const [inputText, setInputText] = useState("")
  const [cheatsheet, setCheatsheet] = useState<GeneratedCheatsheet | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>("input")
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null)
  const [cheatsheetTitle, setCheatsheetTitle] = useState("")
  const [cheatsheetSubject, setCheatsheetSubject] = useState("")
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string>("")

  // History state
  const [savedCheatsheets, setSavedCheatsheets] = useState<CheatsheetData[]>([])
  const [isLoadingSets, setIsLoadingSets] = useState(false)

  // Delete confirmation dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [sheetToDelete, setSheetToDelete] = useState<string | null>(null)

  // Load saved cheatsheets
  const loadSavedCheatsheets = useCallback(async () => {
    if (!isAuthenticated()) return

    setIsLoadingSets(true)
    try {
      const response = await getCheatsheets(50, 0)
      setSavedCheatsheets(response.cheatsheets || [])
    } catch (error) {
      console.error("Failed to load saved cheatsheets:", error)
    } finally {
      setIsLoadingSets(false)
    }
  }, [])

  // Load saved cheatsheets on mount if authenticated
  useEffect(() => {
    if (isAuthenticated()) {
      loadSavedCheatsheets()
    }
  }, [loadSavedCheatsheets])

  // Open delete confirmation dialog
  const openDeleteDialog = (id: string) => {
    setSheetToDelete(id)
    setDeleteDialogOpen(true)
  }

  // Confirm delete a saved cheatsheet
  const confirmDeleteSheet = async () => {
    if (!sheetToDelete) return

    try {
      await deleteCheatsheet(sheetToDelete)
      setSavedCheatsheets((prev) => prev.filter((s) => s.id !== sheetToDelete))
      toast.success("Cheatsheet deleted")
    } catch (error) {
      toast.error("Failed to delete", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setDeleteDialogOpen(false)
      setSheetToDelete(null)
    }
  }

  // Navigate to cheatsheet editor
  const openCheatsheetEditor = (id: string) => {
    navigate(`/cheatsheet/${id}`)
  }

  // Handle file upload (PDF or TXT)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.currentTarget.files
    if (!files || files.length === 0) return

    const file = files[0]
    const maxSize = 50 * 1024 * 1024 // 50MB

    if (file.size > maxSize) {
      toast.error("File too large", { description: "Maximum 50MB per file" })
      return
    }

    const validTypes = ["application/pdf", "text/plain", "text/markdown"]
    if (!validTypes.includes(file.type)) {
      toast.error("Invalid file type", { description: "Upload PDF, TXT, or MD files only" })
      return
    }

    try {
      const reader = new FileReader()
      reader.onload = (event) => {
        const base64 = event.target?.result as string
        const base64Data = base64.split(",")[1]
        setPdfFile({ name: file.name, base64: base64Data })
        setCheatsheetTitle(file.name.replace(/\.[^/.]+$/, "")) // Remove extension
        
        // For preview, create object URL
        if (file.type === "application/pdf") {
          const blob = new Blob([file], { type: "application/pdf" })
          const url = URL.createObjectURL(blob)
          setPdfPreviewUrl(url)
        }
      }
      reader.onerror = () => {
        toast.error("Failed to read file")
      }
      reader.readAsDataURL(file)
    } catch (error) {
      toast.error("Failed to upload file", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    }
  }

  // Generate cheatsheet from PDF or text
  const generateCheatsheet = async () => {
    if (!pdfFile && !inputText.trim()) {
      toast.error("Please upload a file or paste text")
      return
    }

    if (!cheatsheetTitle.trim()) {
      toast.error("Please enter a cheatsheet title")
      return
    }

    setIsLoading(true)
    try {
      // Get Gemini API key and model
      const apiKey = await getGeminiKey()
      if (!apiKey) {
        toast.error("Gemini API key not configured", {
          description: "Please configure it in Settings first",
        })
        setIsLoading(false)
        return
      }

      const modelName = await getGeminiFlashcardModel()
      const ai = new GoogleGenAI({ apiKey })

      // Build request to Gemini
      const contents: any[] = [
        {
          role: "user",
          parts: [
            { text: cheatsheetPrompt },
            { text: `Please create a cheatsheet for:\n\nTitle: ${cheatsheetTitle}${cheatsheetSubject ? `\nSubject: ${cheatsheetSubject}` : ""}\n\nContent:\n` },
          ],
        },
      ]

      // Add PDF if uploaded
      if (pdfFile) {
        contents[0].parts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: pdfFile.base64,
          },
        })
      } else if (inputText.trim()) {
        // Add text input
        contents[0].parts.push({
          text: inputText,
        })
      }

      const response = await ai.models.generateContent({
        model: modelName,
        contents,
      })

      let result = response.text || ""

      // Parse JSON response
      let parsed: GeneratedCheatsheet
      try {
        // Extract JSON from response (may contain markdown wrapping)
        const jsonMatch = result.match(/\{[\s\S]*\}/)
        if (!jsonMatch) {
          throw new Error("No valid JSON found in response")
        }
        const rawParsed = JSON.parse(jsonMatch[0])
        
        // Ensure we have the required structure
        const sections = (rawParsed.sections || []).map((section: any) => ({
          id: section.id || `section-${Math.random()}`,
          title: section.title,
          subsections: (section.subsections || []).map((sub: any) => ({
            id: sub.id || `subsection-${Math.random()}`,
            title: sub.title,
            content: sub.content,
            keyTerms: sub.keyTerms || [],
            memoryAid: sub.memoryAid,
            examples: (sub.examples || []).map((ex: any) => ({
              title: ex.title,
              content: ex.content,
            })),
          })),
        }))
        
        parsed = {
          title: rawParsed.title || "Untitled Cheatsheet",
          subject: rawParsed.subject,
          content: {
            sections,
            quickReference: rawParsed.quickReference || {
              formulas: [],
              definitions: [],
              mnemonics: [],
            },
          },
        }
      } catch (e) {
        console.error("Parse error:", e, "Response:", result)
        toast.error("Failed to parse cheatsheet", {
          description: "The AI response format was invalid",
        })
        setIsLoading(false)
        return
      }

      setCheatsheet(parsed)
      setViewMode("preview")
      toast.success("Cheatsheet generated!", {
        description: `Created: ${parsed.title}`,
      })
    } catch (error) {
      toast.error("Failed to generate cheatsheet", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoading(false)
    }
  }

  // Save current cheatsheet to backend
  const saveCurrentCheatsheet = async () => {
    if (!cheatsheet || !isAuthenticated()) {
      toast.error("Please login to save cheatsheets")
      return
    }

    try {
      await createCheatsheet({
        title: cheatsheet.title,
        subject: cheatsheet.subject || cheatsheetSubject,
        source_type: pdfFile ? "pdf" : "text",
        source_name: pdfFile?.name,
        content: cheatsheet.content,
      })

      toast.success("Cheatsheet saved!", {
        description: "Navigate to editor to make changes",
      })
      
      // Reload saved cheatsheets
      loadSavedCheatsheets()
      
      // Reset and go back to input mode
      setCheatsheet(null)
      setInputText("")
      setPdfFile(null)
      setPdfPreviewUrl("")
      setCheatsheetTitle("")
      setCheatsheetSubject("")
      setViewMode("input")
    } catch (error) {
      toast.error("Failed to save cheatsheet", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    }
  }

  // INPUT MODE - File upload and text input
  if (viewMode === "input") {
    return (
      <div className="flex flex-col gap-6 max-w-4xl mx-auto">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Icon icon="lucide:book-open" className="size-6" />
            Cheatsheet Generator
          </h1>
          <p className="text-muted-foreground">
            Create concise study guides from lecture notes or documents
          </p>
        </div>

        {/* Two-column input layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: File Upload */}
          <div className="space-y-4">
            <div className="rounded-xl border-2 border-dashed border-border bg-muted/50 p-8 text-center hover:border-primary/50 transition-colors">
              <Icon icon="lucide:upload-cloud" className="size-12 mx-auto mb-2 text-muted-foreground" />
              <p className="font-semibold mb-2">Upload Lecture Notes</p>
              <p className="text-sm text-muted-foreground mb-4">PDF, TXT, or MD (max 50MB)</p>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileUpload}
                className="hidden"
                id="file-input"
              />
              <Button asChild variant="outline">
                <label htmlFor="file-input" className="cursor-pointer">
                  Select File
                </label>
              </Button>
              
              {pdfFile && (
                <div className="mt-4 p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                  <p className="text-sm text-green-700 dark:text-green-400 flex items-center gap-2">
                    <Icon icon="lucide:check-circle" className="size-4" />
                    {pdfFile.name}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPdfFile(null)
                      setPdfPreviewUrl("")
                    }}
                    className="mt-2 w-full"
                  >
                    Remove File
                  </Button>
                </div>
              )}
            </div>

            {/* Or divider */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Or</span>
              </div>
            </div>

            {/* Right: Text Input */}
            <div className="space-y-2">
              <Label>Or Paste Text</Label>
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Paste your lecture notes or course material here..."
                className="w-full h-64 p-3 border border-border rounded-lg font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          {/* Right: Settings and Options */}
          <div className="space-y-4">
            {/* Cheatsheet Details */}
            <div className="rounded-xl border bg-card p-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Cheatsheet Title *</Label>
                <Input
                  id="title"
                  value={cheatsheetTitle}
                  onChange={(e) => setCheatsheetTitle(e.target.value)}
                  placeholder="e.g., Physics 101 Final Review"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="subject">Subject (Optional)</Label>
                <Input
                  id="subject"
                  value={cheatsheetSubject}
                  onChange={(e) => setCheatsheetSubject(e.target.value)}
                  placeholder="e.g., Physics, Biology, History"
                />
              </div>

              <div className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-lg">
                <p className="text-sm text-blue-700 dark:text-blue-400 flex items-start gap-2">
                  <Icon icon="lucide:info" className="size-4 mt-0.5 flex-shrink-0" />
                  <span>
                    Upload a PDF or paste text. The AI will analyze it and generate a concise, scannable cheatsheet with key concepts, definitions, and memory aids.
                  </span>
                </p>
              </div>
            </div>

            {/* Saved Cheatsheets Preview */}
            {savedCheatsheets.length > 0 && (
              <div className="rounded-xl border bg-card p-6 space-y-3">
                <h3 className="font-semibold">Recently Saved</h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {savedCheatsheets.slice(0, 3).map((sheet) => (
                    <div key={sheet.id} className="p-2 rounded bg-muted hover:bg-muted/80 transition-colors">
                      <p className="text-sm font-medium line-clamp-1">{sheet.title}</p>
                      <div className="flex gap-2 mt-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openCheatsheetEditor(sheet.id)}
                          className="text-xs h-7"
                        >
                          <Icon icon="lucide:edit" className="size-3 mr-1" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openDeleteDialog(sheet.id)}
                          className="text-xs h-7 text-destructive hover:text-destructive"
                        >
                          <Icon icon="lucide:trash-2" className="size-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setViewMode("history")}
                  className="w-full"
                >
                  View All
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Generate Button */}
        <div className="flex gap-3">
          <Button
            onClick={generateCheatsheet}
            disabled={isLoading || (!pdfFile && !inputText.trim()) || !cheatsheetTitle.trim()}
            size="lg"
            className="flex-1"
          >
            {isLoading ? (
              <>
                <Spinner className="size-4 mr-2" />
                Generating...
              </>
            ) : (
              <>
                <Icon icon="lucide:zap" className="size-4 mr-2" />
                Generate Cheatsheet
              </>
            )}
          </Button>
        </div>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Cheatsheet</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this cheatsheet? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDeleteSheet} className="bg-destructive hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  // PREVIEW MODE - Show generated cheatsheet with save option
  if (viewMode === "preview" && cheatsheet) {
    return (
      <div className="flex flex-col gap-6 max-w-6xl mx-auto">
        {/* Header with action buttons */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{cheatsheet.title}</h1>
            {cheatsheet.subject && (
              <p className="text-muted-foreground">{cheatsheet.subject}</p>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setViewMode("input")}
            >
              <Icon icon="lucide:arrow-left" className="size-4 mr-2" />
              Back
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const markdown = cheatsheetToMarkdown(cheatsheet)
                const filename = `${cheatsheet.title.replace(/\s+/g, "-").toLowerCase()}.md`
                downloadTextFile(markdown, filename)
                toast.success("Cheatsheet downloaded as Markdown!")
              }}
            >
              <Icon icon="lucide:download" className="size-4 mr-2" />
              Download MD
            </Button>
            <Button
              onClick={saveCurrentCheatsheet}
              disabled={!isAuthenticated()}
            >
              <Icon icon="lucide:save" className="size-4 mr-2" />
              Save Cheatsheet
            </Button>
          </div>
        </div>

        {/* PDF Preview + Cheatsheet side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: PDF Preview */}
          {pdfPreviewUrl && (
            <div className="rounded-xl border bg-muted p-4 h-[600px] overflow-auto">
              <p className="text-sm font-semibold mb-3 text-muted-foreground">
                <Icon icon="lucide:file-pdf" className="size-4 inline mr-2" />
                {pdfFile?.name}
              </p>
              <iframe
                src={pdfPreviewUrl}
                className="w-full h-full rounded"
                title="PDF Preview"
              />
            </div>
          )}

          {/* Right: Cheatsheet Content */}
          <div className="space-y-6 h-[600px] overflow-auto pr-4">
            {/* Quick Reference Section */}
            {cheatsheet.content.quickReference && (
              <div className="rounded-xl border bg-card p-6 space-y-4">
                <h2 className="text-lg font-bold">Quick Reference</h2>

                {cheatsheet.content.quickReference.formulas && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-sm text-primary">Formulas</h3>
                    <ul className="space-y-1">
                      {cheatsheet.content.quickReference.formulas.map((formula, i) => (
                        <li key={i} className="text-sm font-mono bg-muted p-2 rounded">
                          {formula}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {cheatsheet.content.quickReference.definitions && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-sm text-primary">Key Definitions</h3>
                    <ul className="space-y-1">
                      {cheatsheet.content.quickReference.definitions.map((def, i) => (
                        <li key={i} className="text-sm">{def}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {cheatsheet.content.quickReference.mnemonics && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-sm text-primary">Mnemonics</h3>
                    <ul className="space-y-1">
                      {cheatsheet.content.quickReference.mnemonics.map((mnemonic, i) => (
                        <li key={i} className="text-sm">{mnemonic}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Sections */}
            {cheatsheet.content.sections.map((section) => (
              <div key={section.id} className="space-y-3">
                <h3 className="font-bold text-lg">{section.title}</h3>
                {section.subsections.map((subsection) => (
                  <div key={subsection.id} className="ml-4 space-y-2">
                    <h4 className="font-semibold text-sm">{subsection.title}</h4>
                    <p className="text-sm text-muted-foreground">{subsection.content}</p>

                    {subsection.keyTerms && subsection.keyTerms.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {subsection.keyTerms.map((term, i) => (
                          <span
                            key={i}
                            className="text-xs px-2 py-1 rounded-full bg-primary/10 text-primary"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    )}

                    {subsection.memoryAid && (
                      <div className="mt-2 p-2 bg-yellow-500/10 border border-yellow-500/20 rounded text-sm">
                        <p className="font-semibold text-xs text-yellow-700 dark:text-yellow-400 mb-1">
                          💡 Memory Aid
                        </p>
                        <p className="text-sm">{subsection.memoryAid}</p>
                      </div>
                    )}

                    {subsection.examples && subsection.examples.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {subsection.examples.map((example, i) => (
                          <div
                            key={i}
                            className="p-2 bg-blue-500/10 border border-blue-500/20 rounded text-sm"
                          >
                            <p className="font-semibold text-xs text-blue-700 dark:text-blue-400 mb-1">
                              Example: {example.title}
                            </p>
                            <p className="text-sm">{example.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // HISTORY MODE - Show all saved cheatsheets
  if (viewMode === "history") {
    return (
      <div className="flex flex-col gap-6 max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Icon icon="lucide:history" className="size-6" />
              Saved Cheatsheets
            </h1>
            <p className="text-muted-foreground">
              {savedCheatsheets.length} cheatsheet{savedCheatsheets.length !== 1 ? "s" : ""} saved
            </p>
          </div>
          <Button onClick={() => setViewMode("input")} variant="outline">
            <Icon icon="lucide:plus" className="size-4 mr-2" />
            New Cheatsheet
          </Button>
        </div>

        {/* Loading state */}
        {isLoadingSets && (
          <div className="flex items-center justify-center h-64">
            <Spinner className="size-8" />
          </div>
        )}

        {/* Empty state */}
        {!isLoadingSets && savedCheatsheets.length === 0 && (
          <div className="rounded-xl border-2 border-dashed border-border p-12 text-center">
            <Icon icon="lucide:inbox" className="size-12 mx-auto mb-3 text-muted-foreground" />
            <p className="font-semibold mb-2">No cheatsheets yet</p>
            <p className="text-muted-foreground mb-4">Generate your first cheatsheet to get started</p>
            <Button onClick={() => setViewMode("input")}>
              <Icon icon="lucide:book-open" className="size-4 mr-2" />
              Create First Cheatsheet
            </Button>
          </div>
        )}

        {/* Cheatsheets grid */}
        {!isLoadingSets && savedCheatsheets.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedCheatsheets.map((sheet) => (
              <div
                key={sheet.id}
                className="rounded-xl border bg-card p-6 space-y-3 hover:shadow-md transition-shadow"
              >
                <div>
                  <h3 className="font-bold line-clamp-2">{sheet.title}</h3>
                  {sheet.subject && (
                    <p className="text-sm text-muted-foreground">{sheet.subject}</p>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  {sheet.content.sections.length} sections
                </p>

                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    onClick={() => openCheatsheetEditor(sheet.id)}
                    className="flex-1"
                  >
                    <Icon icon="lucide:edit" className="size-4 mr-1" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openDeleteDialog(sheet.id)}
                  >
                    <Icon icon="lucide:trash-2" className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Cheatsheet</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this cheatsheet? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDeleteSheet} className="bg-destructive hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  return null
}
