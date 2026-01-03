import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { logAuditEvent, extractIpFromRequest, extractUserAgentFromRequest } from '@/lib/audit'
import { sendSigningRequest } from '@/lib/email'

// Schema for sending request
const sendRequestSchema = z.object({
  signUrl: z.string().url('Valid sign URL is required'),
})

interface RouteParams {
  params: Promise<{ id: string }>
}

// POST: Send signing request email
export async function POST(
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

    const body = await request.json()
    const validationResult = sendRequestSchema.safeParse(body)

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.flatten() },
        { status: 400 }
      )
    }

    const { signUrl } = validationResult.data

    // Get the document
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

    // Only owner can send signing requests
    if (session.user.email !== document.user.email) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    // Check if document is in a state that allows sending
    if (document.status === 'signed') {
      return NextResponse.json(
        { error: 'Document has already been signed' },
        { status: 400 }
      )
    }

    if (document.status === 'canceled') {
      return NextResponse.json(
        { error: 'Document has been canceled' },
        { status: 400 }
      )
    }

    // Send the email
    try {
      await sendSigningRequest({
        to: document.signerEmail,
        signerName: document.signerName,
        senderName: document.user.name || document.user.email,
        documentName: document.name,
        signUrl,
      })
    } catch (emailError) {
      console.error('Failed to send email:', emailError)
      return NextResponse.json(
        { error: 'Failed to send email' },
        { status: 500 }
      )
    }

    // Update document status to sent
    await prisma.document.update({
      where: { id },
      data: { status: 'sent' },
    })

    // Log the event
    await logAuditEvent({
      documentId: document.id,
      action: 'sent',
      actor: session.user.email,
      ip: extractIpFromRequest(request),
      userAgent: extractUserAgentFromRequest(request),
      metadata: {
        recipient: document.signerEmail,
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Signing request sent successfully',
    })
  } catch (error) {
    console.error('Error sending signing request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
