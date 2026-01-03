'use client';

/**
 * Signaling Client Hook
 * Connects to the signaling server via SSE and handles WebRTC signal exchange
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientRole } from '@/lib/signaling-store';

export interface SignalingMessage {
  type: string;
  signal?: unknown;
  fromRole?: ClientRole;
  role?: ClientRole;
  clientId?: string;
  roomInfo?: {
    senderOnline: boolean;
    receiverOnline: boolean;
    clientCount: number;
  };
  timestamp?: number;
}

export interface UseSignalingReturn {
  sendSignal: (signal: unknown, targetRole?: ClientRole) => Promise<void>;
  onSignal: (callback: (signal: unknown, fromRole?: ClientRole) => void) => void;
  isConnected: boolean;
  peerOnline: boolean;
  error: Error | null;
  reconnect: () => void;
}

export function useSignaling(
  documentId: string,
  role: ClientRole
): UseSignalingReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const signalCallbackRef = useRef<((signal: unknown, fromRole?: ClientRole) => void) | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const maxReconnectAttempts = 5;
  const baseReconnectDelay = 1000;

  /**
   * Connect to the signaling server via SSE
   */
  const connect = useCallback(() => {
    // Clean up existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const url = `/api/signaling?documentId=${encodeURIComponent(documentId)}&role=${role}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => {
      setIsConnected(true);
      setError(null);
      reconnectAttemptsRef.current = 0;
    };

    eventSource.onmessage = (event) => {
      try {
        const message: SignalingMessage = JSON.parse(event.data);

        switch (message.type) {
          case 'connected':
            // Initial connection established
            if (message.roomInfo) {
              const peerRole = role === 'sender' ? 'receiverOnline' : 'senderOnline';
              setPeerOnline(message.roomInfo[peerRole]);
            }
            break;

          case 'signal':
            // Received WebRTC signal from peer
            if (message.signal && signalCallbackRef.current) {
              signalCallbackRef.current(message.signal, message.fromRole);
            }
            break;

          case 'peer-joined':
            // A peer joined the room
            if (
              (role === 'sender' && message.role === 'receiver') ||
              (role === 'receiver' && message.role === 'sender')
            ) {
              setPeerOnline(true);
            }
            break;

          case 'peer-left':
            // A peer left the room
            if (
              (role === 'sender' && message.role === 'receiver') ||
              (role === 'receiver' && message.role === 'sender')
            ) {
              setPeerOnline(false);
            }
            break;
        }
      } catch (err) {
        console.error('Failed to parse signaling message:', err);
      }
    };

    eventSource.onerror = () => {
      setIsConnected(false);
      eventSource.close();

      // Attempt reconnection with exponential backoff
      if (reconnectAttemptsRef.current < maxReconnectAttempts) {
        const delay = baseReconnectDelay * Math.pow(2, reconnectAttemptsRef.current);
        reconnectAttemptsRef.current++;

        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      } else {
        setError(new Error('Failed to connect to signaling server after multiple attempts'));
      }
    };
  }, [documentId, role]);

  /**
   * Send signal to peer
   */
  const sendSignal = useCallback(
    async (signal: unknown, targetRole?: ClientRole): Promise<void> => {
      try {
        const response = await fetch('/api/signaling', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            documentId,
            signal,
            fromRole: role,
            targetRole: targetRole || (role === 'sender' ? 'receiver' : 'sender'),
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to send signal');
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to send signal');
        setError(error);
        throw error;
      }
    },
    [documentId, role]
  );

  /**
   * Register callback for incoming signals
   */
  const onSignal = useCallback(
    (callback: (signal: unknown, fromRole?: ClientRole) => void): void => {
      signalCallbackRef.current = callback;
    },
    []
  );

  /**
   * Manual reconnect
   */
  const reconnect = useCallback(() => {
    reconnectAttemptsRef.current = 0;
    setError(null);
    connect();
  }, [connect]);

  // Connect on mount
  useEffect(() => {
    if (documentId && role) {
      connect();
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, [documentId, role, connect]);

  return {
    sendSignal,
    onSignal,
    isConnected,
    peerOnline,
    error,
    reconnect,
  };
}
