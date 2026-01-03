'use client';

/**
 * P2P Document Transfer Hook
 * High-level hook combining P2P connection + encryption for secure document transfer
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSignaling } from './useSignaling';
import {
  P2PConnection,
  createSenderConnection,
  createReceiverConnection,
} from '@/lib/p2p';
import {
  encryptDocument,
  decryptDocument,
} from '@/lib/crypto';
import type Peer from 'simple-peer';

// Timeout for P2P connection (30 seconds)
const P2P_CONNECTION_TIMEOUT_MS = 30000;

// Timeout for waiting for peer to come online (60 seconds)
const PEER_ONLINE_TIMEOUT_MS = 60000;

export interface SendDocumentResult {
  keyFragment: string;
  usedP2P: boolean;
}

export interface UseP2PTransferReturn {
  // For sender
  sendDocument: (pdfData: ArrayBuffer) => Promise<SendDocumentResult>;

  // For receiver
  receiveDocument: (keyFragment: string) => Promise<ArrayBuffer>;

  // Status
  isTransferring: boolean;
  progress: number;
  peerOnline: boolean;
  error: Error | null;

  // Connection state
  isConnected: boolean;
  signalingConnected: boolean;
}

export function useP2PTransfer(
  documentId: string,
  role: 'sender' | 'receiver'
): UseP2PTransferReturn {
  const [isTransferring, setIsTransferring] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const p2pConnectionRef = useRef<P2PConnection | null>(null);
  const receivedDataRef = useRef<ArrayBuffer | null>(null);
  const receiveResolveRef = useRef<((data: ArrayBuffer) => void) | null>(null);
  const receiveRejectRef = useRef<((error: Error) => void) | null>(null);

  // Use signaling hook for WebRTC signal exchange
  const {
    sendSignal,
    onSignal,
    isConnected: signalingConnected,
    peerOnline,
    error: signalingError,
  } = useSignaling(documentId, role);

  /**
   * Initialize P2P connection
   */
  const initializeP2P = useCallback(() => {
    // Clean up existing connection
    if (p2pConnectionRef.current) {
      p2pConnectionRef.current.close();
    }

    const isInitiator = role === 'sender';
    const createConnection = isInitiator
      ? createSenderConnection
      : createReceiverConnection;

    const connection = createConnection({
      onConnect: () => {
        setIsConnected(true);
        setError(null);
      },
      onDisconnect: () => {
        setIsConnected(false);
      },
      onData: (data: ArrayBuffer) => {
        receivedDataRef.current = data;
        if (receiveResolveRef.current) {
          receiveResolveRef.current(data);
          receiveResolveRef.current = null;
          receiveRejectRef.current = null;
        }
      },
      onError: (err: Error) => {
        setError(err);
        setIsConnected(false);
        if (receiveRejectRef.current) {
          receiveRejectRef.current(err);
          receiveRejectRef.current = null;
          receiveResolveRef.current = null;
        }
      },
      onProgress: (p: number) => {
        setProgress(p);
      },
      onSignal: (signal: Peer.SignalData) => {
        // Send signal to peer via signaling server
        sendSignal(signal).catch((err) => {
          console.error('Failed to send signal:', err);
        });
      },
    });

    p2pConnectionRef.current = connection;
    return connection;
  }, [role, sendSignal]);

  /**
   * Handle incoming signals from peer
   */
  useEffect(() => {
    onSignal((signal) => {
      if (p2pConnectionRef.current) {
        try {
          p2pConnectionRef.current.applySignal(signal as Peer.SignalData);
        } catch (err) {
          console.error('Failed to apply signal:', err);
        }
      }
    });
  }, [onSignal]);

  /**
   * Wait for peer to come online
   */
  const waitForPeer = useCallback((): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (peerOnline) {
        resolve();
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error('Timeout waiting for peer to come online'));
      }, PEER_ONLINE_TIMEOUT_MS);

      // Poll for peer online status
      const checkInterval = setInterval(() => {
        if (peerOnline) {
          clearTimeout(timeout);
          clearInterval(checkInterval);
          resolve();
        }
      }, 500);
    });
  }, [peerOnline]);

  /**
   * Wait for P2P connection to establish
   */
  const waitForConnection = useCallback((): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (isConnected && p2pConnectionRef.current?.isConnected()) {
        resolve();
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error('Timeout establishing P2P connection'));
      }, P2P_CONNECTION_TIMEOUT_MS);

      const checkInterval = setInterval(() => {
        if (isConnected && p2pConnectionRef.current?.isConnected()) {
          clearTimeout(timeout);
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }, [isConnected]);

  /**
   * Send document via P2P with encryption
   */
  const sendDocument = useCallback(
    async (pdfData: ArrayBuffer): Promise<SendDocumentResult> => {
      setIsTransferring(true);
      setProgress(0);
      setError(null);

      try {
        // Encrypt the document
        const { encryptedData, keyString } = await encryptDocument(pdfData);

        // Try P2P transfer first
        try {
          // Initialize P2P connection
          initializeP2P();

          // Wait for peer to be online
          await waitForPeer();

          // Wait for connection to establish
          await waitForConnection();

          // Send encrypted data via P2P
          if (p2pConnectionRef.current?.isConnected()) {
            await p2pConnectionRef.current.sendFile(encryptedData);

            return {
              keyFragment: keyString,
              usedP2P: true,
            };
          }
        } catch (p2pError) {
          console.warn('P2P transfer failed, falling back to server:', p2pError);
        }

        // Fallback: Store encrypted data on server
        // Note: This requires a server-side storage endpoint
        const response = await fetch('/api/documents/store', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Document-Id': documentId,
          },
          body: encryptedData,
        });

        if (!response.ok) {
          throw new Error('Failed to store document on server');
        }

        return {
          keyFragment: keyString,
          usedP2P: false,
        };
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to send document');
        setError(error);
        throw error;
      } finally {
        setIsTransferring(false);
      }
    },
    [documentId, initializeP2P, waitForPeer, waitForConnection]
  );

  /**
   * Receive document via P2P and decrypt
   */
  const receiveDocument = useCallback(
    async (keyFragment: string): Promise<ArrayBuffer> => {
      setIsTransferring(true);
      setProgress(0);
      setError(null);

      try {
        let encryptedData: ArrayBuffer;

        // Try P2P transfer first
        try {
          // Initialize P2P connection
          initializeP2P();

          // Wait for peer and connection
          await waitForPeer();
          await waitForConnection();

          // Wait for data from peer
          encryptedData = await new Promise<ArrayBuffer>((resolve, reject) => {
            receiveResolveRef.current = resolve;
            receiveRejectRef.current = reject;

            // Timeout
            setTimeout(() => {
              if (receiveRejectRef.current) {
                reject(new Error('Timeout waiting for P2P data'));
              }
            }, P2P_CONNECTION_TIMEOUT_MS);
          });
        } catch (p2pError) {
          console.warn('P2P receive failed, falling back to server:', p2pError);

          // Fallback: Fetch from server
          const response = await fetch(`/api/documents/retrieve?id=${documentId}`);

          if (!response.ok) {
            throw new Error('Failed to retrieve document from server');
          }

          encryptedData = await response.arrayBuffer();
        }

        // Decrypt the document
        const decryptedData = await decryptDocument(encryptedData, keyFragment);

        setProgress(1);
        return decryptedData;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to receive document');
        setError(error);
        throw error;
      } finally {
        setIsTransferring(false);
      }
    },
    [documentId, initializeP2P, waitForPeer, waitForConnection]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (p2pConnectionRef.current) {
        p2pConnectionRef.current.close();
        p2pConnectionRef.current = null;
      }
    };
  }, []);

  // Propagate signaling errors
  useEffect(() => {
    if (signalingError) {
      setError(signalingError);
    }
  }, [signalingError]);

  return {
    sendDocument,
    receiveDocument,
    isTransferring,
    progress,
    peerOnline,
    error,
    isConnected,
    signalingConnected,
  };
}
