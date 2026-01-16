'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { Hand } from '@/types/hand-tracking';
import type {
  DetectedSign,
  SignDetectorConfig,
  UseSignDetectorReturn,
} from '@/types/sign-detection';
import { DetectionState } from '@/types/sign-detection';
import { matchSign } from '@/lib/signPatterns';

const DEFAULT_CONFIG: Required<SignDetectorConfig> = {
  minConfidence: 0.75,
  debounceMs: 1000,
  confirmationFrames: 3,
  cooldownMs: 1500,
};

export function useSignDetector(
  config: SignDetectorConfig = {}
): UseSignDetectorReturn {
  const cfg = { ...DEFAULT_CONFIG, ...config };

  const [currentSign, setCurrentSign] = useState<DetectedSign | null>(null);
  const [detectedSigns, setDetectedSigns] = useState<DetectedSign[]>([]);
  const [detectionState, setDetectionState] = useState<DetectionState>(
    DetectionState.IDLE
  );

  // State machine refs
  const confirmationCountRef = useRef(0);
  const lastDetectedSignRef = useRef<string | null>(null);
  const lastDetectionTimeRef = useRef<number>(0);
  const cooldownTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const detectionStartTimeRef = useRef<number>(0);

  // Clear cooldown timeout on unmount
  useEffect(() => {
    return () => {
      if (cooldownTimeoutRef.current) {
        clearTimeout(cooldownTimeoutRef.current);
      }
    };
  }, []);

  const detectSign = useCallback(
    (hands: Hand[]) => {
      const now = Date.now();

      // State machine implementation
      switch (detectionState) {
        case DetectionState.IDLE: {
          // Try to match a sign
          const match = matchSign(hands);

          if (match && match.confidence >= cfg.minConfidence) {
            // Check debounce - don't detect same sign too quickly
            if (
              lastDetectedSignRef.current === match.sign &&
              now - lastDetectionTimeRef.current < cfg.debounceMs
            ) {
              return;
            }

            // Start detection process
            setDetectionState(DetectionState.DETECTING);
            confirmationCountRef.current = 1;
            lastDetectedSignRef.current = match.sign;
            detectionStartTimeRef.current = now;

            setCurrentSign({
              sign: match.sign,
              confidence: match.confidence,
              timestamp: now,
              startTime: now,
              state: DetectionState.DETECTING,
              category: match.category,
            });
          }
          break;
        }

        case DetectionState.DETECTING: {
          // Confirm the sign by requiring consistent detection
          const match = matchSign(hands);

          if (
            match &&
            match.sign === lastDetectedSignRef.current &&
            match.confidence >= cfg.minConfidence
          ) {
            confirmationCountRef.current++;

            // Update confidence (average)
            if (currentSign) {
              setCurrentSign({
                ...currentSign,
                confidence:
                  (currentSign.confidence + match.confidence) / 2,
              });
            }

            // Confirm after required frames
            if (confirmationCountRef.current >= cfg.confirmationFrames) {
              setDetectionState(DetectionState.CONFIRMED);

              const confirmedSign: DetectedSign = {
                sign: match.sign,
                confidence: match.confidence,
                timestamp: now,
                startTime: detectionStartTimeRef.current,
                endTime: now,
                state: DetectionState.CONFIRMED,
                category: match.category,
              };

              setCurrentSign(confirmedSign);

              // Add to detected signs history
              setDetectedSigns((prev) => [confirmedSign, ...prev].slice(0, 50)); // Keep last 50

              lastDetectionTimeRef.current = now;

              // Move to cooldown after a brief moment
              setTimeout(() => {
                setDetectionState(DetectionState.COOLDOWN);

                cooldownTimeoutRef.current = setTimeout(() => {
                  setDetectionState(DetectionState.IDLE);
                  setCurrentSign(null);
                  confirmationCountRef.current = 0;
                }, cfg.cooldownMs);
              }, 500); // Show confirmed state for 500ms
            }
          } else {
            // Detection failed - reset to idle
            setDetectionState(DetectionState.IDLE);
            setCurrentSign(null);
            confirmationCountRef.current = 0;
          }
          break;
        }

        case DetectionState.CONFIRMED:
        case DetectionState.COOLDOWN:
          // Do nothing during cooldown
          break;

        default:
          break;
      }
    },
    [detectionState, currentSign, cfg]
  );

  const clearHistory = useCallback(() => {
    setDetectedSigns([]);
  }, []);

  return {
    currentSign,
    detectedSigns,
    detectionState,
    detectSign,
    clearHistory,
  };
}
