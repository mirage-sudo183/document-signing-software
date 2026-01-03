import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { logAuditEvent, extractIpFromRequest, extractUserAgentFromRequest } from '@/lib/audit'

// Schema for creating an audit log entry
const createAuditLogSchema = z.object({
  action: z.enum(['created', 'viewed', 'signed', 'downloaded', 'expired', 'sent', 'canceled']),
  actor: z.string().min(1, 'Actor is required'),
  metadata: z.record(z.string(), z.unknown()).optional(),
})

interface RouteParams {
  params: Promise<{ id: string }>
}

// POST: Add audit log entry
export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params
    const body = await request.json()

    const validationResult = createAuditLogSchema.safeParse(body)
    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validationResult.error.flatten() },
        { status: 400 }
      )
    }

    const { action, actor, metadata } = validationResult.data

    // Verify document exists
    const document = await prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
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

    // Create audit log entry
    await logAuditEvent({
      documentId: id,
      action,
      actor,
      ip: extractIpFromRequest(request),
      userAgent: extractUserAgentFromRequest(request),
      metadata,
    })

    return NextResponse.json({
      success: true,
      message: 'Audit log entry created',
    }, { status: 201 })
  } catch (error) {
    console.error('Error creating audit log:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET: Get audit logs for document
export async function GET(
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

    // Verify document exists and user has access
    const document = await prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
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

    // Only owner can view audit logs
    if (session.user.email !== document.user.email) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      )
    }

    // Get audit logs with pagination
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '50')
    const skip = (page - 1) * limit

    const [auditLogs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: { documentId: id },
        orderBy: { timestamp: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          action: true,
          actor: true,
          ipAddress: true,
          userAgent: true,
          metadata: true,
          timestamp: true,
        },
      }),
      prisma.auditLog.count({ where: { documentId: id } }),
    ])

    // Parse metadata for each log
    const formattedLogs = auditLogs.map((log) => ({
      ...log,
      metadata: log.metadata ? JSON.parse(log.metadata as string) : null,
    }))

    return NextResponse.json({
      auditLogs: formattedLogs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Error getting audit logs:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
