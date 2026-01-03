/**
 * Signaling Server API Route
 * Uses Server-Sent Events (SSE) for real-time WebRTC signaling
 */

import { NextRequest, NextResponse } from 'next/server';
import { signalingStore, ClientRole } from '@/lib/signaling-store';

/**
 * Generate a unique client ID
 */
function generateClientId(): string {
  return `client_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

/**
 * GET: Subscribe to signaling events for a document (SSE)
 * Query params:
 * - documentId: The document/room ID
 * - role: 'sender' or 'receiver'
 */
export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get('documentId');
  const role = searchParams.get('role') as ClientRole | null;

  if (!documentId) {
    return NextResponse.json(
      { error: 'documentId is required' },
      { status: 400 }
    );
  }

  if (!role || (role !== 'sender' && role !== 'receiver')) {
    return NextResponse.json(
      { error: 'role must be "sender" or "receiver"' },
      { status: 400 }
    );
  }

  const clientId = generateClientId();

  // Create SSE stream
  const stream = new ReadableStream({
    start(controller) {
      // Send initial connection message
      const encoder = new TextEncoder();
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: 'connected',
            clientId,
            roomInfo: signalingStore.getRoomInfo(documentId),
          })}\n\n`
        )
      );

      // Join the room
      signalingStore.joinRoom(documentId, clientId, controller, role);

      // Set up ping interval to keep connection alive
      const pingInterval = setInterval(() => {
        try {
          signalingStore.sendPing(documentId, clientId);
        } catch {
          clearInterval(pingInterval);
        }
      }, 30000); // Ping every 30 seconds

      // Clean up on close
      request.signal.addEventListener('abort', () => {
        clearInterval(pingInterval);
        signalingStore.leaveRoom(documentId, clientId);
      });
    },
    cancel() {
      signalingStore.leaveRoom(documentId, clientId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable nginx buffering
    },
  });
}

/**
 * POST: Send signal to peer in the same room
 * Body:
 * - documentId: The document/room ID
 * - signal: WebRTC signal data
 * - targetRole: 'sender' or 'receiver' (optional, if not provided broadcasts to all)
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = await request.json();
    const { documentId, signal, targetRole, fromRole } = body;

    if (!documentId) {
      return NextResponse.json(
        { error: 'documentId is required' },
        { status: 400 }
      );
    }

    if (!signal) {
      return NextResponse.json(
        { error: 'signal is required' },
        { status: 400 }
      );
    }

    const roomInfo = signalingStore.getRoomInfo(documentId);

    if (roomInfo.clientCount === 0) {
      return NextResponse.json(
        { error: 'Room not found or empty' },
        { status: 404 }
      );
    }

    // Prepare the signal message
    const signalMessage = {
      type: 'signal',
      signal,
      fromRole,
      timestamp: Date.now(),
    };

    // Send to specific role or broadcast
    if (targetRole && (targetRole === 'sender' || targetRole === 'receiver')) {
      signalingStore.sendToRole(documentId, targetRole, signalMessage);
    } else {
      // Broadcast to all (excluding sender would need clientId)
      signalingStore.sendToRoom(documentId, '', signalMessage);
    }

    return NextResponse.json({
      success: true,
      roomInfo: signalingStore.getRoomInfo(documentId),
    });
  } catch (error) {
    console.error('Signaling POST error:', error);
    return NextResponse.json(
      { error: 'Failed to process signal' },
      { status: 500 }
    );
  }
}

/**
 * OPTIONS: Handle CORS preflight
 */
export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
