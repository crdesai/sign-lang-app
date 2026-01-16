export interface UseWebcamReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  isLoading: boolean;
  error: string | null;
  startWebcam: () => Promise<void>;
  stopWebcam: () => void;
  isActive: boolean;
}

export interface WebcamConstraints {
  video?: MediaTrackConstraints | boolean;
  audio?: boolean;
}
