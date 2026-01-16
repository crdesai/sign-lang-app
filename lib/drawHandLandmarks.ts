import type { HandTrackingResults } from '@/types/hand-tracking';

export interface DrawConfig {
  landmarkColor?: string;
  connectionColor?: string;
  landmarkRadius?: number;
  lineWidth?: number;
}

const DEFAULT_DRAW_CONFIG: DrawConfig = {
  landmarkColor: '#00FF00',
  connectionColor: '#00CC00',
  landmarkRadius: 5,
  lineWidth: 2,
};

// Hand landmark connections (defines the hand skeleton)
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],           // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],           // Index finger
  [0, 9], [9, 10], [10, 11], [11, 12],      // Middle finger
  [0, 13], [13, 14], [14, 15], [15, 16],    // Ring finger
  [0, 17], [17, 18], [18, 19], [19, 20],    // Pinky
  [5, 9], [9, 13], [13, 17]                 // Palm
];

export function drawHandLandmarks(
  canvas: HTMLCanvasElement,
  results: HandTrackingResults,
  config: DrawConfig = DEFAULT_DRAW_CONFIG
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Clear the canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw hand landmarks if detected
  if (!results || results.length === 0) return;

  for (const hand of results) {
    const { keypoints, handedness, score } = hand;

    // Determine color based on left/right hand
    const isRightHand = handedness === 'Right';
    const landmarkColor = isRightHand
      ? (config.landmarkColor ?? DEFAULT_DRAW_CONFIG.landmarkColor)
      : '#FF00FF'; // Purple for left hand
    const connectionColor = isRightHand
      ? (config.connectionColor ?? DEFAULT_DRAW_CONFIG.connectionColor)
      : '#CC00CC';

    // Draw connections between landmarks
    ctx.strokeStyle = connectionColor!;
    ctx.lineWidth = config.lineWidth ?? DEFAULT_DRAW_CONFIG.lineWidth!;

    for (const [start, end] of HAND_CONNECTIONS) {
      const startPoint = keypoints[start];
      const endPoint = keypoints[end];

      if (startPoint && endPoint) {
        ctx.beginPath();
        ctx.moveTo(startPoint.x, startPoint.y);
        ctx.lineTo(endPoint.x, endPoint.y);
        ctx.stroke();
      }
    }

    // Draw individual landmarks
    ctx.fillStyle = landmarkColor!;
    for (const keypoint of keypoints) {
      ctx.beginPath();
      ctx.arc(
        keypoint.x,
        keypoint.y,
        config.landmarkRadius ?? DEFAULT_DRAW_CONFIG.landmarkRadius!,
        0,
        2 * Math.PI
      );
      ctx.fill();
    }

    // Draw hand label
    if (keypoints.length > 0) {
      const wrist = keypoints[0];
      ctx.font = 'bold 16px Arial';
      ctx.fillStyle = landmarkColor!;
      ctx.fillText(
        `${handedness} (${((score ?? 0) * 100).toFixed(0)}%)`,
        wrist.x + 10,
        wrist.y - 10
      );
    }
  }
}
