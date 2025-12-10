import { useEffect, useRef } from "react"

interface VisualizerProps {
  analyser: AnalyserNode | null
  isActive: boolean
}

export function Visualizer({ analyser, isActive }: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Smoothed volume for gentle transitions (prevents flickering)
  const smoothedVolumeRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let animationId: number
    let time = 0
    
    // Smoothing factor: lower = smoother but slower response
    const SMOOTHING = 0.15

    // Data buffer for the analyser
    let dataArray: Uint8Array<ArrayBuffer> | null = null
    if (analyser) {
      dataArray = new Uint8Array(analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>
    }

    const draw = () => {
      time += 0.03 // Slower animation speed
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const centerX = canvas.width / 2
      const centerY = canvas.height / 2

      let rawVolume = 0

      // Calculate volume directly from analyser if available
      if (isActive && analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray)
        let sum = 0
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i]
        }
        const average = sum / dataArray.length
        rawVolume = Math.min(1, average / 128)
      }
      
      // Apply smoothing to prevent flickering
      smoothedVolumeRef.current += (rawVolume - smoothedVolumeRef.current) * SMOOTHING
      const volume = smoothedVolumeRef.current

      // If inactive or silent, draw dormant state
      if (!isActive || volume < 0.02) {
        // Fade out smoothly
        if (!isActive) {
          smoothedVolumeRef.current *= 0.9
        }
        
        ctx.beginPath()
        ctx.arc(centerX, centerY, 4, 0, Math.PI * 2)
        ctx.fillStyle = isActive ? "#a1a1aa" : "#52525b" // Zinc 400 vs 600
        ctx.fill()

        // Subtle outer ring
        ctx.beginPath()
        ctx.arc(centerX, centerY, 30, 0, Math.PI * 2)
        ctx.strokeStyle = "#27272a" // Zinc 800
        ctx.lineWidth = 1
        ctx.stroke()

        animationId = requestAnimationFrame(draw)
        return
      }

      // Draw active visualizer
      const baseRadius = 40
      // Volume affects radius (reduced multiplier for subtler effect)
      const dynamicRadius = baseRadius + volume * 50

      // Draw Glow (reduced opacity for subtler glow)
      const gradient = ctx.createRadialGradient(
        centerX,
        centerY,
        baseRadius * 0.5,
        centerX,
        centerY,
        dynamicRadius * 1.3
      )
      gradient.addColorStop(0, `rgba(250, 250, 250, ${0.05 + volume * 0.05})`)
      gradient.addColorStop(1, "rgba(250, 250, 250, 0)")

      ctx.beginPath()
      ctx.arc(centerX, centerY, dynamicRadius * 1.3, 0, Math.PI * 2)
      ctx.fillStyle = gradient
      ctx.fill()

      // Draw Waveform-like circles
      ctx.strokeStyle = `rgba(250, 250, 250, ${0.6 + volume * 0.4})`
      ctx.lineWidth = 1.5

      // Create a blobby shape (reduced wave amplitude)
      ctx.beginPath()
      for (let i = 0; i <= 360; i += 5) {
        const angle = (i * Math.PI) / 180
        // Perturb radius based on volume and time (reduced multiplier)
        const wave = Math.sin(i * 0.12 + time) * (volume * 15)
        const r = dynamicRadius + wave
        const x = centerX + r * Math.cos(angle)
        const y = centerY + r * Math.sin(angle)

        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.stroke()

      // Inner core (subtler size change)
      ctx.beginPath()
      ctx.arc(centerX, centerY, 4 + volume * 6, 0, Math.PI * 2)
      ctx.fillStyle = "#fafafa"
      ctx.fill()

      animationId = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(animationId)
    }
  }, [isActive, analyser]) // Re-bind if analyser instance changes

  return (
    <div className="flex justify-center items-center">
      <canvas
        ref={canvasRef}
        width={300}
        height={300}
        className="w-[200px] h-[200px]"
      />
    </div>
  )
}
