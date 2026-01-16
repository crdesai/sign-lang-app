import type { Hand } from './hand-tracking';

// Sign detection states (state machine)
export enum DetectionState {
  IDLE = 'IDLE',           // No sign being detected
  DETECTING = 'DETECTING', // Sign pattern being analyzed
  CONFIRMED = 'CONFIRMED', // Sign confirmed and locked
  COOLDOWN = 'COOLDOWN',   // Waiting before next detection
}

// Sign categories
export type SignCategory = 'asl-letter' | 'gesture';

// Detected sign with metadata
export interface DetectedSign {
  sign: string;
  confidence: number;
  timestamp: number;
  startTime: number;
  endTime?: number;
  state: DetectionState;
  category?: SignCategory;
}

// Sign gesture patterns
export interface SignPattern {
  name: string;
  description: string;
  minConfidence: number;
  matcher: (hands: Hand[]) => number; // Returns confidence score 0-1
}

// Sign detector configuration
export interface SignDetectorConfig {
  minConfidence?: number;      // Minimum confidence to detect (0-1)
  debounceMs?: number;          // Debounce time between detections
  confirmationFrames?: number;  // Frames to confirm a sign
  cooldownMs?: number;          // Cooldown after detection
}

// Sign detector return type
export interface UseSignDetectorReturn {
  currentSign: DetectedSign | null;
  detectedSigns: DetectedSign[];
  detectionState: DetectionState;
  detectSign: (hands: Hand[]) => void;
  clearHistory: () => void;
}
