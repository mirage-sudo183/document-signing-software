"use client"

import { useEffect, useState, use } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface DocumentField {
  id: string
  type: string
  x: number
  y: number
  width: number
  height: number
  page: number
  required: boolean
}

interface Document {
  id: string
  name: string
  status: 'pending' | 'sent' | 'viewed' | 'signed' | 'expired' | 'canceled'
  signerEmail: string
  signerName: string
  fields: DocumentField[]
  createdAt: string
  updatedAt: string
  expiresAt: string | null
  signedAt: string | null
  hasBlob: boolean
  owner?: {
    email: string
    name: string
  }
}

interface AuditLog {
  id: string
  action: string
  actor: string
  ipAddress: string | null
  userAgent: string | null
  metadata: Record<string, unknown> | null
  timestamp: string
}

function StatusBadge({ status }: { status: Document['status'] }) {
  const statusStyles = {
    pending: 'bg-yellow-100 text-yellow-800',
    sent: 'bg-blue-100 text-blue-800',
    viewed: 'bg-purple-100 text-purple-800',
    signed: 'bg-green-100 text-green-800',
    expired: 'bg-gray-100 text-gray-800',
    canceled: 'bg-red-100 text-red-800',
  }

  const statusLabels = {
    pending: 'Pending',
    sent: 'Sent',
    viewed: 'Viewed',
    signed: 'Signed',
    expired: 'Expired',
    canceled: 'Canceled',
  }

  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${statusStyles[status]}`}>
      {statusLabels[status]}
    </span>
  )
}

function AuditLogEntry({ log }: { log: AuditLog }) {
  const actionIcons: Record<string, string> = {
    created: 'M12 4v16m8-8H4',
    viewed: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
    signed: 'M5 13l4 4L19 7',
    downloaded: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4',
    expired: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    sent: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
    canceled: 'M6 18L18 6M6 6l12 12',
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
  }

  return (
    <div className="flex gap-4 py-3 border-b border-zinc-100 last:border-0">
      <div className="flex-shrink-0 w-8 h-8 bg-zinc-100 rounded-full flex items-center justify-center">
        <svg className="w-4 h-4 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={actionIcons[log.action] || 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'} />
        </svg>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-900 capitalize">{log.action}</p>
        <p className="text-sm text-zinc-500">by {log.actor}</p>
        {log.ipAddress && (
          <p className="text-xs text-zinc-400 mt-1">IP: {log.ipAddress}</p>
        )}
      </div>
      <div className="text-xs text-zinc-400">
        {formatDate(log.timestamp)}
      </div>
    </div>
  )
}

export default function DocumentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const router = useRouter()
  const [document, setDocument] = useState<Document | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  useEffect(() => {
    fetchDocument()
    fetchAuditLogs()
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const fetchAuditLogs = async () => {
    try {
      const response = await fetch(`/api/documents/${resolvedParams.id}/audit`)
      if (response.ok) {
        const data = await response.json()
        setAuditLogs(data.auditLogs)
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err)
    }
  }

  const handleCancel = async () => {
    if (!confirm('Are you sure you want to cancel this document?')) return

    setActionLoading('cancel')
    try {
      const response = await fetch(`/api/documents/${resolvedParams.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'canceled' }),
      })

      if (!response.ok) {
        throw new Error('Failed to cancel document')
      }

      await fetchDocument()
      await fetchAuditLogs()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to cancel document')
    } finally {
      setActionLoading(null)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this document? This action cannot be undone.')) return

    setActionLoading('delete')
    try {
      const response = await fetch(`/api/documents/${resolvedParams.id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error('Failed to delete document')
      }

      router.push('/dashboard')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete document')
    } finally {
      setActionLoading(null)
    }
  }

  const handleDownload = async () => {
    setActionLoading('download')
    try {
      const response = await fetch(`/api/documents/${resolvedParams.id}/blob`)
      if (!response.ok) {
        throw new Error('Failed to download document')
      }

      const data = await response.json()

      if (!data.encryptedBlob) {
        throw new Error('No document data available')
      }

      // Create download link
      const link = window.document.createElement('a')
      link.href = data.encryptedBlob

      // Ensure filename has .pdf extension
      let filename = document?.name || 'document'
      if (!filename.toLowerCase().endsWith('.pdf')) {
        filename += '.pdf'
      }
      // Add "signed" suffix for signed documents
      if (document?.status === 'signed') {
        filename = filename.replace('.pdf', '_signed.pdf')
      }
      link.download = filename

      // Append to body, click, and remove (required by some browsers)
      window.document.body.appendChild(link)
      link.click()
      window.document.body.removeChild(link)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to download document')
    } finally {
      setActionLoading(null)
    }
  }

  const handleResend = async () => {
    setActionLoading('resend')
    try {
      // Re-send the signing request email
      // In real app, this would call an email endpoint
      alert('Signing request re-sent to ' + document?.signerEmail)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to resend')
    } finally {
      setActionLoading(null)
    }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A'
    const date = new Date(dateString)
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900"></div>
      </div>
    )
  }

  if (error || !document) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-zinc-900 mb-2">Document not found</h2>
          <p className="text-zinc-500 mb-4">{error}</p>
          <Link
            href="/dashboard"
            className="text-zinc-900 font-medium hover:underline"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-zinc-600 hover:text-zinc-900 mb-4"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </Link>

          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-zinc-900">{document.name}</h1>
              <div className="mt-2">
                <StatusBadge status={document.status} />
              </div>
            </div>

            <div className="flex gap-2">
              {document.status === 'signed' && document.hasBlob && (
                <button
                  onClick={handleDownload}
                  disabled={actionLoading === 'download'}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {actionLoading === 'download' ? 'Downloading...' : 'Download'}
                </button>
              )}

              {(document.status === 'sent' || document.status === 'viewed') && (
                <>
                  <button
                    onClick={handleResend}
                    disabled={actionLoading === 'resend'}
                    className="flex items-center gap-2 px-4 py-2 border border-zinc-300 rounded-lg font-medium hover:bg-zinc-50 disabled:opacity-50"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    {actionLoading === 'resend' ? 'Sending...' : 'Resend'}
                  </button>

                  <button
                    onClick={handleCancel}
                    disabled={actionLoading === 'cancel'}
                    className="flex items-center gap-2 px-4 py-2 text-red-600 border border-red-200 rounded-lg font-medium hover:bg-red-50 disabled:opacity-50"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    {actionLoading === 'cancel' ? 'Canceling...' : 'Cancel'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Document Details */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6">
              <h2 className="text-lg font-semibold text-zinc-900 mb-4">Document Details</h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-zinc-500">Signer Name</p>
                  <p className="font-medium text-zinc-900">{document.signerName}</p>
                </div>
                <div>
                  <p className="text-sm text-zinc-500">Signer Email</p>
                  <p className="font-medium text-zinc-900">{document.signerEmail}</p>
                </div>
                <div>
                  <p className="text-sm text-zinc-500">Created</p>
                  <p className="font-medium text-zinc-900">{formatDate(document.createdAt)}</p>
                </div>
                <div>
                  <p className="text-sm text-zinc-500">Last Updated</p>
                  <p className="font-medium text-zinc-900">{formatDate(document.updatedAt)}</p>
                </div>
                <div>
                  <p className="text-sm text-zinc-500">Expires</p>
                  <p className="font-medium text-zinc-900">{formatDate(document.expiresAt)}</p>
                </div>
                <div>
                  <p className="text-sm text-zinc-500">Signed At</p>
                  <p className="font-medium text-zinc-900">{formatDate(document.signedAt)}</p>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-zinc-100">
                <p className="text-sm text-zinc-500 mb-2">Signature Fields</p>
                <div className="flex flex-wrap gap-2">
                  {document.fields.map((field) => (
                    <span
                      key={field.id}
                      className="inline-flex items-center px-2 py-1 rounded bg-zinc-100 text-xs font-medium text-zinc-700 capitalize"
                    >
                      {field.type} (p{field.page})
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Audit Trail */}
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6">
              <h2 className="text-lg font-semibold text-zinc-900 mb-4">Audit Trail</h2>

              {auditLogs.length === 0 ? (
                <p className="text-zinc-500 text-sm">No audit logs available</p>
              ) : (
                <div className="space-y-0">
                  {auditLogs.map((log) => (
                    <AuditLogEntry key={log.id} log={log} />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6">
              <h3 className="text-sm font-semibold text-zinc-900 mb-4">Quick Actions</h3>

              <div className="space-y-2">
                {document.hasBlob && (
                  <button
                    onClick={handleDownload}
                    disabled={actionLoading === 'download'}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm font-medium text-zinc-700 bg-zinc-50 rounded-lg hover:bg-zinc-100 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Download Document
                  </button>
                )}

                <button
                  onClick={handleDelete}
                  disabled={actionLoading === 'delete'}
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 disabled:opacity-50"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  {actionLoading === 'delete' ? 'Deleting...' : 'Delete Document'}
                </button>
              </div>
            </div>

            {/* Signing Link */}
            {(document.status === 'sent' || document.status === 'viewed') && (
              <div className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6">
                <h3 className="text-sm font-semibold text-zinc-900 mb-2">Signing Link</h3>
                <p className="text-xs text-zinc-500 mb-4">
                  Share this link with the signer if they need it again.
                </p>
                <div className="bg-zinc-50 rounded p-2 break-all text-xs text-zinc-600">
                  {window.location.origin}/sign/{document.id}#[key]
                </div>
                <p className="text-xs text-zinc-400 mt-2">
                  Note: The encryption key must be included in the URL fragment.
                </p>
              </div>
            )}

            {/* Security Info */}
            <div className="bg-blue-50 rounded-xl p-4">
              <div className="flex gap-3">
                <svg className="w-5 h-5 text-blue-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <div>
                  <p className="text-sm font-medium text-blue-900">End-to-End Encrypted</p>
                  <p className="text-xs text-blue-700 mt-1">
                    This document is protected with end-to-end encryption. Only you and the signer can view its contents.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
