import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import {
  getCheatsheet,
  updateCheatsheet,
  deleteCheatsheet,
  type CheatsheetData,
  type CheatsheetSection,
  type CheatsheetSubsection,
  type CheatsheetExample,
} from "@/lib/api/cheatsheet"
import { AuthProvider } from "@/hooks/use-auth"

function CheatsheetEditorContent({ id }: { id: string }) {
  const [cheatsheet, setCheatsheet] = useState<CheatsheetData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [title, setTitle] = useState("")
  const [subject, setSubject] = useState("")

  // Edit dialogs state
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null)
  const [editingSubsectionId, setEditingSubsectionId] = useState<string | null>(null)
  const [editingExampleIndex, setEditingExampleIndex] = useState<number | null>(null)

  // New item dialog state
  const [addingSectionOpen, setAddingSectionOpen] = useState(false)
  const [newSectionTitle, setNewSectionTitle] = useState("")
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)

  // Load cheatsheet
  useEffect(() => {
    if (!id) return

    const loadCheatsheet = async () => {
      try {
        const data = await getCheatsheet(id)
        setCheatsheet(data)
        setTitle(data.title)
        setSubject(data.subject || "")
      } catch (error) {
        toast.error("Failed to load cheatsheet", {
          description: error instanceof Error ? error.message : "Unknown error",
        })
        window.location.href = "/cheatsheet"
      } finally {
        setIsLoading(false)
      }
    }

    loadCheatsheet()
  }, [id])

  // Save cheatsheet changes
  const handleSave = async () => {
    if (!cheatsheet || !id) return

    setIsSaving(true)
    try {
      await updateCheatsheet(id, {
        title,
        subject,
        content: cheatsheet.content,
      })
      toast.success("Cheatsheet saved successfully")
    } catch (error) {
      toast.error("Failed to save cheatsheet", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsSaving(false)
    }
  }

  // Delete cheatsheet
  const handleDelete = async () => {
    if (!id) return

    try {
      await deleteCheatsheet(id)
      toast.success("Cheatsheet deleted")
      window.location.href = "/cheatsheet"
    } catch (error) {
      toast.error("Failed to delete cheatsheet", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    }
  }

  // Add new section
  const addSection = () => {
    if (!cheatsheet || !newSectionTitle.trim()) return

    const newSection: CheatsheetSection = {
      id: `section-${Date.now()}`,
      title: newSectionTitle,
      subsections: [],
    }

    setCheatsheet({
      ...cheatsheet,
      content: {
        ...cheatsheet.content,
        sections: [...cheatsheet.content.sections, newSection],
      },
    })

    setNewSectionTitle("")
    setAddingSectionOpen(false)
    toast.success("Section added")
  }

  // Add subsection to section
  const addSubsection = (sectionId: string) => {
    if (!cheatsheet) return

    setCheatsheet({
      ...cheatsheet,
      content: {
        ...cheatsheet.content,
        sections: cheatsheet.content.sections.map((section) => {
          if (section.id === sectionId) {
            return {
              ...section,
              subsections: [
                ...section.subsections,
                {
                  id: `subsection-${Date.now()}`,
                  title: "New Subsection",
                  content: "Enter your content here...",
                  keyTerms: [],
                  memoryAid: "",
                  examples: [],
                } as CheatsheetSubsection,
              ],
            }
          }
          return section
        }),
      },
    })
    toast.success("Subsection added")
  }

  // Update subsection
  const updateSubsection = (
    sectionId: string,
    subsectionId: string,
    updates: Partial<CheatsheetSubsection>
  ) => {
    if (!cheatsheet) return

    setCheatsheet({
      ...cheatsheet,
      content: {
        ...cheatsheet.content,
        sections: cheatsheet.content.sections.map((section) => {
          if (section.id === sectionId) {
            return {
              ...section,
              subsections: section.subsections.map((subsection) => {
                if (subsection.id === subsectionId) {
                  return { ...subsection, ...updates }
                }
                return subsection
              }),
            }
          }
          return section
        }),
      },
    })
  }

  // Delete subsection
  const deleteSubsection = (sectionId: string, subsectionId: string) => {
    if (!cheatsheet) return

    setCheatsheet({
      ...cheatsheet,
      content: {
        ...cheatsheet.content,
        sections: cheatsheet.content.sections
          .map((section) => {
            if (section.id === sectionId) {
              return {
                ...section,
                subsections: section.subsections.filter((s) => s.id !== subsectionId),
              }
            }
            return section
          })
          .filter((section) => section.subsections.length > 0),
      },
    })
    toast.success("Subsection deleted")
  }

  // Update example
  const updateExample = (
    sectionId: string,
    subsectionId: string,
    exampleIndex: number,
    updates: Partial<CheatsheetExample>
  ) => {
    if (!cheatsheet) return

    setCheatsheet({
      ...cheatsheet,
      content: {
        ...cheatsheet.content,
        sections: cheatsheet.content.sections.map((section) => {
          if (section.id === sectionId) {
            return {
              ...section,
              subsections: section.subsections.map((subsection) => {
                if (subsection.id === subsectionId && subsection.examples) {
                  return {
                    ...subsection,
                    examples: subsection.examples.map((example, i) => {
                      if (i === exampleIndex) {
                        return { ...example, ...updates }
                      }
                      return example
                    }),
                  }
                }
                return subsection
              }),
            }
          }
          return section
        }),
      },
    })
  }

  // Add example
  const addExample = (sectionId: string, subsectionId: string) => {
    if (!cheatsheet) return

    setCheatsheet({
      ...cheatsheet,
      content: {
        ...cheatsheet.content,
        sections: cheatsheet.content.sections.map((section) => {
          if (section.id === sectionId) {
            return {
              ...section,
              subsections: section.subsections.map((subsection) => {
                if (subsection.id === subsectionId) {
                  return {
                    ...subsection,
                    examples: [
                      ...(subsection.examples || []),
                      {
                        title: "New Example",
                        content: "Example content...",
                      },
                    ],
                  }
                }
                return subsection
              }),
            }
          }
          return section
        }),
      },
    })
    toast.success("Example added")
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner className="size-8" />
      </div>
    )
  }

  if (!cheatsheet) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground mb-4">Cheatsheet not found</p>
        <Button onClick={() => window.location.href = "/cheatsheet"}>Back to Cheatsheets</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-2xl font-bold"
            />
          </div>
          <div className="mt-3 space-y-2">
            <Label htmlFor="subject">Subject</Label>
            <Input
              id="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>
        <div className="flex gap-2 flex-col">
          <Button
            onClick={handleSave}
            disabled={isSaving}
            size="lg"
          >
            {isSaving ? (
              <>
                <Spinner className="size-4 mr-2" />
                Saving...
              </>
            ) : (
              <>
                <Icon icon="lucide:save" className="size-4 mr-2" />
                Save
              </>
            )}
          </Button>
          <Button variant="outline" onClick={() => window.location.href = "/cheatsheet"}>
            <Icon icon="lucide:arrow-left" className="size-4 mr-2" />
            Back
          </Button>
          <Button
            variant="destructive"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Icon icon="lucide:trash-2" className="size-4 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Editor Tabs */}
      <Tabs defaultValue="sections" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="sections">Content</TabsTrigger>
          <TabsTrigger value="quick-ref">Quick Reference</TabsTrigger>
        </TabsList>

        {/* Sections Tab */}
        <TabsContent value="sections" className="space-y-6">
          {/* Add Section Button */}
          <Button
            variant="outline"
            onClick={() => setAddingSectionOpen(true)}
            className="w-full"
          >
            <Icon icon="lucide:plus" className="size-4 mr-2" />
            Add Section
          </Button>

          {/* Sections */}
          {cheatsheet.content.sections.map((section) => (
            <div key={section.id} className="rounded-xl border bg-card p-6 space-y-4">
              <div className="space-y-2">
                <Label className="text-base">Section Title</Label>
                <Input
                  value={section.title}
                  onChange={(e) => {
                    setCheatsheet({
                      ...cheatsheet,
                      content: {
                        ...cheatsheet.content,
                        sections: cheatsheet.content.sections.map((s) => {
                          if (s.id === section.id) {
                            return { ...s, title: e.target.value }
                          }
                          return s
                        }),
                      },
                    })
                  }}
                />
              </div>

              {/* Subsections */}
              <div className="space-y-4 border-t pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold">Subsections</h4>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => addSubsection(section.id)}
                  >
                    <Icon icon="lucide:plus" className="size-3 mr-1" />
                    Add Subsection
                  </Button>
                </div>

                {section.subsections.map((subsection, idx) => (
                  <div
                    key={subsection.id}
                    className="ml-4 border-l-2 border-primary/30 pl-4 py-3 space-y-3"
                  >
                    <div className="space-y-2">
                      <Label className="text-sm">Subsection Title</Label>
                      <Input
                        value={subsection.title}
                        onChange={(e) =>
                          updateSubsection(section.id, subsection.id, {
                            title: e.target.value,
                          })
                        }
                        className="text-sm"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm">Content</Label>
                      <textarea
                        value={subsection.content}
                        onChange={(e) =>
                          updateSubsection(section.id, subsection.id, {
                            content: e.target.value,
                          })
                        }
                        className="w-full h-24 p-2 border border-border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm">Key Terms (comma-separated)</Label>
                      <Input
                        value={subsection.keyTerms?.join(", ") || ""}
                        onChange={(e) =>
                          updateSubsection(section.id, subsection.id, {
                            keyTerms: e.target.value.split(",").map((t) => t.trim()),
                          })
                        }
                        className="text-sm"
                        placeholder="e.g., Term1, Term2, Term3"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm">Memory Aid (Optional)</Label>
                      <Input
                        value={subsection.memoryAid || ""}
                        onChange={(e) =>
                          updateSubsection(section.id, subsection.id, {
                            memoryAid: e.target.value,
                          })
                        }
                        className="text-sm"
                        placeholder="Helpful mnemonic or memory technique..."
                      />
                    </div>

                    {/* Examples */}
                    <div className="space-y-3 border-t pt-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Examples</Label>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => addExample(section.id, subsection.id)}
                        >
                          <Icon icon="lucide:plus" className="size-3 mr-1" />
                          Add Example
                        </Button>
                      </div>

                      {subsection.examples?.map((example, exIdx) => (
                        <div
                          key={exIdx}
                          className="space-y-2 p-3 rounded-lg bg-muted"
                        >
                          <div className="flex items-center justify-between">
                            <Label className="text-xs">Example {exIdx + 1}</Label>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                const updated = [...(subsection.examples || [])]
                                updated.splice(exIdx, 1)
                                updateSubsection(section.id, subsection.id, {
                                  examples: updated,
                                })
                              }}
                            >
                              <Icon icon="lucide:trash-2" className="size-3 text-destructive" />
                            </Button>
                          </div>
                          <Input
                            value={example.title}
                            onChange={(e) =>
                              updateExample(section.id, subsection.id, exIdx, {
                                title: e.target.value,
                              })
                            }
                            placeholder="Example title"
                            className="text-xs"
                          />
                          <textarea
                            value={example.content}
                            onChange={(e) =>
                              updateExample(section.id, subsection.id, exIdx, {
                                content: e.target.value,
                              })
                            }
                            placeholder="Example content"
                            className="w-full h-16 p-2 border border-border rounded-lg text-xs resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Delete Subsection */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        deleteSubsection(section.id, subsection.id)
                      }
                      className="w-full text-destructive hover:text-destructive"
                    >
                      <Icon icon="lucide:trash-2" className="size-3 mr-2" />
                      Delete Subsection
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </TabsContent>

        {/* Quick Reference Tab */}
        <TabsContent value="quick-ref" className="space-y-6">
          <div className="rounded-xl border bg-card p-6 space-y-6">
            <div className="space-y-2">
              <Label>Formulas (one per line)</Label>
              <textarea
                value={cheatsheet.content.quickReference?.formulas?.join("\n") || ""}
                onChange={(e) => {
                  setCheatsheet({
                    ...cheatsheet,
                    content: {
                      ...cheatsheet.content,
                      quickReference: {
                        ...cheatsheet.content.quickReference,
                        formulas: e.target.value
                          .split("\n")
                          .filter((f) => f.trim()),
                      },
                    },
                  })
                }}
                className="w-full h-32 p-3 border border-border rounded-lg font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="e.g., E = mc²"
              />
            </div>

            <div className="space-y-2">
              <Label>Key Definitions (one per line)</Label>
              <textarea
                value={
                  cheatsheet.content.quickReference?.definitions?.join("\n") || ""
                }
                onChange={(e) => {
                  setCheatsheet({
                    ...cheatsheet,
                    content: {
                      ...cheatsheet.content,
                      quickReference: {
                        ...cheatsheet.content.quickReference,
                        definitions: e.target.value
                          .split("\n")
                          .filter((d) => d.trim()),
                      },
                    },
                  })
                }}
                className="w-full h-32 p-3 border border-border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="e.g., Photosynthesis: Process by which plants convert light into chemical energy"
              />
            </div>

            <div className="space-y-2">
              <Label>Mnemonics (one per line)</Label>
              <textarea
                value={
                  cheatsheet.content.quickReference?.mnemonics?.join("\n") || ""
                }
                onChange={(e) => {
                  setCheatsheet({
                    ...cheatsheet,
                    content: {
                      ...cheatsheet.content,
                      quickReference: {
                        ...cheatsheet.content.quickReference,
                        mnemonics: e.target.value
                          .split("\n")
                          .filter((m) => m.trim()),
                      },
                    },
                  })
                }}
                className="w-full h-32 p-3 border border-border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="e.g., PEMDAS: Parentheses, Exponents, Multiplication, Division, Addition, Subtraction"
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Add Section Dialog */}
      <Dialog open={addingSectionOpen} onOpenChange={setAddingSectionOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Section</DialogTitle>
            <DialogDescription>
              Create a new section to organize your cheatsheet content.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="Section title..."
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  addSection()
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddingSectionOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={addSection} disabled={!newSectionTitle.trim()}>
              Add Section
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Cheatsheet</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this cheatsheet? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function CheatsheetEditor(props: { id: string }) {
  return (
    <AuthProvider>
      <CheatsheetEditorContent {...props} />
    </AuthProvider>
  )
}
