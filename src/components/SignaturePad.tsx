"use client"

import { useState, useRef, useEffect, useCallback } from 'react'
import { Button } from './ui/Button'

interface SignaturePadProps {
  onSignatureChange: (signatureDataUrl: string | null) => void
  width?: number
  height?: number
}

type SignatureMode = 'draw' | 'type'

export function SignaturePad({
  onSignatureChange,
  width = 400,
  height = 200,
}: SignaturePadProps) {
  const [mode, setMode] = useState<SignatureMode>('draw')
  const [isDrawing, setIsDrawing] = useState(false)
  const [typedSignature, setTypedSignature] = useState('')
  const [hasDrawnContent, setHasDrawnContent] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  // Initialize canvas
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Set up canvas for high DPI displays
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.scale(dpr, dpr)

    // Initialize with white background
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
  }, [width, height])

  const getCanvasCoordinates = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return null

      const rect = canvas.getBoundingClientRect()
      let clientX: number, clientY: number

      if ('touches' in e) {
        clientX = e.touches[0].clientX
        clientY = e.touches[0].clientY
      } else {
        clientX = e.clientX
        clientY = e.clientY
      }

      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      }
    },
    []
  )

  const startDrawing = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
      e.preventDefault()
      const point = getCanvasCoordinates(e)
      if (!point) return

      setIsDrawing(true)
      lastPointRef.current = point
    },
    [getCanvasCoordinates]
  )

  const draw = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
      e.preventDefault()
      if (!isDrawing) return

      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return

      const point = getCanvasCoordinates(e)
      if (!point || !lastPointRef.current) return

      ctx.beginPath()
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y)
      ctx.lineTo(point.x, point.y)
      ctx.strokeStyle = '#000000'
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.stroke()

      lastPointRef.current = point
      setHasDrawnContent(true)
    },
    [isDrawing, getCanvasCoordinates]
  )

  const stopDrawing = useCallback(() => {
    if (isDrawing && hasDrawnContent) {
      setIsDrawing(false)
      lastPointRef.current = null

      // Export signature
      const canvas = canvasRef.current
      if (canvas) {
        const dataUrl = canvas.toDataURL('image/png')
        onSignatureChange(dataUrl)
      }
    } else {
      setIsDrawing(false)
      lastPointRef.current = null
    }
  }, [isDrawing, hasDrawnContent, onSignatureChange])

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(dpr, dpr)

    setHasDrawnContent(false)
    onSignatureChange(null)
  }, [onSignatureChange])

  const clearTyped = useCallback(() => {
    setTypedSignature('')
    onSignatureChange(null)
  }, [onSignatureChange])

  // Generate signature image from typed text
  const generateTypedSignature = useCallback(() => {
    if (!typedSignature.trim()) {
      onSignatureChange(null)
      return
    }

    // Create an off-screen canvas for the typed signature
    const canvas = document.createElement('canvas')
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.scale(dpr, dpr)

    // White background
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)

    // Draw the signature text
    ctx.fillStyle = '#000000'
    ctx.font = `italic 48px "Dancing Script", "Brush Script MT", cursive`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    // Measure text to potentially scale down if too wide
    const textMetrics = ctx.measureText(typedSignature)
    const maxWidth = width - 40 // padding
    if (textMetrics.width > maxWidth) {
      const scale = maxWidth / textMetrics.width
      ctx.font = `italic ${Math.floor(48 * scale)}px "Dancing Script", "Brush Script MT", cursive`
    }

    ctx.fillText(typedSignature, width / 2, height / 2)

    const dataUrl = canvas.toDataURL('image/png')
    onSignatureChange(dataUrl)
  }, [typedSignature, width, height, onSignatureChange])

  // Update signature when typed text changes
  useEffect(() => {
    if (mode === 'type') {
      generateTypedSignature()
    }
  }, [typedSignature, mode, generateTypedSignature])

  const handleModeChange = useCallback(
    (newMode: SignatureMode) => {
      if (newMode === mode) return

      // Clear when switching modes
      if (mode === 'draw') {
        clearCanvas()
      } else {
        clearTyped()
      }

      setMode(newMode)
    },
    [mode, clearCanvas, clearTyped]
  )

  return (
    <div className="w-full">
      {/* Mode tabs */}
      <div className="flex border-b border-gray-200 mb-4">
        <button
          onClick={() => handleModeChange('draw')}
          className={`
            flex-1 py-2 px-4 text-sm font-medium text-center
            border-b-2 transition-colors
            ${
              mode === 'draw'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }
          `}
        >
          <div className="flex items-center justify-center gap-2">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
              />
            </svg>
            Draw
          </div>
        </button>
        <button
          onClick={() => handleModeChange('type')}
          className={`
            flex-1 py-2 px-4 text-sm font-medium text-center
            border-b-2 transition-colors
            ${
              mode === 'type'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }
          `}
        >
          <div className="flex items-center justify-center gap-2">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
            Type
          </div>
        </button>
      </div>

      {/* Signature area */}
      {mode === 'draw' ? (
        <div className="relative">
          <canvas
            ref={canvasRef}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
            onTouchStart={startDrawing}
            onTouchMove={draw}
            onTouchEnd={stopDrawing}
            className="border border-gray-300 rounded-lg cursor-crosshair touch-none"
            style={{ width, height }}
          />

          {/* Placeholder text */}
          {!hasDrawnContent && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <p className="text-gray-400 text-sm">Sign here</p>
            </div>
          )}

          {/* Clear button */}
          <div className="mt-3 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={clearCanvas}
              disabled={!hasDrawnContent}
            >
              Clear
            </Button>
          </div>
        </div>
      ) : (
        <div>
          {/* Type input */}
          <input
            type="text"
            value={typedSignature}
            onChange={(e) => setTypedSignature(e.target.value)}
            placeholder="Type your name"
            className="w-full px-4 py-3 text-lg border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          {/* Preview */}
          <div
            className="mt-4 border border-gray-300 rounded-lg bg-white flex items-center justify-center"
            style={{ width, height }}
          >
            {typedSignature ? (
              <p
                className="signature-text text-4xl text-gray-900"
                style={{ fontFamily: '"Dancing Script", "Brush Script MT", cursive' }}
              >
                {typedSignature}
              </p>
            ) : (
              <p className="text-gray-400 text-sm">Preview will appear here</p>
            )}
          </div>

          {/* Clear button */}
          <div className="mt-3 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={clearTyped}
              disabled={!typedSignature}
            >
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export type { SignaturePadProps }
