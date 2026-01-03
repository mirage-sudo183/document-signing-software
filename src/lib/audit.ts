import { prisma } from './prisma'

export type AuditAction = 'created' | 'viewed' | 'signed' | 'downloaded' | 'expired' | 'sent' | 'canceled'

export interface AuditEventParams {
  documentId: string
  action: AuditAction
  actor: string
  ip?: string
  userAgent?: string
  metadata?: Record<string, unknown>
}

export async function logAuditEvent(params: AuditEventParams): Promise<void> {
  const { documentId, action, actor, ip, userAgent, metadata } = params

  await prisma.auditLog.create({
    data: {
      documentId,
      action,
      actor,
      ipAddress: ip || null,
      userAgent: userAgent || null,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  })
}

export function extractIpFromRequest(request: Request): string | undefined {
  // Try various headers that might contain the real IP
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) {
    // x-forwarded-for can contain multiple IPs, take the first one
    return forwardedFor.split(',')[0].trim()
  }

  const realIp = request.headers.get('x-real-ip')
  if (realIp) {
    return realIp
  }

  const cfConnectingIp = request.headers.get('cf-connecting-ip')
  if (cfConnectingIp) {
    return cfConnectingIp
  }

  return undefined
}

export function extractUserAgentFromRequest(request: Request): string | undefined {
  return request.headers.get('user-agent') || undefined
}

export function parseUserAgent(userAgent: string): {
  browser?: string
  os?: string
  device?: string
} {
  const result: { browser?: string; os?: string; device?: string } = {}

  // Simple browser detection
  if (userAgent.includes('Chrome')) {
    result.browser = 'Chrome'
  } else if (userAgent.includes('Firefox')) {
    result.browser = 'Firefox'
  } else if (userAgent.includes('Safari')) {
    result.browser = 'Safari'
  } else if (userAgent.includes('Edge')) {
    result.browser = 'Edge'
  }

  // Simple OS detection
  if (userAgent.includes('Windows')) {
    result.os = 'Windows'
  } else if (userAgent.includes('Mac OS')) {
    result.os = 'macOS'
  } else if (userAgent.includes('Linux')) {
    result.os = 'Linux'
  } else if (userAgent.includes('Android')) {
    result.os = 'Android'
  } else if (userAgent.includes('iOS') || userAgent.includes('iPhone') || userAgent.includes('iPad')) {
    result.os = 'iOS'
  }

  // Simple device detection
  if (userAgent.includes('Mobile')) {
    result.device = 'Mobile'
  } else if (userAgent.includes('Tablet') || userAgent.includes('iPad')) {
    result.device = 'Tablet'
  } else {
    result.device = 'Desktop'
  }

  return result
}
