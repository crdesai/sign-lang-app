import type { Hand, Keypoint } from '@/types/hand-tracking';
import type { SignPattern } from '@/types/sign-detection';

// MediaPipe Hand Landmark Indices
// 0: WRIST
// 1-4: THUMB (CMC, MCP, IP, TIP)
// 5-8: INDEX (MCP, PIP, DIP, TIP)
// 9-12: MIDDLE (MCP, PIP, DIP, TIP)
// 13-16: RING (MCP, PIP, DIP, TIP)
// 17-20: PINKY (MCP, PIP, DIP, TIP)

const LANDMARKS = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
};

// Helper: Calculate distance between two points
function distance(p1: Keypoint, p2: Keypoint): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Helper: Calculate 3D distance if z is available
function distance3D(p1: Keypoint, p2: Keypoint): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  const dz = (p1.z ?? 0) - (p2.z ?? 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// Helper: Get palm width for relative measurements
function getPalmWidth(hand: Hand): number {
  return distance(hand.keypoints[LANDMARKS.INDEX_MCP], hand.keypoints[LANDMARKS.PINKY_MCP]);
}

// Helper: Calculate angle between three points (in degrees)
function angleBetweenPoints(p1: Keypoint, p2: Keypoint, p3: Keypoint): number {
  const v1 = { x: p1.x - p2.x, y: p1.y - p2.y };
  const v2 = { x: p3.x - p2.x, y: p3.y - p2.y };

  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
  const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);

  if (mag1 === 0 || mag2 === 0) return 0;

  const cosAngle = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return Math.acos(cosAngle) * (180 / Math.PI);
}

