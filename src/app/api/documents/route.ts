import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { logAuditEvent, extractIpFromRequest, extractUserAgentFromRequest } from '@/lib/audit'
import { sendSigningRequest } from '@/lib/email'

// Schema for creating a new document
const createDocumentSchema = z.object({
  name: z.string().min(1, 'Document name is required').max(255),
  signerEmail: z.string().email('Valid signer email is required'),
  signerName: z.string().min(1, 'Signer name is required').max(255),
  fields: z.array(z.object({
    id: z.string(),
    type: z.enum(['signature', 'name', 'date', 'text', 'initials']),
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    page: z.number(),
    required: z.boolean().optional().default(true),
  })),
  expiresAt: z.string().datetime().optional(),
})

// POST: Create a new document
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession()

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const validationResult = createDocumentSchema.safeParse(body)

    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.flatten() },
        { status: 400 }
      )
    }

    const { name, signerEmail, signerName, fields, expiresAt } = validationResult.data

    // Get the user from the database
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
    })

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Create the document
    const document = await prisma.document.create({
      data: {
        name,
        signerEmail,
        signerName,
        fields: JSON.stringify(fields),
        status: 'pending',
        userId: user.id,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    })

    // Log the creation event
    await logAuditEvent({
      documentId: document.id,
      action: 'created',
      actor: session.user.email,
      ip: extractIpFromRequest(request),
      userAgent: extractUserAgentFromRequest(request),
      metadata: {
        signerEmail,
        signerName,
        fieldCount: fields.length,
      },
    })

    return NextResponse.json({
      id: document.id,
      name: document.name,
      status: document.status,
      signerEmail: document.signerEmail,
      signerName: document.signerName,
      createdAt: document.createdAt,
      expiresAt: document.expiresAt,
    }, { status: 201 })
  } catch (error) {
    console.error('Error creating document:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET: List user's documents
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession()

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
    })

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Parse query parameters for filtering and pagination
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const skip = (page - 1) * limit

    // Build where clause
    const where: Record<string, unknown> = { userId: user.id }
    if (status) {
      where.status = status
    }

    // Get documents with pagination
    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          status: true,
          signerEmail: true,
          signerName: true,
          createdAt: true,
          updatedAt: true,
          expiresAt: true,
          signedAt: true,
        },
      }),
      prisma.document.count({ where }),
    ])

    return NextResponse.json({
      documents,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Error listing documents:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
