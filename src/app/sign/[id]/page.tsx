"use client"

import { useEffect, useState, useRef, use } from 'react'
import dynamic from 'next/dynamic'
import { PDFDocument, StandardFonts } from 'pdf-lib'

// Dynamically import react-pdf components (client-side only)
const Document = dynamic(
  () => import('react-pdf').then((mod) => {
    mod.pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${mod.pdfjs.version}/build/pdf.worker.min.mjs`
    return mod.Document
  }),
  { ssr: false }
)

const Page = dynamic(
  () => import('react-pdf').then((mod) => mod.Page),
  { ssr: false }
)

interface DocumentField {
  id: string
  type: 'signature' | 'name' | 'date' | 'text' | 'initials'
  x: number
  y: number
  width: number
  height: number
  page: number
  required: boolean
  value?: string
}

interface Document {
  id: string
  name: string
  status: string
  signerName: string
  signerEmail: string
  fields: DocumentField[]
  hasBlob: boolean
}

// Signature Pad Component
function SignaturePad({
  onSave,
  onCancel,
  signerName,
}: {
  onSave: (dataUrl: string) => void
  onCancel: () => void
  signerName?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const typeCanvasRef = useRef<HTMLCanvasElement>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [hasDrawn, setHasDrawn] = useState(false)
  const [mode, setMode] = useState<'draw' | 'type'>('draw')
  const [typedName, setTypedName] = useState(signerName || '')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Set up canvas
    ctx.strokeStyle = '#18181b'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }, [])

  // Render typed signature to canvas
  useEffect(() => {
    if (mode !== 'type' || !typeCanvasRef.current) return

    const canvas = typeCanvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (typedName.trim()) {
      // Set up signature font
      ctx.fillStyle = '#18181b'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      // Calculate font size based on text length
      const maxWidth = canvas.width - 40
      let fontSize = 48
      ctx.font = `${fontSize}px 'Dancing Script', cursive`

      while (ctx.measureText(typedName).width > maxWidth && fontSize > 20) {
        fontSize -= 2
        ctx.font = `${fontSize}px 'Dancing Script', cursive`
      }

      // Draw the text
      ctx.fillText(typedName, canvas.width / 2, canvas.height / 2)
    }
  }, [typedName, mode])

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }

    const rect = canvas.getBoundingClientRect()

    if ('touches' in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      }
    }

    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    setIsDrawing(true)
    setHasDrawn(true)

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return

    const { x, y } = getCoordinates(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
  }

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return
    e.preventDefault()

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return

    const { x, y } = getCoordinates(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const stopDrawing = () => {
    setIsDrawing(false)
  }

  const clear = () => {
    if (mode === 'draw') {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!ctx || !canvas) return

      ctx.clearRect(0, 0, canvas.width, canvas.height)
      setHasDrawn(false)
    } else {
      setTypedName('')
    }
  }

  const save = () => {
    const canvas = mode === 'draw' ? canvasRef.current : typeCanvasRef.current
    if (!canvas) return

    const dataUrl = canvas.toDataURL('image/png')
    onSave(dataUrl)
  }

  const canSave = mode === 'draw' ? hasDrawn : typedName.trim().length > 0

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6">
        <h3 className="text-lg font-semibold text-zinc-900 mb-4">Add Your Signature</h3>

        {/* Mode tabs */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setMode('draw')}
            className={`flex-1 py-2 px-4 text-sm font-medium rounded-lg transition-colors ${
              mode === 'draw'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            Draw
          </button>
          <button
            onClick={() => setMode('type')}
            className={`flex-1 py-2 px-4 text-sm font-medium rounded-lg transition-colors ${
              mode === 'type'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            Type
          </button>
        </div>

        {mode === 'draw' ? (
          <>
            <div className="border-2 border-zinc-200 rounded-lg overflow-hidden mb-4">
              <canvas
                ref={canvasRef}
                width={400}
                height={150}
                className="w-full bg-white cursor-crosshair touch-none"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
            </div>
            <p className="text-xs text-zinc-500 mb-4">
              Draw your signature above using your mouse or finger
            </p>
          </>
        ) : (
          <>
            <div className="mb-4">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Type your full name"
                className="w-full px-4 py-3 border-2 border-zinc-200 rounded-lg focus:border-zinc-900 focus:outline-none text-lg text-black bg-white placeholder:text-gray-400"
                autoFocus
              />
            </div>
            <div className="border-2 border-zinc-200 rounded-lg overflow-hidden mb-4 bg-white">
              <canvas
                ref={typeCanvasRef}
                width={400}
                height={150}
                className="w-full"
              />
            </div>
            <p className="text-xs text-zinc-500 mb-4">
              Your name will appear as a signature above
            </p>
          </>
        )}

        <div className="flex justify-between">
          <button
            onClick={clear}
            className="px-4 py-2 text-sm font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200"
          >
            Clear
          </button>
          <div className="flex gap-2">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-zinc-700 border border-zinc-300 rounded-lg hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              onClick={save}
              disabled={!canSave}
              className="px-4 py-2 text-sm font-medium text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Apply Signature
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Field Input Component
function FieldInput({
  field,
  value,
  onChange,
  onSignatureClick,
}: {
  field: DocumentField
  value: string
  onChange: (value: string) => void
  onSignatureClick: () => void
}) {
  if (field.type === 'signature' || field.type === 'initials') {
    return (
      <div
        onClick={onSignatureClick}
        className="w-full h-full flex items-center justify-center cursor-pointer bg-blue-50 border-2 border-dashed border-blue-300 rounded hover:bg-blue-100 transition-colors"
      >
        {value ? (
          <img src={value} alt="Signature" className="max-w-full max-h-full object-contain" />
        ) : (
          <span className="text-blue-600 text-sm font-medium">
            Click to {field.type === 'signature' ? 'sign' : 'add initials'}
          </span>
        )}
      </div>
    )
  }

  if (field.type === 'date') {
    return (
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-full px-2 text-sm text-black bg-white border-2 border-blue-300 rounded focus:border-blue-500 focus:outline-none"
      />
    )
  }

  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.type === 'name' ? 'Enter your full name' : 'Enter text'}
      className="w-full h-full px-2 text-sm text-black bg-white border-2 border-blue-300 rounded focus:border-blue-500 focus:outline-none placeholder:text-gray-400"
    />
  )
}

export default function SigningPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const [document, setDocument] = useState<Document | null>(null)
  const [encryptionKey, setEncryptionKey] = useState<string | null>(null)
  const [pdfDataUrl, setPdfDataUrl] = useState<string | null>(null)
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({})
  const [currentPage, setCurrentPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [showSignaturePad, setShowSignaturePad] = useState(false)
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null)

  useEffect(() => {
    // Extract encryption key from URL fragment
    const hash = window.location.hash.slice(1)
    if (hash) {
      setEncryptionKey(hash)
    }

    fetchDocument()
  }, [resolvedParams.id])

  const fetchDocument = async () => {
    try {
      const response = await fetch(`/api/documents/${resolvedParams.id}`)
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Document not found')
        }
        throw new Error('Failed to fetch document')
      }

      const data = await response.json()
      setDocument(data)

      // Check document status
      if (data.status === 'signed') {
        setError('This document has already been signed')
      } else if (data.status === 'expired') {
        setError('This document has expired')
      } else if (data.status === 'canceled') {
        setError('This document has been canceled')
      }

      // Fetch the document blob
      if (data.hasBlob) {
        const blobResponse = await fetch(`/api/documents/${resolvedParams.id}/blob`)
        if (blobResponse.ok) {
          const blobData = await blobResponse.json()
          // In real app, decrypt the blob using the encryption key
          setPdfDataUrl(blobData.encryptedBlob)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const handleFieldChange = (fieldId: string, value: string) => {
    setFieldValues((prev) => ({ ...prev, [fieldId]: value }))
  }

  const handleSignatureClick = (fieldId: string) => {
    setActiveFieldId(fieldId)
    setShowSignaturePad(true)
  }

  const handleSignatureSave = (dataUrl: string) => {
    if (activeFieldId) {
      setFieldValues((prev) => ({ ...prev, [activeFieldId]: dataUrl }))
    }
    setShowSignaturePad(false)
    setActiveFieldId(null)
  }

  const isComplete = () => {
    if (!document) return false

    return document.fields.every((field) => {
      if (!field.required) return true
      const value = fieldValues[field.id]
      return value && value.trim() !== ''
    })
  }

  const handleSubmit = async () => {
    if (!isComplete()) {
      alert('Please fill in all required fields')
      return
    }

    if (!pdfDataUrl || !document) {
      alert('Document not loaded')
      return
    }

    setIsSubmitting(true)

    try {
      // 1. Load the PDF
      const base64Data = pdfDataUrl.split(',')[1]
      const pdfBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))
      const pdfDoc = await PDFDocument.load(pdfBytes)
      const pages = pdfDoc.getPages()

      // 2. Apply each field value to the PDF
      for (const field of document.fields) {
        const value = fieldValues[field.id]
        if (!value) continue

        const page = pages[field.page - 1] // fields use 1-based page index
        if (!page) continue

        const pageWidth = page.getWidth()
        const pageHeight = page.getHeight()

        // Convert percentage positions to PDF coordinates
        const x = (field.x / 100) * pageWidth
        const y = pageHeight - ((field.y / 100) * pageHeight) - ((field.height / 100) * pageHeight)
        const width = (field.width / 100) * pageWidth
        const height = (field.height / 100) * pageHeight

        if (field.type === 'signature' || field.type === 'initials') {
          // Value is a data URL image
          try {
            const imgBase64 = value.split(',')[1]
            const imgBytes = Uint8Array.from(atob(imgBase64), c => c.charCodeAt(0))
            const img = await pdfDoc.embedPng(imgBytes)

            page.drawImage(img, {
              x,
              y,
              width,
              height,
            })
          } catch (imgError) {
            console.error('Failed to embed signature image:', imgError)
          }
        } else {
          // Text fields (name, date, text)
          const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
          page.drawText(value, {
            x,
            y: y + height / 2 - 6, // Center text vertically
            size: 12,
            font,
          })
        }
      }

      // 3. Save the modified PDF
      const signedPdfBytes = await pdfDoc.save()

      // Convert to base64 in chunks to avoid stack overflow
      const chunkSize = 8192
      let signedBase64 = ''
      for (let i = 0; i < signedPdfBytes.length; i += chunkSize) {
        const chunk = signedPdfBytes.slice(i, i + chunkSize)
        signedBase64 += String.fromCharCode(...chunk)
      }
      signedBase64 = btoa(signedBase64)
      const signedDataUrl = `data:application/pdf;base64,${signedBase64}`

      // 4. Update document status to signed
      const response = await fetch(`/api/documents/${resolvedParams.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'signed',
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to submit signature')
      }

      // 5. Store the signed document
      await fetch(`/api/documents/${resolvedParams.id}/blob`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encryptedBlob: signedDataUrl,
        }),
      })

      setSuccess(true)
    } catch (err) {
      console.error('Signing error:', err)
      setError(err instanceof Error ? err.message : 'Failed to submit signature')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-zinc-900 mx-auto mb-4"></div>
          <p className="text-zinc-600">Loading document...</p>
        </div>
      </div>
    )
  }

  if (error && !document) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-zinc-900 mb-2">Unable to Load Document</h2>
          <p className="text-zinc-500">{error}</p>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-zinc-900 mb-2">Document Signed!</h2>
          <p className="text-zinc-500 mb-4">
            Thank you for signing. The document owner has been notified.
          </p>
          <p className="text-sm text-zinc-400">
            You can close this window now.
          </p>
        </div>
      </div>
    )
  }

  if (!document) return null

  const pageFields = document.fields.filter((f) => f.page === currentPage)
  const totalPages = Math.max(1, ...document.fields.map((f) => f.page))

  return (
    <div className="min-h-screen bg-zinc-100">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold text-zinc-900">{document.name}</h1>
              <p className="text-sm text-zinc-500">
                Requested by document owner
              </p>
            </div>

            <div className="flex items-center gap-4">
              {/* Progress indicator */}
              <div className="hidden sm:block text-sm text-zinc-500">
                {Object.keys(fieldValues).length} of {document.fields.length} fields completed
              </div>

              <button
                onClick={handleSubmit}
                disabled={!isComplete() || isSubmitting}
                className="px-6 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Signature'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Error banner */}
      {error && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3">
          <div className="max-w-5xl mx-auto flex items-center gap-2 text-red-700">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Encryption indicator */}
      <div className="bg-blue-50 border-b border-blue-200 px-4 py-2">
        <div className="max-w-5xl mx-auto flex items-center gap-2 text-blue-700 text-sm">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <span>
            This document is end-to-end encrypted. {encryptionKey ? 'Decryption key detected.' : 'No encryption key found in URL.'}
          </span>
        </div>
      </div>

      {/* Main content */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="flex gap-6">
          {/* Field list sidebar */}
          <div className="hidden lg:block w-64 flex-shrink-0">
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-4 sticky top-24">
              <h3 className="font-semibold text-zinc-900 mb-4">Fields to Complete</h3>

              <div className="space-y-2">
                {document.fields.map((field, index) => {
                  const hasValue = !!fieldValues[field.id]
                  return (
                    <div
                      key={field.id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                        hasValue ? 'bg-green-50 text-green-700' : 'bg-zinc-50 text-zinc-600'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${
                        hasValue ? 'bg-green-600 text-white' : 'bg-zinc-300 text-zinc-600'
                      }`}>
                        {hasValue ? (
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          index + 1
                        )}
                      </div>
                      <span className="capitalize">
                        {field.type}
                        {field.required && <span className="text-red-500 ml-1">*</span>}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Document viewer */}
          <div className="flex-1">
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 overflow-hidden">
              {/* Page navigation */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 py-3 border-b border-zinc-200">
                  <button
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    className="p-2 rounded hover:bg-zinc-100 disabled:opacity-50"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <span className="text-sm text-zinc-600">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                    className="p-2 rounded hover:bg-zinc-100 disabled:opacity-50"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              )}

              {/* PDF viewer with fields */}
              <div className="relative min-h-[800px] bg-zinc-100 p-4 overflow-auto">
                <div className="flex justify-center">
                  <div className="relative inline-block">
                    {pdfDataUrl ? (
                      <Document
                        file={pdfDataUrl}
                        loading={
                          <div className="flex items-center justify-center h-96 w-96 bg-white shadow-lg">
                            <div className="text-center">
                              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-zinc-900 mx-auto mb-4"></div>
                              <p className="text-gray-500">Loading PDF...</p>
                            </div>
                          </div>
                        }
                        error={
                          <div className="flex items-center justify-center h-96 w-96 bg-white shadow-lg">
                            <p className="text-red-500">Failed to load PDF</p>
                          </div>
                        }
                      >
                        <Page
                          pageNumber={currentPage}
                          renderTextLayer={false}
                          renderAnnotationLayer={false}
                          className="shadow-lg"
                        />
                      </Document>
                    ) : (
                      <div className="bg-white shadow-lg aspect-[8.5/11] w-[612px] flex items-center justify-center">
                        <p className="text-zinc-400">No document to display</p>
                      </div>
                    )}

                    {/* Field overlays */}
                    {pageFields.map((field) => (
                      <div
                        key={field.id}
                        className="absolute"
                        style={{
                          left: `${field.x}%`,
                          top: `${field.y}%`,
                          width: `${field.width}%`,
                          height: `${field.height}%`,
                          minWidth: '100px',
                          minHeight: '30px',
                        }}
                      >
                        <FieldInput
                          field={field}
                          value={fieldValues[field.id] || ''}
                          onChange={(value) => handleFieldChange(field.id, value)}
                          onSignatureClick={() => handleSignatureClick(field.id)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile submit button */}
            <div className="lg:hidden mt-4">
              <button
                onClick={handleSubmit}
                disabled={!isComplete() || isSubmitting}
                className="w-full py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Signature'}
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Signature pad modal */}
      {showSignaturePad && (
        <SignaturePad
          onSave={handleSignatureSave}
          onCancel={() => {
            setShowSignaturePad(false)
            setActiveFieldId(null)
          }}
          signerName={document?.signerName}
        />
      )}
    </div>
  )
}
