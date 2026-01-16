'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  UseHandTrackingReturn,
  HandTrackingConfig,
  HandTrackingResults,
} from '@/types/hand-tracking';

const DEFAULT_CONFIG: HandTrackingConfig = {
  maxNumHands: 2,
  minDetectionConfidence: 0.7,
};

const WS_URL = 'ws://localhost:8000/ws/hand-tracking';

export function useHandTracking(
  config: HandTrackingConfig = DEFAULT_CONFIG
): UseHandTrackingReturn {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<HandTrackingResults | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isConnectingRef = useRef(false);

  // Initialize WebSocket connection
  useEffect(() => {
    const connectWebSocket = () => {
      if (isConnectingRef.current || wsRef.current?.readyState === WebSocket.OPEN) {
        return;
      }

      isConnectingRef.current = true;

      try {
        const ws = new WebSocket(WS_URL);

        ws.onopen = () => {
          console.log('WebSocket connected to hand tracking backend');
          setIsInitialized(true);
          setError(null);
          isConnectingRef.current = false;
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            if (data.error) {
              setError(data.error);
              setResults(null);
            } else {
              setResults(data.hands || null);
              setError(null);
            }

            setIsProcessing(false);
          } catch (err) {
            console.error('Error parsing WebSocket message:', err);
            setIsProcessing(false);
          }
        };

        ws.onerror = (event) => {
          console.error('WebSocket error:', event);
          // Don't set error state here - onclose will handle reconnection
          isConnectingRef.current = false;
        };

        ws.onclose = () => {
          console.log('WebSocket disconnected');
          setIsInitialized(false);
          isConnectingRef.current = false;

          // Attempt to reconnect after 3 seconds
          reconnectTimeoutRef.current = setTimeout(() => {
            console.log('Attempting to reconnect WebSocket...');
            connectWebSocket();
          }, 3000);
        };

        wsRef.current = ws;
      } catch (err) {
        console.error('Error creating WebSocket:', err);
        setError('Failed to connect to hand tracking backend');
        isConnectingRef.current = false;
      }
    };

    connectWebSocket();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }

      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const processFrame = useCallback(async (video: HTMLVideoElement) => {
    if (!isInitialized || isProcessing || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      setIsProcessing(true);

      // Create a canvas to capture the current video frame
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        setIsProcessing(false);
        return;
      }

      // Draw the current video frame to the canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Convert canvas to base64 image
      const base64Image = canvas.toDataURL('image/jpeg', 0.8);

      // Send the frame to the backend via WebSocket
      wsRef.current.send(base64Image);

      // Processing state will be set to false when we receive the response
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to process frame';
      setError(errorMessage);
      console.error('Frame processing error:', err);
      setIsProcessing(false);
    }
  }, [isInitialized, isProcessing]);

  const cleanup = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setIsInitialized(false);
    setResults(null);
    setError(null);
  }, []);

  return {
    isInitialized,
    isProcessing,
    error,
    results,
    processFrame,
    cleanup,
  };
}