// Finger curl detection (0 = straight, 1 = fully curled)
interface FingerCurl {
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

function getFingerCurl(hand: Hand): FingerCurl {
  const kp = hand.keypoints;
  const wrist = kp[LANDMARKS.WRIST];
  const palmWidth = getPalmWidth(hand);

  // For each finger, measure how curled it is based on tip distance to palm
  // and angle at joints

  const measureCurl = (mcp: number, pip: number, dip: number, tip: number): number => {
    const tipPoint = kp[tip];
    const mcpPoint = kp[mcp];
    const pipPoint = kp[pip];
    const dipPoint = kp[dip];

    // Angle-based curl detection
    const pipAngle = angleBetweenPoints(mcpPoint, pipPoint, dipPoint);
    const dipAngle = angleBetweenPoints(pipPoint, dipPoint, tipPoint);

    // Straight finger ~180 degrees, curled ~60-90 degrees
    const pipCurl = 1 - (pipAngle / 180);
    const dipCurl = 1 - (dipAngle / 180);

    // Also check if tip is close to palm (highly curled)
    const tipToPalm = distance(tipPoint, wrist);
    const mcpToPalm = distance(mcpPoint, wrist);
    const distanceCurl = tipToPalm < mcpToPalm ? 0.8 : 0;

    return Math.max(0, Math.min(1, (pipCurl + dipCurl) / 2 + distanceCurl * 0.3));
  };

  // Thumb curl is different - measure based on tip position relative to index MCP
  const thumbTip = kp[LANDMARKS.THUMB_TIP];
  const thumbMcp = kp[LANDMARKS.THUMB_MCP];
  const indexMcp = kp[LANDMARKS.INDEX_MCP];
  const thumbToIndex = distance(thumbTip, indexMcp);
  const thumbCurl = thumbToIndex < palmWidth * 0.5 ? 0.8 : thumbToIndex < palmWidth ? 0.4 : 0;

  return {
    thumb: thumbCurl,
    index: measureCurl(LANDMARKS.INDEX_MCP, LANDMARKS.INDEX_PIP, LANDMARKS.INDEX_DIP, LANDMARKS.INDEX_TIP),
    middle: measureCurl(LANDMARKS.MIDDLE_MCP, LANDMARKS.MIDDLE_PIP, LANDMARKS.MIDDLE_DIP, LANDMARKS.MIDDLE_TIP),
    ring: measureCurl(LANDMARKS.RING_MCP, LANDMARKS.RING_PIP, LANDMARKS.RING_DIP, LANDMARKS.RING_TIP),
    pinky: measureCurl(LANDMARKS.PINKY_MCP, LANDMARKS.PINKY_PIP, LANDMARKS.PINKY_DIP, LANDMARKS.PINKY_TIP),
  };
}

// Check if finger is extended (straight and away from palm)
interface FingerExtension {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

function getFingerExtension(hand: Hand, curlThreshold = 0.4): FingerExtension {
  const curl = getFingerCurl(hand);
  const kp = hand.keypoints;
  const wrist = kp[LANDMARKS.WRIST];

  // Finger is extended if curl is low AND tip is farther from wrist than MCP
  const isExtended = (tip: number, mcp: number, curlValue: number): boolean => {
    const tipDist = distance(kp[tip], wrist);
    const mcpDist = distance(kp[mcp], wrist);
    return curlValue < curlThreshold && tipDist > mcpDist * 0.9;
  };

  // Thumb extension is special
  const thumbTip = kp[LANDMARKS.THUMB_TIP];
  const thumbMcp = kp[LANDMARKS.THUMB_MCP];
  const indexMcp = kp[LANDMARKS.INDEX_MCP];
  const thumbExtended = distance(thumbTip, indexMcp) > getPalmWidth(hand) * 0.6;

  return {
    thumb: thumbExtended,
    index: isExtended(LANDMARKS.INDEX_TIP, LANDMARKS.INDEX_MCP, curl.index),
    middle: isExtended(LANDMARKS.MIDDLE_TIP, LANDMARKS.MIDDLE_MCP, curl.middle),
    ring: isExtended(LANDMARKS.RING_TIP, LANDMARKS.RING_MCP, curl.ring),
    pinky: isExtended(LANDMARKS.PINKY_TIP, LANDMARKS.PINKY_MCP, curl.pinky),
  };
}

// Check if two fingertips are touching
function areTipsTouching(hand: Hand, tip1: number, tip2: number, threshold = 0.25): boolean {
  const palmWidth = getPalmWidth(hand);
  const dist = distance(hand.keypoints[tip1], hand.keypoints[tip2]);
  return dist < palmWidth * threshold;
}

// Check if thumb tip is touching a fingertip
function isThumbTouching(hand: Hand, fingerTip: number, threshold = 0.3): boolean {
  return areTipsTouching(hand, LANDMARKS.THUMB_TIP, fingerTip, threshold);
}

// Check if fingers are spread apart or together
function areFingersTogether(hand: Hand, threshold = 0.2): boolean {
  const palmWidth = getPalmWidth(hand);
  const kp = hand.keypoints;

  const indexMiddle = distance(kp[LANDMARKS.INDEX_TIP], kp[LANDMARKS.MIDDLE_TIP]);
  const middleRing = distance(kp[LANDMARKS.MIDDLE_TIP], kp[LANDMARKS.RING_TIP]);
  const ringPinky = distance(kp[LANDMARKS.RING_TIP], kp[LANDMARKS.PINKY_TIP]);

  return indexMiddle < palmWidth * threshold &&
         middleRing < palmWidth * threshold &&
         ringPinky < palmWidth * threshold;
}

// Check thumb position relative to palm
type ThumbPosition = 'across' | 'side' | 'up' | 'out';

function getThumbPosition(hand: Hand): ThumbPosition {
  const kp = hand.keypoints;
  const thumbTip = kp[LANDMARKS.THUMB_TIP];
  const indexMcp = kp[LANDMARKS.INDEX_MCP];
  const pinkyMcp = kp[LANDMARKS.PINKY_MCP];
  const wrist = kp[LANDMARKS.WRIST];

  // Check if thumb is across the palm (between index and pinky MCPs)
  const thumbX = thumbTip.x;
  const indexX = indexMcp.x;
  const pinkyX = pinkyMcp.x;

  if ((thumbX > Math.min(indexX, pinkyX) && thumbX < Math.max(indexX, pinkyX))) {
    return 'across';
  }

  // Check if thumb is pointing up
  if (thumbTip.y < wrist.y - getPalmWidth(hand) * 0.5) {
    return 'up';
  }

  // Check if thumb is to the side
  const palmWidth = getPalmWidth(hand);
  if (distance(thumbTip, indexMcp) > palmWidth * 0.8) {
    return 'out';
  }

  return 'side';
}

// ASL Alphabet Patterns
export const ASL_ALPHABET_PATTERNS: SignPattern[] = [
  // A: Fist with thumb to the side of index finger
  {
    name: 'A',
    description: 'ASL letter A - Fist with thumb beside index finger',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const curl = getFingerCurl(hand);

      // All fingers curled, thumb to the side (not across)
      const fingersCurled = !ext.index && !ext.middle && !ext.ring && !ext.pinky;
      const thumbPosition = getThumbPosition(hand);

      if (fingersCurled && (thumbPosition === 'side' || thumbPosition === 'up')) {
        // Thumb should not be tucked under fingers
        const thumbTip = hand.keypoints[LANDMARKS.THUMB_TIP];
        const indexPip = hand.keypoints[LANDMARKS.INDEX_PIP];
        if (thumbTip.y < indexPip.y) {
          return 0.85;
        }
        return 0.75;
      }
      return 0;
    },
  },

