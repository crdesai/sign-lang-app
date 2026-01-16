export interface Keypoint {
  x: number;
  y: number;
  z?: number;
  score?: number;
  name?: string;
}

export interface Hand {
  score?: number;
  handedness: string;
  keypoints: Keypoint[];
  keypoints3D?: Keypoint[];
}

export type HandTrackingResults = Hand[];

export interface UseHandTrackingReturn {
  isInitialized: boolean;
  isProcessing: boolean;
  error: string | null;
  results: HandTrackingResults | null;
  processFrame: (video: HTMLVideoElement) => Promise<void>;
  cleanup: () => void;
}

export interface HandTrackingConfig {
  maxNumHands?: number;
  minDetectionConfidence?: number;
}
