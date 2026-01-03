import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { logAuditEvent, extractIpFromRequest, extractUserAgentFromRequest } from '@/lib/audit'
import { sendCompletionNotification } from '@/lib/email'

// Schema for updating a document
const updateDocumentSchema = z.object({
  status: z.enum(['pending', 'sent', 'viewed', 'signed', 'expired', 'canceled']).optional(),
  encryptedBlob: z.string().optional(),
  signedAt: z.string().datetime().optional(),
})

interface RouteParams {
  params: Promise<{ id: string }>
}

// GET: Get document details
export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params
    const session = await getServerSession()

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    })

    if (!document) {
      return NextResponse.json(
        { error: 'Document not found' },
        { status: 404 }
      )
    }

    // Check if user is the owner or the signer
    const isOwner = session?.user?.email === document.user.email
    const isSigner = true // Public access for signers - they'll have the encryption key in URL fragment

    if (!isOwner && !isSigner) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    // Log view event if it's a signer viewing
    if (!isOwner) {
      await logAuditEvent({
        documentId: document.id,
        action: 'viewed',
        actor: document.signerEmail,
        ip: extractIpFromRequest(request),
        userAgent: extractUserAgentFromRequest(request),
      })

      // Update status to viewed if it was just sent
      if (document.status === 'sent') {
        await prisma.document.update({
          where: { id },
          data: { status: 'viewed' },
        })
      }
    }

    // Return different data based on whether user is owner or signer
    const responseData = {
      id: document.id,
      name: document.name,
      status: document.status,
      signerEmail: document.signerEmail,
      signerName: document.signerName,
      fields: JSON.parse(document.fields as string || '[]'),
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      expiresAt: document.expiresAt,
      signedAt: document.signedAt,
      hasBlob: !!document.encryptedBlob,
      ...(isOwner && {
        owner: {
          email: document.user.email,
          name: document.user.name,
        },
      }),
    }

    return NextResponse.json(responseData)
  } catch (error) {
    console.error('Error getting document:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PATCH: Update document
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params
    const session = await getServerSession()
    const body = await request.json()

    const validationResult = updateDocumentSchema.safeParse(body)
    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.flatten() },
        { status: 400 }
      )
    }

    const { status, encryptedBlob, signedAt } = validationResult.data

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    })

    if (!document) {
      return NextResponse.json(
        { error: 'Document not found' },
        { status: 404 }
      )
    }

    const isOwner = session?.user?.email === document.user.email

    // Only owners can update most fields
    // Signers can only update when signing (status = 'signed')
    if (!isOwner && status !== 'signed') {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    // Build update data
    const updateData: Record<string, unknown> = {}

    if (status) {
      updateData.status = status
    }

    if (encryptedBlob) {
      updateData.encryptedBlob = encryptedBlob
    }

    if (signedAt) {
      updateData.signedAt = new Date(signedAt)
    } else if (status === 'signed') {
      updateData.signedAt = new Date()
    }

    const updatedDocument = await prisma.document.update({
      where: { id },
      data: updateData,
    })

    // Log the appropriate event
    if (status === 'signed') {
      await logAuditEvent({
        documentId: document.id,
        action: 'signed',
        actor: document.signerEmail,
        ip: extractIpFromRequest(request),
        userAgent: extractUserAgentFromRequest(request),
      })

      // Send completion notification to owner
      if (document.user.email) {
        try {
          await sendCompletionNotification({
            to: document.user.email,
            documentName: document.name,
            signerName: document.signerName,
          })
        } catch (emailError) {
          console.error('Failed to send completion notification:', emailError)
        }
      }
    } else if (status === 'canceled') {
      await logAuditEvent({
        documentId: document.id,
        action: 'canceled',
        actor: session?.user?.email || 'unknown',
        ip: extractIpFromRequest(request),
        userAgent: extractUserAgentFromRequest(request),
      })
    }

    return NextResponse.json({
      id: updatedDocument.id,
      name: updatedDocument.name,
      status: updatedDocument.status,
      updatedAt: updatedDocument.updatedAt,
      signedAt: updatedDocument.signedAt,
    })
  } catch (error) {
    console.error('Error updating document:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE: Delete document
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params
    const session = await getServerSession()

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            email: true,
          },
        },
      },
    })

    if (!document) {
      return NextResponse.json(
        { error: 'Document not found' },
        { status: 404 }
      )
    }

    // Only owners can delete documents
    if (session.user.email !== document.user.email) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    // Delete all associated audit logs first
    await prisma.auditLog.deleteMany({
      where: { documentId: id },
    })

    // Delete the document
    await prisma.document.delete({
      where: { id },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting document:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