  // B: Flat hand, fingers together pointing up, thumb tucked across palm
  {
    name: 'B',
    description: 'ASL letter B - Flat hand with thumb across palm',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // All four fingers extended and together
      const fingersExtended = ext.index && ext.middle && ext.ring && ext.pinky;
      const fingersTogether = areFingersTogether(hand, 0.25);
      const thumbPosition = getThumbPosition(hand);

      if (fingersExtended && fingersTogether && thumbPosition === 'across') {
        return 0.85;
      }
      if (fingersExtended && fingersTogether) {
        return 0.7;
      }
      return 0;
    },
  },

  // C: Curved hand like holding a cup
  {
    name: 'C',
    description: 'ASL letter C - Curved hand shape',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const curl = getFingerCurl(hand);
      const kp = hand.keypoints;

      // Fingers should be partially curled (not fully extended, not fist)
      const partialCurl = curl.index > 0.2 && curl.index < 0.7 &&
                         curl.middle > 0.2 && curl.middle < 0.7 &&
                         curl.ring > 0.2 && curl.ring < 0.7 &&
                         curl.pinky > 0.2 && curl.pinky < 0.7;

      // Thumb and index should form an opening (C shape)
      const thumbTip = kp[LANDMARKS.THUMB_TIP];
      const indexTip = kp[LANDMARKS.INDEX_TIP];
      const palmWidth = getPalmWidth(hand);
      const opening = distance(thumbTip, indexTip);

      if (partialCurl && opening > palmWidth * 0.4 && opening < palmWidth * 1.2) {
        return 0.8;
      }
      return 0;
    },
  },

  // D: Index pointing up, other fingers touch thumb
  {
    name: 'D',
    description: 'ASL letter D - Index up, others form circle with thumb',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // Index extended, others curled
      if (ext.index && !ext.middle && !ext.ring && !ext.pinky) {
        // Check if middle finger tip touches thumb
        const thumbTouchingMiddle = isThumbTouching(hand, LANDMARKS.MIDDLE_TIP, 0.35);
        if (thumbTouchingMiddle) {
          return 0.85;
        }
        return 0.7;
      }
      return 0;
    },
  },

  // E: All fingers curled, fingertips touching palm, thumb across
  {
    name: 'E',
    description: 'ASL letter E - Fingers curled to palm',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const curl = getFingerCurl(hand);
      const ext = getFingerExtension(hand);

      // All fingers tightly curled
      const allCurled = curl.index > 0.6 && curl.middle > 0.6 &&
                       curl.ring > 0.6 && curl.pinky > 0.6;
      const noneExtended = !ext.index && !ext.middle && !ext.ring && !ext.pinky;

      // Thumb should be across/in front of fingers
      const thumbPosition = getThumbPosition(hand);

      if (allCurled && noneExtended && thumbPosition === 'across') {
        return 0.8;
      }
      if (allCurled && noneExtended) {
        return 0.7;
      }
      return 0;
    },
  },

  // F: OK sign - thumb and index touch, other three fingers extended
  {
    name: 'F',
    description: 'ASL letter F - Thumb and index circle, others extended',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // Middle, ring, pinky extended
      if (ext.middle && ext.ring && ext.pinky) {
        // Thumb touching index tip
        if (isThumbTouching(hand, LANDMARKS.INDEX_TIP, 0.3)) {
          return 0.85;
        }
      }
      return 0;
    },
  },

  // G: Index and thumb pointing to the side (like pointing sideways)
  {
    name: 'G',
    description: 'ASL letter G - Index and thumb pointing sideways',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index somewhat extended, others curled
      if (!ext.middle && !ext.ring && !ext.pinky) {
        // Check horizontal orientation (index pointing sideways)
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const indexMcp = kp[LANDMARKS.INDEX_MCP];
        const horizontalDiff = Math.abs(indexTip.x - indexMcp.x);
        const verticalDiff = Math.abs(indexTip.y - indexMcp.y);

        // More horizontal than vertical
        if (horizontalDiff > verticalDiff) {
          // Thumb parallel to index
          const thumbTip = kp[LANDMARKS.THUMB_TIP];
          const thumbMcp = kp[LANDMARKS.THUMB_MCP];
          const thumbHorizontal = Math.abs(thumbTip.x - thumbMcp.x) > Math.abs(thumbTip.y - thumbMcp.y);

          if (thumbHorizontal) {
            return 0.8;
          }
          return 0.7;
        }
      }
      return 0;
    },
  },

  // H: Index and middle extended horizontally, others curled
  {
    name: 'H',
    description: 'ASL letter H - Index and middle pointing sideways',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index and middle extended, others curled
      if (ext.index && ext.middle && !ext.ring && !ext.pinky) {
        // Check horizontal orientation
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const middleTip = kp[LANDMARKS.MIDDLE_TIP];
        const wrist = kp[LANDMARKS.WRIST];

        const indexHorizontal = Math.abs(indexTip.x - wrist.x) > Math.abs(indexTip.y - wrist.y);
        const middleHorizontal = Math.abs(middleTip.x - wrist.x) > Math.abs(middleTip.y - wrist.y);

        if (indexHorizontal && middleHorizontal) {
          return 0.85;
        }
      }
      return 0;
    },
  },

  // I: Pinky extended, all others curled
  {
    name: 'I',
    description: 'ASL letter I - Pinky extended only',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // Only pinky extended
      if (!ext.index && !ext.middle && !ext.ring && ext.pinky) {
        // Thumb should be curled or to side
        if (!ext.thumb) {
          return 0.85;
        }
        return 0.75;
      }
      return 0;
    },
  },

  // J: Like I but with motion - for now detect static pinky up
  {
    name: 'J',
    description: 'ASL letter J - Pinky up (motion required for full J)',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      // J requires motion, so we match it like I for now
      // A more advanced implementation would track motion
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      if (!ext.index && !ext.middle && !ext.ring && ext.pinky) {
        return 0.7; // Lower confidence since we can't detect motion
      }
      return 0;
    },
  },

  // K: Index and middle up in V shape, thumb between them
  {
    name: 'K',
    description: 'ASL letter K - Index and middle up, thumb between',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index and middle extended, ring and pinky curled
      if (ext.index && ext.middle && !ext.ring && !ext.pinky) {
        // Thumb should be extended between index and middle
        const thumbTip = kp[LANDMARKS.THUMB_TIP];
        const indexMcp = kp[LANDMARKS.INDEX_MCP];
        const middleMcp = kp[LANDMARKS.MIDDLE_MCP];

        // Check if thumb is positioned between index and middle base
        const thumbNearBase = distance(thumbTip, indexMcp) < getPalmWidth(hand) * 0.6 ||
                             distance(thumbTip, middleMcp) < getPalmWidth(hand) * 0.6;

        if (thumbNearBase && ext.thumb) {
          return 0.85;
        }
        return 0.7;
      }
      return 0;
    },
  },

  // L: L shape - index up, thumb out to side
  {
    name: 'L',
    description: 'ASL letter L - Index up, thumb out (L shape)',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index extended, others curled, thumb extended to side
      if (ext.index && !ext.middle && !ext.ring && !ext.pinky && ext.thumb) {
        // Check L shape - index vertical, thumb horizontal
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const indexMcp = kp[LANDMARKS.INDEX_MCP];
        const thumbTip = kp[LANDMARKS.THUMB_TIP];
        const thumbMcp = kp[LANDMARKS.THUMB_MCP];

        const indexVertical = Math.abs(indexTip.y - indexMcp.y) > Math.abs(indexTip.x - indexMcp.x);
        const thumbHorizontal = Math.abs(thumbTip.x - thumbMcp.x) > Math.abs(thumbTip.y - thumbMcp.y);

        if (indexVertical && thumbHorizontal) {
          return 0.9;
        }
        return 0.75;
      }
      return 0;
    },
  },

  // M: Fist with thumb under three fingers (index, middle, ring)
  {
    name: 'M',
    description: 'ASL letter M - Thumb under three fingers',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const curl = getFingerCurl(hand);
      const kp = hand.keypoints;

      // All fingers curled
      if (!ext.index && !ext.middle && !ext.ring && !ext.pinky) {
        // Thumb should be under/between the curled fingers
        const thumbTip = kp[LANDMARKS.THUMB_TIP];
        const ringMcp = kp[LANDMARKS.RING_MCP];
        const pinkyMcp = kp[LANDMARKS.PINKY_MCP];

        // Thumb tip should be near the base of pinky (under 3 fingers)
        if (distance(thumbTip, pinkyMcp) < getPalmWidth(hand) * 0.5) {
          return 0.8;
        }
        return 0.65;
      }
      return 0;
    },
  },

  // N: Fist with thumb under two fingers (index, middle)
  {
    name: 'N',
    description: 'ASL letter N - Thumb under two fingers',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // All fingers curled
      if (!ext.index && !ext.middle && !ext.ring && !ext.pinky) {
        // Thumb should be between index and middle
        const thumbTip = kp[LANDMARKS.THUMB_TIP];
        const middleMcp = kp[LANDMARKS.MIDDLE_MCP];
        const ringMcp = kp[LANDMARKS.RING_MCP];

        // Thumb tip near middle finger base (under 2 fingers)
        const nearMiddle = distance(thumbTip, middleMcp) < getPalmWidth(hand) * 0.4;
        const notNearRing = distance(thumbTip, ringMcp) > getPalmWidth(hand) * 0.3;

        if (nearMiddle && notNearRing) {
          return 0.8;
        }
        return 0.6;
      }
      return 0;
    },
  },

  // O: All fingers curved to touch thumb (circle shape)
  {
    name: 'O',
    description: 'ASL letter O - Fingers form circle with thumb',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const kp = hand.keypoints;
      const palmWidth = getPalmWidth(hand);

      // All fingertips should be close to thumb tip
      const thumbTip = kp[LANDMARKS.THUMB_TIP];
      const indexClose = distance(kp[LANDMARKS.INDEX_TIP], thumbTip) < palmWidth * 0.4;
      const middleClose = distance(kp[LANDMARKS.MIDDLE_TIP], thumbTip) < palmWidth * 0.5;
      const ringClose = distance(kp[LANDMARKS.RING_TIP], thumbTip) < palmWidth * 0.5;
      const pinkyClose = distance(kp[LANDMARKS.PINKY_TIP], thumbTip) < palmWidth * 0.6;

      // At least index should be touching, others nearby
      if (indexClose && (middleClose || ringClose)) {
        return 0.8;
      }
      return 0;
    },
  },

  // P: Like K but pointing down
  {
    name: 'P',
    description: 'ASL letter P - Like K but pointing down',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index and middle extended (or just index)
      if (ext.index && !ext.ring && !ext.pinky) {
        // Check if pointing downward
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const wrist = kp[LANDMARKS.WRIST];

        // Index tip below wrist = pointing down
        if (indexTip.y > wrist.y) {
          return 0.8;
        }
      }
      return 0;
    },
  },

  // Q: Like G but pointing down
  {
    name: 'Q',
    description: 'ASL letter Q - Thumb and index pointing down',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Only index somewhat extended, pointing down
      if (!ext.middle && !ext.ring && !ext.pinky) {
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const thumbTip = kp[LANDMARKS.THUMB_TIP];
        const wrist = kp[LANDMARKS.WRIST];

        // Both pointing down
        if (indexTip.y > wrist.y && thumbTip.y > wrist.y) {
          return 0.8;
        }
      }
      return 0;
    },
  },

  // R: Index and middle crossed
  {
    name: 'R',
    description: 'ASL letter R - Index and middle crossed',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index and middle extended, others curled
      if (ext.index && ext.middle && !ext.ring && !ext.pinky) {
        // Check if fingers are crossed (tips very close)
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const middleTip = kp[LANDMARKS.MIDDLE_TIP];
        const tipDistance = distance(indexTip, middleTip);
        const palmWidth = getPalmWidth(hand);

        // For crossed fingers, tips should be very close or overlapping
        if (tipDistance < palmWidth * 0.15) {
          return 0.85;
        }
      }
      return 0;
    },
  },

  // S: Fist with thumb across fingers (in front)
  {
    name: 'S',
    description: 'ASL letter S - Fist with thumb in front',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const curl = getFingerCurl(hand);

      // All fingers curled tightly
      if (!ext.index && !ext.middle && !ext.ring && !ext.pinky) {
        const allTightlyCurled = curl.index > 0.5 && curl.middle > 0.5 &&
                                 curl.ring > 0.5 && curl.pinky > 0.5;

        // Thumb should be across (in front of) fingers
        const thumbPosition = getThumbPosition(hand);

        if (allTightlyCurled && thumbPosition === 'across') {
          return 0.8;
        }
        return 0.65;
      }
      return 0;
    },
  },

  // T: Fist with thumb between index and middle
  {
    name: 'T',
    description: 'ASL letter T - Thumb between index and middle',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // All fingers curled
      if (!ext.index && !ext.middle && !ext.ring && !ext.pinky) {
        // Thumb tip should be between index and middle fingers
        const thumbTip = kp[LANDMARKS.THUMB_TIP];
        const indexPip = kp[LANDMARKS.INDEX_PIP];
        const middlePip = kp[LANDMARKS.MIDDLE_PIP];

        const nearIndex = distance(thumbTip, indexPip) < getPalmWidth(hand) * 0.35;
        const nearMiddle = distance(thumbTip, middlePip) < getPalmWidth(hand) * 0.35;

        if (nearIndex && nearMiddle) {
          return 0.8;
        }
      }
      return 0;
    },
  },

  // U: Index and middle together, pointing up
  {
    name: 'U',
    description: 'ASL letter U - Index and middle together pointing up',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index and middle extended, others curled
      if (ext.index && ext.middle && !ext.ring && !ext.pinky) {
        // Fingers should be together (not spread like V)
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const middleTip = kp[LANDMARKS.MIDDLE_TIP];
        const tipDistance = distance(indexTip, middleTip);
        const palmWidth = getPalmWidth(hand);

        // Together = close tips
        if (tipDistance < palmWidth * 0.25) {
          return 0.85;
        }
      }
      return 0;
    },
  },

  // V: Index and middle spread (peace sign)
  {
    name: 'V',
    description: 'ASL letter V - Index and middle spread (peace sign)',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const kp = hand.keypoints;

      // Index and middle extended, others curled
      if (ext.index && ext.middle && !ext.ring && !ext.pinky) {
        // Fingers should be spread apart
        const indexTip = kp[LANDMARKS.INDEX_TIP];
        const middleTip = kp[LANDMARKS.MIDDLE_TIP];
        const tipDistance = distance(indexTip, middleTip);
        const palmWidth = getPalmWidth(hand);

        // Spread = tips far apart
        if (tipDistance > palmWidth * 0.3) {
          return 0.85;
        }
      }
      return 0;
    },
  },

  // W: Index, middle, and ring extended and spread
  {
    name: 'W',
    description: 'ASL letter W - Three fingers extended',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // Index, middle, ring extended, pinky and thumb curled
      if (ext.index && ext.middle && ext.ring && !ext.pinky && !ext.thumb) {
        return 0.85;
      }
      // Also accept with thumb out
      if (ext.index && ext.middle && ext.ring && !ext.pinky) {
        return 0.75;
      }
      return 0;
    },
  },

  // X: Index finger hooked/bent
  {
    name: 'X',
    description: 'ASL letter X - Index finger hooked',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);
      const curl = getFingerCurl(hand);

      // Only index partially extended/hooked, others curled
      if (!ext.middle && !ext.ring && !ext.pinky) {
        // Index should be partially curled (hooked)
        if (curl.index > 0.3 && curl.index < 0.7) {
          return 0.8;
        }
      }
      return 0;
    },
  },

  // Y: Thumb and pinky extended (hang loose / shaka)
  {
    name: 'Y',
    description: 'ASL letter Y - Thumb and pinky extended',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // Thumb and pinky extended, others curled
      if (ext.thumb && ext.pinky && !ext.index && !ext.middle && !ext.ring) {
        return 0.9;
      }
      return 0;
    },
  },

  // Z: Index traces Z shape - requires motion detection
  {
    name: 'Z',
    description: 'ASL letter Z - Index pointing (motion required)',
    minConfidence: 0.7,
    matcher: (hands: Hand[]): number => {
      // Z requires tracing motion, for now just detect pointing index
      if (hands.length !== 1) return 0;
      const hand = hands[0];
      const ext = getFingerExtension(hand);

      // Only index extended (pointing position for Z)
      if (ext.index && !ext.middle && !ext.ring && !ext.pinky) {
        return 0.65; // Lower confidence since motion not detected
      }
      return 0;
    },
  },
];

// Export function to match ASL letters
export function matchASLLetter(hands: Hand[]): { sign: string; confidence: number } | null {
  if (!hands || hands.length === 0) {
    return null;
  }

  let bestMatch: { sign: string; confidence: number } | null = null;

  for (const pattern of ASL_ALPHABET_PATTERNS) {
    const confidence = pattern.matcher(hands);

    if (confidence >= pattern.minConfidence) {
      if (!bestMatch || confidence > bestMatch.confidence) {
        bestMatch = {
          sign: pattern.name,
          confidence,
        };
      }
    }
  }

  return bestMatch;
}
