import type { Hand, Keypoint } from '@/types/hand-tracking';
import type { SignPattern } from '@/types/sign-detection';
import { ASL_ALPHABET_PATTERNS, matchASLLetter } from './aslAlphabet';

// Helper function to calculate distance between two keypoints
function distance(p1: Keypoint, p2: Keypoint): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Helper function to check if finger is extended
function isFingerExtended(
  tip: Keypoint,
  pip: Keypoint,
  mcp: Keypoint,
  wrist: Keypoint
): boolean {
  const tipToWrist = distance(tip, wrist);
  const pipToWrist = distance(pip, wrist);
  const mcpToWrist = distance(mcp, wrist);

  // Finger is extended if tip is farther from wrist than intermediate joints
  return tipToWrist > pipToWrist && pipToWrist > mcpToWrist;
}

// Helper function to check if thumb is extended
function isThumbExtended(hand: Hand): boolean {
  const thumbTip = hand.keypoints[4];
  const thumbIp = hand.keypoints[3];
  const thumbMcp = hand.keypoints[2];
  const wrist = hand.keypoints[0];

  const tipToWrist = distance(thumbTip, wrist);
  const ipToWrist = distance(thumbIp, wrist);

  return tipToWrist > ipToWrist;
}

// Check finger states for a hand
interface FingerStates {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

function getFingerStates(hand: Hand): FingerStates {
  const wrist = hand.keypoints[0];

  return {
    thumb: isThumbExtended(hand),
    index: isFingerExtended(hand.keypoints[8], hand.keypoints[6], hand.keypoints[5], wrist),
    middle: isFingerExtended(hand.keypoints[12], hand.keypoints[10], hand.keypoints[9], wrist),
    ring: isFingerExtended(hand.keypoints[16], hand.keypoints[14], hand.keypoints[13], wrist),
    pinky: isFingerExtended(hand.keypoints[20], hand.keypoints[18], hand.keypoints[17], wrist),
  };
}

// Sign pattern definitions
export const SIGN_PATTERNS: SignPattern[] = [
  // Thumbs Up
  {
    name: 'THUMBS_UP',
    description: 'Thumbs up gesture',
    minConfidence: 0.75,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;

      const hand = hands[0];
      const fingers = getFingerStates(hand);

      // Thumb extended, all other fingers closed
      if (fingers.thumb && !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
        // Check if thumb is pointing upward (y coordinate of tip < y of wrist)
        const thumbTip = hand.keypoints[4];
        const wrist = hand.keypoints[0];

        if (thumbTip.y < wrist.y) {
          return 0.9;
        }
      }

      return 0;
    },
  },

  // Peace Sign / Victory
  {
    name: 'PEACE',
    description: 'Peace sign (index and middle fingers extended)',
    minConfidence: 0.75,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;

      const hand = hands[0];
      const fingers = getFingerStates(hand);

      // Index and middle extended, others closed
      if (!fingers.thumb && fingers.index && fingers.middle && !fingers.ring && !fingers.pinky) {
        // Check if fingers are separated (V shape)
        const indexTip = hand.keypoints[8];
        const middleTip = hand.keypoints[12];
        const separation = distance(indexTip, middleTip);
        const wrist = hand.keypoints[0];
        const palmWidth = distance(hand.keypoints[5], hand.keypoints[17]);

        // Fingers should be separated enough
        if (separation > palmWidth * 0.3) {
          return 0.85;
        }
      }

      return 0;
    },
  },

  // Pointing
  {
    name: 'POINTING',
    description: 'Pointing gesture (index finger extended)',
    minConfidence: 0.75,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;

      const hand = hands[0];
      const fingers = getFingerStates(hand);

      // Only index finger extended
      if (!fingers.thumb && fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
        return 0.85;
      }

      return 0;
    },
  },

  // Open Palm / Stop
  {
    name: 'OPEN_PALM',
    description: 'Open palm (all fingers extended)',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;

      const hand = hands[0];
      const fingers = getFingerStates(hand);

      // All fingers extended
      if (fingers.thumb && fingers.index && fingers.middle && fingers.ring && fingers.pinky) {
        return 0.8;
      }

      return 0;
    },
  },

  // Fist / Rock
  {
    name: 'FIST',
    description: 'Closed fist (all fingers closed)',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;

      const hand = hands[0];
      const fingers = getFingerStates(hand);

      // All fingers closed
      if (!fingers.thumb && !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
        return 0.8;
      }

      return 0;
    },
  },

  // OK Sign
  {
    name: 'OK',
    description: 'OK sign (thumb and index form circle)',
    minConfidence: 0.75,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;

      const hand = hands[0];
      const fingers = getFingerStates(hand);

      // Middle, ring, and pinky extended
      if (fingers.middle && fingers.ring && fingers.pinky) {
        // Check if thumb tip and index tip are close (forming circle)
        const thumbTip = hand.keypoints[4];
        const indexTip = hand.keypoints[8];
        const proximity = distance(thumbTip, indexTip);
        const wrist = hand.keypoints[0];
        const palmWidth = distance(hand.keypoints[5], hand.keypoints[17]);

        // Tips should be close together
        if (proximity < palmWidth * 0.3) {
          return 0.85;
        }
      }

      return 0;
    },
  },

  // Two Hands Together
  {
    name: 'CLAP',
    description: 'Two hands together/clapping',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 2) return 0;

      // Check if both palms are facing each other and close
      const hand1Center = hands[0].keypoints[9]; // Middle finger base
      const hand2Center = hands[1].keypoints[9];

      const handDistance = distance(hand1Center, hand2Center);
      const hand1PalmWidth = distance(hands[0].keypoints[5], hands[0].keypoints[17]);

      // Hands should be close together
      if (handDistance < hand1PalmWidth * 1.5) {
        return 0.75;
      }

      return 0;
    },
  },
];

// Combined patterns: ASL alphabet + gesture patterns
export const ALL_SIGN_PATTERNS: SignPattern[] = [
  ...ASL_ALPHABET_PATTERNS,
  ...SIGN_PATTERNS,
];

// Get the best matching sign from hand data
export function matchSign(hands: Hand[]): { sign: string; confidence: number; category: 'asl-letter' | 'gesture' } | null {
  if (!hands || hands.length === 0) {
    return null;
  }

  let bestMatch: { sign: string; confidence: number; category: 'asl-letter' | 'gesture' } | null = null;

  // First check ASL alphabet (higher priority for fingerspelling)
  const aslMatch = matchASLLetter(hands);
  if (aslMatch) {
    bestMatch = { ...aslMatch, category: 'asl-letter' };
  }

  // Then check gesture patterns
  for (const pattern of SIGN_PATTERNS) {
    const confidence = pattern.matcher(hands);

    if (confidence >= pattern.minConfidence) {
      if (!bestMatch || confidence > bestMatch.confidence) {
        bestMatch = {
          sign: pattern.name,
          confidence,
          category: 'gesture',
        };
      }
    }
  }

  return bestMatch;
}

// Export for direct ASL alphabet matching
export { matchASLLetter };
