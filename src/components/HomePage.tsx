import { Sparkles } from "lucide-react"
import { useState, useEffect } from "react"

function TypewriterText({ text, delay = 0, speed = 30 }: { text: string; delay?: number; speed?: number }) {
  const [displayedText, setDisplayedText] = useState("")
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const startTimeout = setTimeout(() => setStarted(true), delay)
    return () => clearTimeout(startTimeout)
  }, [delay])

  useEffect(() => {
    if (!started) return
    
    if (displayedText.length < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText(text.slice(0, displayedText.length + 1))
      }, speed)
      return () => clearTimeout(timeout)
    }
  }, [displayedText, text, started, speed])

  return (
    <span>
      {displayedText}
      {displayedText.length < text.length && started && (
        <span className="animate-pulse">|</span>
      )}
    </span>
  )
}

export function HomePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      {/* Hero Section */}
      <div className="text-center space-y-6 animate-fade-in">
        <div className="flex items-center justify-center gap-2 mb-4">
          <Sparkles className="size-8 text-primary animate-pulse" />
        </div>
        
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight animate-slide-up">
          Welcome to{" "}
          <span className="bg-gradient-to-r from-primary to-purple-500 bg-clip-text text-transparent">
            LK AI
          </span>
        </h1>
        
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          <TypewriterText 
            text="Your AI companion to help make your learning process more effective and efficient."
            delay={500}
            speed={25}
          />
        </p>
        <p className="text-md text-muted-foreground max-w-2xl mx-auto min-h-[3rem]">
          <TypewriterText 
            text="This Cheap, Fast, and Secure AI tool is designed to assist and one shot all the Assignment, Homework and Project work. All the stuff is just under 50$ per month."
            delay={3500}
            speed={20}
          />
        </p>
      </div>
    </div>
  )
}
