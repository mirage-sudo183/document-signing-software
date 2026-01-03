import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { logAuditEvent, extractIpFromRequest, extractUserAgentFromRequest } from '@/lib/audit'

// Schema for storing encrypted blob
const storeBlobSchema = z.object({
  encryptedBlob: z.string().min(1, 'Encrypted blob is required'),
})

interface RouteParams {
  params: Promise<{ id: string }>
}

// POST: Store encrypted blob (fallback when P2P fails)
export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params
    const body = await request.json()

    const validationResult = storeBlobSchema.safeParse(body)
    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.flatten() },
        { status: 400 }
      )
    }

    const { encryptedBlob } = validationResult.data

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

    // Check if this is the owner or signer
    const session = await getServerSession()
    const isOwner = session?.user?.email === document.user.email
    const isSigner = !isOwner // For now, assume non-owners are signers

    // Update the document with the encrypted blob
    await prisma.document.update({
      where: { id },
      data: { encryptedBlob },
    })

    // Log the event
    const actor = isOwner ? session?.user?.email : document.signerEmail

    await logAuditEvent({
      documentId: document.id,
      action: isSigner ? 'signed' : 'created',
      actor: actor || 'unknown',
      ip: extractIpFromRequest(request),
      userAgent: extractUserAgentFromRequest(request),
      metadata: {
        blobSize: encryptedBlob.length,
        method: 'server-fallback',
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Encrypted blob stored successfully',
    }, { status: 201 })
  } catch (error) {
    console.error('Error storing blob:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET: Retrieve encrypted blob
export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params

    const document = await prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
        encryptedBlob: true,
        status: true,
        signerEmail: true,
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

    if (!document.encryptedBlob) {
      return NextResponse.json(
        { error: 'No encrypted blob available' },
        { status: 404 }
      )
    }

    // Check authorization
    const session = await getServerSession()
    const isOwner = session?.user?.email === document.user.email
    const isSigner = true // Signers have access via URL with key fragment

    if (!isOwner && !isSigner) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    // Log download event if owner is downloading signed document
    if (isOwner && document.status === 'signed') {
      await logAuditEvent({
        documentId: document.id,
        action: 'downloaded',
        actor: session?.user?.email || 'unknown',
        ip: extractIpFromRequest(request),
        userAgent: extractUserAgentFromRequest(request),
      })
    }

    return NextResponse.json({
      encryptedBlob: document.encryptedBlob,
    })
  } catch (error) {
    console.error('Error retrieving blob:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
