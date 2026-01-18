import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { AuthProvider } from "@/hooks/use-auth"

// Base instruction to preserve identity
const IDENTITY_PRESERVATION = `CRITICAL: You MUST preserve the person's identity exactly:
- Keep the EXACT same face (facial features, face shape, eyes, nose, mouth, eyebrows)
- Keep the EXACT same skin tone and complexion
- Keep the EXACT same hairstyle, hair color, and hair length
- Keep the EXACT same body type and proportions
- Keep the EXACT same pose, posture, and body position
- Keep the EXACT same background and lighting
- Keep any accessories like glasses, earrings, etc.
- ONLY change the clothing/outfit as specified
- The result must look like THE SAME PERSON wearing different clothes`

const TRANSFORM_STYLES = [
  { id: "feminine-casual", label: "女裝 - 休閒", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: feminine casual clothing - a cute blouse, cardigan, or casual dress with soft colors. Keep everything else identical.` },
  { id: "feminine-elegant", label: "女裝 - 優雅", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: an elegant feminine outfit - a beautiful evening dress or formal attire. Keep everything else identical.` },
  { id: "feminine-cute", label: "女裝 - 可愛", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: cute kawaii style feminine clothing with pastel colors, ribbons, or frills. Keep everything else identical.` },
  { id: "maid", label: "女僕裝", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: a classic French maid outfit with black dress, white apron, and maid headpiece. Keep everything else identical.` },
  { id: "schoolgirl", label: "JK 制服", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: a Japanese high school girl uniform (sailor fuku or blazer style with pleated skirt). Keep everything else identical.` },
  { id: "gothic-lolita", label: "Gothic Lolita", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: a gothic lolita dress with black/dark colors, lace details, petticoat, and Victorian style elements. Keep everything else identical.` },
  { id: "hanfu", label: "漢服", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: traditional Chinese Hanfu with flowing robes and elegant draping. Keep everything else identical.` },
  { id: "kimono", label: "和服", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: a traditional Japanese kimono with obi belt. Keep everything else identical.` },
  { id: "wedding-dress", label: "婚紗", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: a beautiful white wedding dress/gown. Keep everything else identical.` },
  { id: "cheongsam", label: "旗袍", prompt: `${IDENTITY_PRESERVATION}\n\nChange ONLY the clothing to: a traditional Chinese cheongsam/qipao dress. Keep everything else identical.` },
] as const

function BoyToGirlContent() {
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [resultImage, setResultImage] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [selectedStyle, setSelectedStyle] = useState<string>("feminine-casual")
  const [customPrompt, setCustomPrompt] = useState<string>("")

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file")
      return
    }

    // Check file size (max 50MB for OpenAI)
    if (file.size > 50 * 1024 * 1024) {
      toast.error("Image too large", { description: "Maximum size is 50MB" })
      return
    }

    setSelectedFile(file)
    const reader = new FileReader()
    reader.onload = (event) => {
      setSelectedImage(event.target?.result as string)
      setResultImage(null)
    }
    reader.readAsDataURL(file)
    
    e.target.value = ""
  }, [])

  const transformImage = async () => {
    if (!selectedImage || !selectedFile) {
      toast.warning("Please upload an image first")
      return
    }

    // Get OpenAI API key and base URL
    const apiKey = localStorage.getItem("openai-api-key")
    if (!apiKey) {
      toast.error("OpenAI API key required", { 
        description: "This feature requires an OpenAI API key. Set it in Settings." 
      })
      return
    }

    // Check for custom base URL
    const useCustomUrl = localStorage.getItem("use-custom-url") === "true"
    const customBaseUrl = localStorage.getItem("openai-base-url") || ""
    
    // Build base URL - remove /chat/completions if present, use /images/edits
    let baseUrl = "https://api.openai.com/v1"
    if (useCustomUrl && customBaseUrl) {
      baseUrl = customBaseUrl
        .replace(/\/chat\/completions\/?$/, "")
        .replace(/\/v1\/?$/, "/v1")
      if (!baseUrl.endsWith("/v1")) {
        baseUrl = baseUrl.replace(/\/$/, "") + "/v1"
      }
    }

    setIsLoading(true)
    setResultImage(null)

    try {
      // Get the prompt
      const style = TRANSFORM_STYLES.find(s => s.id === selectedStyle)
      const prompt = customPrompt.trim() || style?.prompt || "Transform this person's clothing"

      // Use FormData for image upload (OpenAI images/edits requires multipart/form-data)
      const formData = new FormData()
      formData.append("model", "gpt-image-1")
      formData.append("image", selectedFile)
      formData.append("prompt", prompt)
      formData.append("n", "1")
      formData.append("size", "1024x1024")

      // Call OpenAI Image Edit API
      const response = await fetch(`${baseUrl}/images/edits`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
        },
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error("API Error:", errorData)
        toast.error("API Error", { description: errorData.error?.message || "Failed to edit image" })
        return
      }

      const data = await response.json()
      
      if (data.data?.[0]?.b64_json) {
        setResultImage(`data:image/png;base64,${data.data[0].b64_json}`)
        toast.success("Image transformed!")
      } else if (data.data?.[0]?.url) {
        setResultImage(data.data[0].url)
        toast.success("Image transformed!")
      } else {
        toast.error("No image in response")
      }
    } catch (error) {
      console.error("Error:", error)
      toast.error("Failed to transform image", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const downloadResult = () => {
    if (!resultImage) return
    
    const link = document.createElement("a")
    link.href = resultImage
    link.download = `transformed_${Date.now()}.png`
    link.click()
    toast.success("Image downloaded!")
  }

  const clearAll = () => {
    setSelectedImage(null)
    setSelectedFile(null)
    setResultImage(null)
    setCustomPrompt("")
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-semibold">👗 Boy to Girl</h2>
        <p className="text-muted-foreground">Upload a photo and transform to a girl XD</p>
      </div>

      {/* Main Content */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Upload & Settings */}
        <div className="space-y-4">
          {/* Upload Area */}
          {!selectedImage ? (
            <label className="flex flex-col items-center justify-center gap-4 p-12 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-all">
              <Icon icon="lucide:upload" className="size-12 text-muted-foreground" />
              <div className="text-center">
                <p className="font-medium">Upload a photo</p>
                <p className="text-sm text-muted-foreground">PNG, JPG, WebP (max 50MB)</p>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
          ) : (
            <div className="relative">
              <img
                src={selectedImage}
                alt="Original"
                className="w-full rounded-xl border object-contain max-h-[400px]"
              />
              <Button
                variant="destructive"
                size="icon"
                className="absolute top-2 right-2"
                onClick={clearAll}
              >
                <Icon icon="lucide:x" className="size-4" />
              </Button>
              <p className="text-xs text-muted-foreground text-center mt-2">Original</p>
            </div>
          )}

          {/* Style Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Transform Style</label>
            <Select value={selectedStyle} onValueChange={setSelectedStyle}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRANSFORM_STYLES.map((style) => (
                  <SelectItem key={style.id} value={style.id}>
                    {style.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Custom Prompt */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Custom Prompt (optional)</label>
            <textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Leave empty to use the selected style, or enter your own prompt..."
              className="w-full min-h-[80px] rounded-lg border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
            />
          </div>

          {/* Transform Button */}
          <Button
            onClick={transformImage}
            disabled={isLoading || !selectedImage}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Spinner className="mr-2" />
                Transforming... (may take up to 2 min)
              </>
            ) : (
              <>
                <Icon icon="lucide:sparkles" className="mr-2 size-4" />
                Transform Image
              </>
            )}
          </Button>
        </div>

        {/* Right: Result */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Result</h3>
            {resultImage && (
              <Button variant="outline" size="sm" onClick={downloadResult}>
                <Icon icon="lucide:download" className="mr-2 size-4" />
                Download
              </Button>
            )}
          </div>

          {resultImage ? (
            <img
              src={resultImage}
              alt="Transformed"
              className="w-full rounded-xl border object-contain max-h-[500px]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 p-12 rounded-xl border-2 border-dashed text-muted-foreground">
              <Icon icon="lucide:image" className="size-12" />
              <p className="text-sm">Transformed image will appear here</p>
            </div>
          )}
        </div>
      </div>

      {/* Warning */}
      <div className="text-xs text-muted-foreground text-center space-y-1">
        <p>⚠️ This feature requires an <strong>OpenAI API key</strong> with gpt-image-1 access</p>
        <p>Uses your custom base URL if configured in Settings. Edits the uploaded image to transform clothing.</p>
      </div>
    </div>
  )
}

export function BoyToGirl() {
  return (
    <AuthProvider>
      <BoyToGirlContent />
    </AuthProvider>
  )
}
