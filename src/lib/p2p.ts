/**
 * P2P Connection Manager using simple-peer (WebRTC)
 * Handles peer connection establishment and chunked file transfer
 */

import Peer from 'simple-peer';

// Chunk size for file transfer (16KB)
export const CHUNK_SIZE = 16 * 1024;

// Message types for protocol
export const MessageType = {
  FILE_START: 'FILE_START',
  FILE_CHUNK: 'FILE_CHUNK',
  FILE_END: 'FILE_END',
  ACK: 'ACK',
} as const;

export type MessageTypeValue = (typeof MessageType)[keyof typeof MessageType];

export interface FileStartMessage {
  type: typeof MessageType.FILE_START;
  totalSize: number;
  totalChunks: number;
  hash: string;
}

export interface FileChunkMessage {
  type: typeof MessageType.FILE_CHUNK;
  chunkIndex: number;
  data: string; // base64 encoded
}

export interface FileEndMessage {
  type: typeof MessageType.FILE_END;
  hash: string;
}

export interface AckMessage {
  type: typeof MessageType.ACK;
  chunkIndex: number;
}

export type P2PMessage =
  | FileStartMessage
  | FileChunkMessage
  | FileEndMessage
  | AckMessage;

export interface P2PEvents {
  onConnect: () => void;
  onDisconnect: () => void;
  onData: (data: ArrayBuffer) => void;
  onError: (error: Error) => void;
  onProgress: (progress: number) => void;
  onSignal: (signal: Peer.SignalData) => void;
}

/**
 * P2P Connection class for WebRTC-based file transfer
 */
export class P2PConnection {
  private peer: Peer.Instance | null = null;
  private isInitiator: boolean;
  private events: Partial<P2PEvents>;
  private connected: boolean = false;
  private signalPromiseResolve: ((signal: Peer.SignalData) => void) | null = null;

  // File receiving state
  private receivingFile: boolean = false;
  private receivedChunks: Map<number, Uint8Array> = new Map();
  private expectedTotalChunks: number = 0;
  private expectedTotalSize: number = 0;
  private expectedHash: string = '';

  constructor(isInitiator: boolean, events: Partial<P2PEvents>) {
    this.isInitiator = isInitiator;
    this.events = events;
    this.initPeer();
  }

