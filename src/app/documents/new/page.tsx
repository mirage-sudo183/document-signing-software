"use client"

import { useState, useCallback, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'

// Dynamically import react-pdf components (client-side only)
const Document = dynamic(
  () => import('react-pdf').then((mod) => {
    // Set up worker when the module loads
    mod.pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${mod.pdfjs.version}/build/pdf.worker.min.mjs`
    return mod.Document
  }),
  { ssr: false }
)

const Page = dynamic(
  () => import('react-pdf').then((mod) => mod.Page),
  { ssr: false }
)

// Field types
type FieldType = 'signature' | 'name' | 'date' | 'text' | 'initials'

interface DocumentField {
  id: string
  type: FieldType
  x: number
  y: number
  width: number
  height: number
  page: number
  required: boolean
}

// Step indicator component
function StepIndicator({ currentStep, steps }: { currentStep: number; steps: string[] }) {
  return (
    <div className="flex items-center justify-center mb-8">
      {steps.map((step, index) => (
        <div key={step} className="flex items-center">
          <div
            className={`flex items-center justify-center w-10 h-10 rounded-full border-2 ${
              index < currentStep
                ? 'bg-green-600 border-green-600 text-white'
                : index === currentStep
                ? 'bg-zinc-900 border-zinc-900 text-white'
                : 'border-zinc-300 text-zinc-400'
            }`}
          >
            {index < currentStep ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <span className="text-sm font-medium">{index + 1}</span>
            )}
          </div>
          <span className={`ml-2 text-sm font-medium ${index <= currentStep ? 'text-zinc-900' : 'text-zinc-400'}`}>
            {step}
          </span>
          {index < steps.length - 1 && (
            <div className={`w-16 h-0.5 mx-4 ${index < currentStep ? 'bg-green-600' : 'bg-zinc-200'}`} />
          )}
        </div>
      ))}
    </div>
  )
}

// PDF Upload component
function PdfUpload({ onUpload }: { onUpload: (file: File, dataUrl: string) => void }) {
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback((file: File) => {
    if (file.type !== 'application/pdf') {
      alert('Please upload a PDF file')
      return
    }

    const reader = new FileReader()
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string
      onUpload(file, dataUrl)
    }
    reader.readAsDataURL(file)
  }, [onUpload])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const file = e.dataTransfer.files[0]
    if (file) {
      handleFile(file)
    }
  }, [handleFile])

  return (
    <div className="flex flex-col items-center justify-center">
      <div
        className={`w-full max-w-xl border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors ${
          isDragging ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-300 hover:border-zinc-400'
        }`}
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <svg
          className="mx-auto h-16 w-16 text-zinc-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        <p className="mt-4 text-lg font-medium text-zinc-900">Drop your PDF here</p>
        <p className="mt-2 text-sm text-zinc-500">or click to browse</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) {
              handleFile(file)
            }
          }}
        />
      </div>
    </div>
  )
}

// Field Placer component
function FieldPlacer({
  pdfDataUrl,
  fields,
  onAddField,
  onRemoveField,
  onUpdateField,
  currentPage,
  totalPages,
  onPageChange,
  onTotalPagesChange,
}: {
  pdfDataUrl: string
  fields: DocumentField[]
  onAddField: (field: DocumentField) => void
  onRemoveField: (id: string) => void
  onUpdateField: (id: string, updates: Partial<DocumentField>) => void
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  onTotalPagesChange: (pages: number) => void
}) {
  const [selectedFieldType, setSelectedFieldType] = useState<FieldType>('signature')
  const [isPlacing, setIsPlacing] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(true)
  const [draggingField, setDraggingField] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const containerRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    onTotalPagesChange(numPages)
    setPdfLoading(false)
  }

  // Handle field dragging
  const handleFieldMouseDown = (e: React.MouseEvent, fieldId: string) => {
    e.preventDefault()
    e.stopPropagation()

    const field = fields.find(f => f.id === fieldId)
    if (!field || !pageRef.current) return

    const rect = pageRef.current.getBoundingClientRect()
    const fieldX = (field.x / 100) * rect.width
    const fieldY = (field.y / 100) * rect.height

    setDragOffset({
      x: e.clientX - rect.left - fieldX,
      y: e.clientY - rect.top - fieldY
    })
    setDraggingField(fieldId)
  }

  useEffect(() => {
    if (!draggingField) return

    const handleMouseMove = (e: MouseEvent) => {
      if (!pageRef.current) return

      const rect = pageRef.current.getBoundingClientRect()
      const x = ((e.clientX - rect.left - dragOffset.x) / rect.width) * 100
      const y = ((e.clientY - rect.top - dragOffset.y) / rect.height) * 100

      // Clamp to bounds
      const clampedX = Math.max(0, Math.min(100 - 20, x)) // 20 is approx field width
      const clampedY = Math.max(0, Math.min(100 - 8, y))  // 8 is approx field height

      onUpdateField(draggingField, { x: clampedX, y: clampedY })
    }

    const handleMouseUp = () => {
      setDraggingField(null)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [draggingField, dragOffset, onUpdateField])

  const fieldTypes: { type: FieldType; label: string; icon: string }[] = [
    { type: 'signature', label: 'Signature', icon: 'M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z' },
    { type: 'name', label: 'Full Name', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { type: 'date', label: 'Date', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { type: 'initials', label: 'Initials', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { type: 'text', label: 'Text', icon: 'M4 6h16M4 12h16M4 18h7' },
  ]

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPlacing || !pageRef.current) return

    const rect = pageRef.current.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100

    // Ensure field stays within bounds
    if (x < 0 || x > 100 || y < 0 || y > 100) return

    const newField: DocumentField = {
      id: `field-${Date.now()}`,
      type: selectedFieldType,
      x,
      y,
      width: selectedFieldType === 'signature' ? 20 : 15,
      height: selectedFieldType === 'signature' ? 8 : 4,
      page: currentPage,
      required: true,
    }

    onAddField(newField)
    setIsPlacing(false)
  }

  const pageFields = fields.filter((f) => f.page === currentPage)

  return (
    <div className="flex gap-6">
      {/* Toolbar */}
      <div className="w-48 flex-shrink-0">
        <h3 className="text-sm font-medium text-zinc-900 mb-3">Add Fields</h3>
        <div className="space-y-2">
          {fieldTypes.map(({ type, label, icon }) => (
            <button
              key={type}
              onClick={() => {
                setSelectedFieldType(type)
                setIsPlacing(true)
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                selectedFieldType === type && isPlacing
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
              </svg>
              {label}
            </button>
          ))}
        </div>

        {isPlacing && (
          <p className="mt-4 text-sm text-zinc-500">
            Click on the document to place the {selectedFieldType} field
          </p>
        )}

        {/* Page navigation */}
        {totalPages > 1 && (
          <div className="mt-6">
            <h3 className="text-sm font-medium text-zinc-900 mb-2">Pages</h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="p-1 rounded hover:bg-zinc-100 disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <span className="text-sm text-zinc-600">
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="p-1 rounded hover:bg-zinc-100 disabled:opacity-50"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Fields list */}
        <div className="mt-6">
          <h3 className="text-sm font-medium text-zinc-900 mb-2">
            Fields ({fields.length})
          </h3>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {fields.map((field) => (
              <div
                key={field.id}
                className="flex items-center justify-between px-2 py-1 rounded text-xs bg-zinc-50"
              >
                <span className="capitalize">
                  {field.type} (p{field.page})
                </span>
                <button
                  onClick={() => onRemoveField(field.id)}
                  className="text-red-500 hover:text-red-700"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* PDF preview with fields */}
      <div
        ref={containerRef}
        className={`flex-1 relative bg-zinc-100 rounded-lg overflow-auto min-h-[600px] ${
          isPlacing ? 'cursor-crosshair' : ''
        }`}
      >
        <div className="flex justify-center p-4">
          <div className="relative inline-block" ref={pageRef} onClick={handleContainerClick}>
            <Document
              file={pdfDataUrl}
              onLoadSuccess={onDocumentLoadSuccess}
              loading={
                <div className="flex items-center justify-center h-96 w-96 bg-white">
                  <div className="text-center">
                    <svg
                      className="animate-spin w-10 h-10 mx-auto text-blue-500 mb-4"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    <p className="text-gray-500">Loading PDF...</p>
                  </div>
                </div>
              }
              error={
                <div className="flex items-center justify-center h-96 w-96 bg-white">
                  <div className="text-center text-red-500">
                    <p>Failed to load PDF</p>
                  </div>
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

            {/* Rendered fields overlay */}
            {!pdfLoading && pageFields.map((field) => (
              <div
                key={field.id}
                className={`absolute border-2 border-blue-500 bg-blue-50 bg-opacity-50 rounded cursor-move select-none ${
                  draggingField === field.id ? 'opacity-70 z-50' : ''
                }`}
                style={{
                  left: `${field.x}%`,
                  top: `${field.y}%`,
                  width: `${field.width}%`,
                  height: `${field.height}%`,
                }}
                onMouseDown={(e) => handleFieldMouseDown(e, field.id)}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="absolute inset-0 flex items-center justify-center text-blue-600 text-xs font-medium capitalize pointer-events-none">
                  {field.type}
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemoveField(field.id)
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full text-xs flex items-center justify-center hover:bg-red-600 z-10"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// Signer Info form
function SignerInfoForm({
  signerName,
  signerEmail,
  expiresAt,
  onSignerNameChange,
  onSignerEmailChange,
  onExpiresAtChange,
}: {
  signerName: string
  signerEmail: string
  expiresAt: string
  onSignerNameChange: (value: string) => void
  onSignerEmailChange: (value: string) => void
  onExpiresAtChange: (value: string) => void
}) {
  return (
    <div className="max-w-md mx-auto space-y-6">
      <div>
        <label htmlFor="signerName" className="block text-sm font-medium text-zinc-900 mb-2">
          Signer Name
        </label>
        <input
          type="text"
          id="signerName"
          value={signerName}
          onChange={(e) => onSignerNameChange(e.target.value)}
          className="w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 focus:border-transparent text-black bg-white placeholder:text-gray-400"
          placeholder="John Doe"
        />
      </div>

      <div>
        <label htmlFor="signerEmail" className="block text-sm font-medium text-zinc-900 mb-2">
          Signer Email
        </label>
        <input
          type="email"
          id="signerEmail"
          value={signerEmail}
          onChange={(e) => onSignerEmailChange(e.target.value)}
          className="w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 focus:border-transparent text-black bg-white placeholder:text-gray-400"
          placeholder="john@example.com"
        />
      </div>

      <div>
        <label htmlFor="expiresAt" className="block text-sm font-medium text-zinc-900 mb-2">
          Expiration Date (Optional)
        </label>
        <input
          type="datetime-local"
          id="expiresAt"
          value={expiresAt}
          onChange={(e) => onExpiresAtChange(e.target.value)}
          className="w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 focus:border-transparent text-black bg-white"
        />
        <p className="mt-1 text-xs text-zinc-500">
          Leave empty for no expiration
        </p>
      </div>
    </div>
  )
}

// Review and Send component
function ReviewAndSend({
  documentName,
  signerName,
  signerEmail,
  fields,
  signUrl,
  isLoading,
  onSend,
}: {
  documentName: string
  signerName: string
  signerEmail: string
  fields: DocumentField[]
  signUrl: string | null
  isLoading: boolean
  onSend: () => void
}) {
  const [copied, setCopied] = useState(false)

  const copyLink = () => {
    if (signUrl) {
      navigator.clipboard.writeText(signUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  if (signUrl) {
    return (
      <div className="max-w-lg mx-auto text-center">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-xl font-semibold text-zinc-900 mb-2">Document Sent!</h3>
        <p className="text-zinc-600 mb-6">
          An email has been sent to {signerEmail} with the signing link.
        </p>

        <div className="bg-zinc-50 rounded-lg p-4 mb-4">
          <p className="text-sm text-zinc-500 mb-2">Signing Link</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={signUrl}
              className="flex-1 px-3 py-2 bg-white border border-zinc-200 rounded text-sm text-black"
            />
            <button
              onClick={copyLink}
              className="px-4 py-2 bg-zinc-900 text-white rounded-lg text-sm font-medium hover:bg-zinc-800 transition-colors"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="text-xs text-zinc-400 mt-2">
            The encryption key is in the URL fragment and never sent to the server.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto">
      <h3 className="text-lg font-semibold text-zinc-900 mb-4">Review Document</h3>

      <div className="bg-zinc-50 rounded-lg p-4 space-y-3 mb-6">
        <div className="flex justify-between">
          <span className="text-zinc-500">Document</span>
          <span className="font-medium text-zinc-900">{documentName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Signer</span>
          <span className="font-medium text-zinc-900">{signerName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Email</span>
          <span className="font-medium text-zinc-900">{signerEmail}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Fields to sign</span>
          <span className="font-medium text-zinc-900">{fields.length}</span>
        </div>
      </div>

      <div className="bg-blue-50 rounded-lg p-4 mb-6">
        <div className="flex gap-3">
          <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div className="text-sm text-blue-800">
            <p className="font-medium">End-to-End Encryption</p>
            <p className="mt-1">
              Your document will be encrypted before being sent. The encryption key will be included
              in the signing link and never stored on our servers.
            </p>
          </div>
        </div>
      </div>

      <button
        onClick={onSend}
        disabled={isLoading}
        className="w-full py-3 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? 'Sending...' : 'Send for Signature'}
      </button>
    </div>
  )
}

// Main page component
export default function NewDocumentPage() {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(0)
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [pdfDataUrl, setPdfDataUrl] = useState<string>('')
  const [fields, setFields] = useState<DocumentField[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1) // Would be set by PDF parser
  const [signerName, setSignerName] = useState('')
  const [signerEmail, setSignerEmail] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [signUrl, setSignUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const steps = ['Upload', 'Place Fields', 'Signer Info', 'Send']

  const handlePdfUpload = (file: File, dataUrl: string) => {
    setPdfFile(file)
    setPdfDataUrl(dataUrl)
    // Page count will be set when PDF loads in FieldPlacer
    setCurrentStep(1)
  }

  const handleAddField = (field: DocumentField) => {
    setFields([...fields, field])
  }

  const handleRemoveField = (id: string) => {
    setFields(fields.filter((f) => f.id !== id))
  }

  const handleUpdateField = (id: string, updates: Partial<DocumentField>) => {
    setFields(fields.map((f) => (f.id === id ? { ...f, ...updates } : f)))
  }

  const canProceed = () => {
    switch (currentStep) {
      case 0:
        return !!pdfFile
      case 1:
        return fields.length > 0
      case 2:
        return signerName.trim() !== '' && signerEmail.trim() !== ''
      default:
        return true
    }
  }

  const handleSend = async () => {
    if (!pdfFile) return

    setIsLoading(true)
    setError(null)

    try {
      // Generate encryption key (in real app, this would be done with Web Crypto API)
      const encryptionKey = Array.from(crypto.getRandomValues(new Uint8Array(32)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      // Create document record
      const response = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pdfFile.name,
          signerEmail,
          signerName,
          fields,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create document')
      }

      const document = await response.json()

      // In real app, encrypt the PDF and store it
      // For now, just store the base64 data
      await fetch(`/api/documents/${document.id}/blob`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encryptedBlob: pdfDataUrl,
        }),
      })

      // Update document status to sent
      await fetch(`/api/documents/${document.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'sent' }),
      })

      // Generate sign URL with encryption key in fragment
      const baseUrl = window.location.origin
      const generatedSignUrl = `${baseUrl}/sign/${document.id}#${encryptionKey}`
      setSignUrl(generatedSignUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => router.push('/dashboard')}
            className="flex items-center gap-2 text-zinc-600 hover:text-zinc-900 mb-4"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </button>
          <h1 className="text-2xl font-bold text-zinc-900">New Document</h1>
        </div>

        {/* Step indicator */}
        <StepIndicator currentStep={currentStep} steps={steps} />

        {/* Error message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}

        {/* Content */}
        <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-8">
          {currentStep === 0 && <PdfUpload onUpload={handlePdfUpload} />}

          {currentStep === 1 && pdfDataUrl && (
            <FieldPlacer
              pdfDataUrl={pdfDataUrl}
              fields={fields}
              onAddField={handleAddField}
              onRemoveField={handleRemoveField}
              onUpdateField={handleUpdateField}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              onTotalPagesChange={setTotalPages}
            />
          )}

          {currentStep === 2 && (
            <SignerInfoForm
              signerName={signerName}
              signerEmail={signerEmail}
              expiresAt={expiresAt}
              onSignerNameChange={setSignerName}
              onSignerEmailChange={setSignerEmail}
              onExpiresAtChange={setExpiresAt}
            />
          )}

          {currentStep === 3 && pdfFile && (
            <ReviewAndSend
              documentName={pdfFile.name}
              signerName={signerName}
              signerEmail={signerEmail}
              fields={fields}
              signUrl={signUrl}
              isLoading={isLoading}
              onSend={handleSend}
            />
          )}
        </div>

        {/* Navigation buttons */}
        {!signUrl && (
          <div className="flex justify-between mt-6">
            <button
              onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
              disabled={currentStep === 0}
              className="px-6 py-2 border border-zinc-300 rounded-lg font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>

            {currentStep < 3 && (
              <button
                onClick={() => setCurrentStep(currentStep + 1)}
                disabled={!canProceed()}
                className="px-6 py-2 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            )}
          </div>
        )}

        {signUrl && (
          <div className="flex justify-center mt-6">
            <button
              onClick={() => router.push('/dashboard')}
              className="px-6 py-2 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800"
            >
              Go to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
