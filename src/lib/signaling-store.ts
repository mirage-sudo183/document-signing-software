/**
 * In-memory signaling store for WebRTC peer connection establishment
 * Manages rooms and SSE connections for real-time signaling
 */

export type ClientRole = 'sender' | 'receiver';

export interface Client {
  controller: ReadableStreamDefaultController;
  role: ClientRole;
  lastActivity: number;
}

export interface Room {
  clients: Map<string, Client>;
  createdAt: number;
}

export interface RoomInfo {
  senderOnline: boolean;
  receiverOnline: boolean;
  clientCount: number;
}

// Cleanup interval (5 minutes)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
// Client timeout (2 minutes of inactivity)
const CLIENT_TIMEOUT_MS = 2 * 60 * 1000;
// Room timeout (1 hour)
const ROOM_TIMEOUT_MS = 60 * 60 * 1000;

class SignalingStore {
  public rooms: Map<string, Room> = new Map();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Start cleanup interval in server environment
    if (typeof window === 'undefined') {
      this.startCleanup();
    }
  }

  /**
   * Start periodic cleanup of stale rooms and clients
   */
  private startCleanup(): void {
    if (this.cleanupInterval) return;

    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, CLEANUP_INTERVAL_MS);
  }

  /**
   * Clean up stale clients and empty rooms
   */
  private cleanup(): void {
    const now = Date.now();

    for (const [roomId, room] of this.rooms) {
      // Remove stale clients
      for (const [clientId, client] of room.clients) {
        if (now - client.lastActivity > CLIENT_TIMEOUT_MS) {
          try {
            client.controller.close();
          } catch {
            // Controller may already be closed
          }
          room.clients.delete(clientId);
        }
      }

      // Remove empty or old rooms
      if (room.clients.size === 0 || now - room.createdAt > ROOM_TIMEOUT_MS) {
        this.rooms.delete(roomId);
      }
    }
  }

  /**
   * Join a room with SSE controller
   */
  joinRoom(
    roomId: string,
    clientId: string,
    controller: ReadableStreamDefaultController,
    role: ClientRole
  ): void {
    let room = this.rooms.get(roomId);

    if (!room) {
      room = {
        clients: new Map(),
        createdAt: Date.now(),
      };
      this.rooms.set(roomId, room);
    }

    room.clients.set(clientId, {
      controller,
      role,
      lastActivity: Date.now(),
    });

    // Notify other clients that a peer has joined
    this.sendToRoom(roomId, clientId, {
      type: 'peer-joined',
      role,
      clientId,
    });
  }

  /**
   * Leave a room and clean up
   */
  leaveRoom(roomId: string, clientId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const client = room.clients.get(clientId);
    if (client) {
      try {
        client.controller.close();
      } catch {
        // Controller may already be closed
      }

      // Notify other clients that peer has left
      room.clients.delete(clientId);
      this.sendToRoom(roomId, clientId, {
        type: 'peer-left',
        role: client.role,
        clientId,
      });
    }

    // Remove empty rooms
    if (room.clients.size === 0) {
      this.rooms.delete(roomId);
    }
  }

  /**
   * Send data to all clients in a room except the sender
   */
  sendToRoom(roomId: string, excludeClientId: string, data: unknown): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const message = `data: ${JSON.stringify(data)}\n\n`;
    const encoder = new TextEncoder();
    const encoded = encoder.encode(message);

    for (const [clientId, client] of room.clients) {
      if (clientId === excludeClientId) continue;

      try {
        client.controller.enqueue(encoded);
        client.lastActivity = Date.now();
      } catch {
        // Client may have disconnected, remove them
        room.clients.delete(clientId);
      }
    }
  }

  /**
   * Send signal data to a specific client role in the room
   */
  sendToRole(roomId: string, targetRole: ClientRole, data: unknown): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const message = `data: ${JSON.stringify(data)}\n\n`;
    const encoder = new TextEncoder();
    const encoded = encoder.encode(message);

    for (const [, client] of room.clients) {
      if (client.role !== targetRole) continue;

      try {
        client.controller.enqueue(encoded);
        client.lastActivity = Date.now();
      } catch {
        // Client may have disconnected
      }
    }
  }

  /**
   * Get room information
   */
  getRoomInfo(roomId: string): RoomInfo {
    const room = this.rooms.get(roomId);

    if (!room) {
      return {
        senderOnline: false,
        receiverOnline: false,
        clientCount: 0,
      };
    }

    let senderOnline = false;
    let receiverOnline = false;

    for (const [, client] of room.clients) {
      if (client.role === 'sender') senderOnline = true;
      if (client.role === 'receiver') receiverOnline = true;
    }

    return {
      senderOnline,
      receiverOnline,
      clientCount: room.clients.size,
    };
  }

  /**
   * Update client activity timestamp (for keepalive)
   */
  updateActivity(roomId: string, clientId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const client = room.clients.get(clientId);
    if (client) {
      client.lastActivity = Date.now();
    }
  }

  /**
   * Send a ping to keep connection alive
   */
  sendPing(roomId: string, clientId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const client = room.clients.get(clientId);
    if (!client) return;

    try {
      const message = `: ping\n\n`;
      const encoder = new TextEncoder();
      client.controller.enqueue(encoder.encode(message));
      client.lastActivity = Date.now();
    } catch {
      // Client may have disconnected
      room.clients.delete(clientId);
    }
  }
}

// Export singleton instance
export const signalingStore = new SignalingStore();