  /**
   * Initialize the peer connection
   */
  private initPeer(): void {
    this.peer = new Peer({
      initiator: this.isInitiator,
      trickle: true,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
        ],
      },
    });

    this.peer.on('signal', (signal: Peer.SignalData) => {
      // If we have a promise waiting, resolve it
      if (this.signalPromiseResolve) {
        this.signalPromiseResolve(signal);
        this.signalPromiseResolve = null;
      }
      // Also emit via events
      this.events.onSignal?.(signal);
    });

    this.peer.on('connect', () => {
      this.connected = true;
      this.events.onConnect?.();
    });

    this.peer.on('data', (data: Uint8Array) => {
      this.handleData(data);
    });

    this.peer.on('close', () => {
      this.connected = false;
      this.events.onDisconnect?.();
    });

    this.peer.on('error', (err: Error) => {
      this.connected = false;
      this.events.onError?.(err);
    });
  }

  /**
   * Generate signal data to share with peer
   * Returns the first signal (offer/answer)
   */
  getSignal(): Promise<Peer.SignalData> {
    return new Promise((resolve) => {
      if (this.signalPromiseResolve) {
        // Already waiting
        return;
      }
      this.signalPromiseResolve = resolve;
    });
  }

  /**
   * Apply received signal from peer
   */
  applySignal(signal: Peer.SignalData): void {
    if (!this.peer) {
      throw new Error('Peer not initialized');
    }
    this.peer.signal(signal);
  }

  /**
   * Handle incoming data from peer
   */
  private handleData(data: Uint8Array): void {
    try {
      const message: P2PMessage = JSON.parse(new TextDecoder().decode(data));

      switch (message.type) {
        case MessageType.FILE_START:
          this.handleFileStart(message);
          break;
        case MessageType.FILE_CHUNK:
          this.handleFileChunk(message);
          break;
        case MessageType.FILE_END:
          this.handleFileEnd(message);
          break;
        case MessageType.ACK:
          // ACK handling if needed for reliability
          break;
      }
    } catch (error) {
      console.error('Failed to parse P2P message:', error);
    }
  }

  /**
   * Handle file transfer start
   */
  private handleFileStart(message: FileStartMessage): void {
    this.receivingFile = true;
    this.receivedChunks.clear();
    this.expectedTotalChunks = message.totalChunks;
    this.expectedTotalSize = message.totalSize;
    this.expectedHash = message.hash;
    this.events.onProgress?.(0);
  }

  /**
   * Handle incoming file chunk
   */
  private handleFileChunk(message: FileChunkMessage): void {
    if (!this.receivingFile) return;

    // Decode base64 chunk data
    const chunkData = Uint8Array.from(atob(message.data), (c) =>
      c.charCodeAt(0)
    );
    this.receivedChunks.set(message.chunkIndex, chunkData);

    // Update progress
    const progress = this.receivedChunks.size / this.expectedTotalChunks;
    this.events.onProgress?.(progress);

    // Send ACK
    this.sendMessage({
      type: MessageType.ACK,
      chunkIndex: message.chunkIndex,
    });
  }

  /**
   * Handle file transfer end
   */
  private handleFileEnd(message: FileEndMessage): void {
    if (!this.receivingFile) return;

    // Reconstruct file from chunks
    const reconstructed = this.reconstructFile();

    if (reconstructed) {
      this.events.onData?.(reconstructed);
    }

    // Reset state
    this.receivingFile = false;
    this.receivedChunks.clear();
    this.events.onProgress?.(1);
  }

  /**
   * Reconstruct file from received chunks
   */
  private reconstructFile(): ArrayBuffer | null {
    // Check if we have all chunks
    if (this.receivedChunks.size !== this.expectedTotalChunks) {
      console.error(
        `Missing chunks: ${this.receivedChunks.size}/${this.expectedTotalChunks}`
      );
      return null;
    }

    // Combine chunks in order
    const combined = new Uint8Array(this.expectedTotalSize);
    let offset = 0;

    for (let i = 0; i < this.expectedTotalChunks; i++) {
      const chunk = this.receivedChunks.get(i);
      if (!chunk) {
        console.error(`Missing chunk ${i}`);
        return null;
      }
      combined.set(chunk, offset);
      offset += chunk.length;
    }

    return combined.buffer;
  }

  /**
   * Send a message to the peer
   */
  private sendMessage(message: P2PMessage): void {
    if (!this.peer || !this.connected) {
      throw new Error('Not connected to peer');
    }
    const encoded = new TextEncoder().encode(JSON.stringify(message));
    this.peer.send(encoded);
  }

  /**
   * Send file in chunks
   */
  async sendFile(data: ArrayBuffer): Promise<void> {
    if (!this.connected) {
      throw new Error('Not connected to peer');
    }

    const dataArray = new Uint8Array(data);
    const totalSize = data.byteLength;
    const totalChunks = Math.ceil(totalSize / CHUNK_SIZE);

    // Calculate hash for verification
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = new Uint8Array(hashBuffer);
    const hash = Array.from(hashArray)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    // Send file start message
    this.sendMessage({
      type: MessageType.FILE_START,
      totalSize,
      totalChunks,
      hash,
    });

    // Send chunks with small delay to prevent buffer overflow
    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, totalSize);
      const chunk = dataArray.slice(start, end);

      // Convert to base64 for JSON serialization
      const base64Chunk = btoa(String.fromCharCode(...chunk));

      this.sendMessage({
        type: MessageType.FILE_CHUNK,
        chunkIndex: i,
        data: base64Chunk,
      });

      // Update progress
      this.events.onProgress?.((i + 1) / totalChunks);

      // Small delay to prevent flooding
      if (i % 10 === 9) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }

    // Send file end message
    this.sendMessage({
      type: MessageType.FILE_END,
      hash,
    });
  }

  /**
   * Check if connected to peer
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Close the connection
   */
  close(): void {
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.connected = false;
    this.receivingFile = false;
    this.receivedChunks.clear();
  }
}

/**
 * Create a new P2P connection as initiator (sender)
 */
export function createSenderConnection(events: Partial<P2PEvents>): P2PConnection {
  return new P2PConnection(true, events);
}

/**
 * Create a new P2P connection as receiver
 */
export function createReceiverConnection(events: Partial<P2PEvents>): P2PConnection {
  return new P2PConnection(false, events);
}
