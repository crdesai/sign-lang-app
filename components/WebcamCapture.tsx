'use client';

import { useRef, useEffect, useState, useMemo } from 'react';
import { useWebcam } from '@/hooks/useWebcam';
import { useHandTracking } from '@/hooks/useHandTracking';
import { useSignDetector } from '@/hooks/useSignDetector';
import { drawHandLandmarks } from '@/lib/drawHandLandmarks';
import { DetectionState } from '@/types/sign-detection';
import type { SignCategory } from '@/types/sign-detection';

export default function WebcamCapture() {
  const {
    videoRef,
    isLoading,
    error,
    startWebcam,
    stopWebcam,
    isActive
  } = useWebcam();

  const {
    isInitialized: isHandTrackingInitialized,
    results: handTrackingResults,
    processFrame,
    cleanup: cleanupHandTracking,
    error: handTrackingError,
  } = useHandTracking();

  const {
    currentSign,
    detectedSigns,
    detectionState,
    detectSign,
    clearHistory,
  } = useSignDetector({
    minConfidence: 0.75,
    debounceMs: 1000,
    confirmationFrames: 3,
    cooldownMs: 1500,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Sync canvas size with video dimensions
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video && canvas && isActive) {
      const updateCanvasSize = () => {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      };

      video.addEventListener('loadedmetadata', updateCanvasSize);
      return () => {
        video.removeEventListener('loadedmetadata', updateCanvasSize);
      };
    }
  }, [isActive, videoRef]);

  // Process video frames for hand tracking
  useEffect(() => {
    if (!isActive || !isHandTrackingInitialized || !videoRef.current) {
      return;
    }

    const processFrameContinuously = async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) {
        animationFrameRef.current = requestAnimationFrame(processFrameContinuously);
        return;
      }

      await processFrame(video);
      animationFrameRef.current = requestAnimationFrame(processFrameContinuously);
    };

    processFrameContinuously();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [isActive, isHandTrackingInitialized, processFrame, videoRef]);

  // Draw hand landmarks on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !handTrackingResults) {
      return;
    }

    drawHandLandmarks(canvas, handTrackingResults);
  }, [handTrackingResults]);

  // Run sign detection when hand tracking results change
  useEffect(() => {
    if (handTrackingResults && handTrackingResults.length > 0) {
      detectSign(handTrackingResults);
    }
  }, [handTrackingResults, detectSign]);

  // Cleanup hand tracking when webcam stops
  useEffect(() => {
    if (!isActive) {
      cleanupHandTracking();
    }
  }, [isActive, cleanupHandTracking]);

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-4xl mx-auto p-4">
      <div className="relative w-full aspect-video bg-gray-900 rounded-lg overflow-hidden shadow-2xl">
        {/* Video element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Canvas overlay for hand landmarks */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Loading state */}
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50">
            <div className="text-white text-lg font-semibold">
              Loading webcam...
            </div>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-red-900 bg-opacity-80">
            <div className="text-white text-center p-4">
              <p className="font-semibold mb-2">Webcam Error</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Inactive state */}
        {!isActive && !isLoading && !error && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-800">
            <p className="text-gray-400 text-lg">Webcam not started</p>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex gap-3">
        {!isActive ? (
          <button
            onClick={startWebcam}
            disabled={isLoading}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white font-semibold rounded-lg transition-colors duration-200 shadow-md"
          >
            {isLoading ? 'Starting...' : 'Start Webcam'}
          </button>
        ) : (
          <button
            onClick={stopWebcam}
            className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors duration-200 shadow-md"
          >
            Stop Webcam
          </button>
        )}
      </div>

      {/* Status indicators */}
      <div className="flex flex-col gap-2 items-center">
        <div className="flex items-center gap-2">
          <div
            className={`w-3 h-3 rounded-full ${
              isActive ? 'bg-green-500' : 'bg-gray-500'
            }`}
          />
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {isActive ? 'Webcam Active' : 'Webcam Inactive'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`w-3 h-3 rounded-full ${
              isHandTrackingInitialized ? 'bg-blue-500' : 'bg-gray-500'
            }`}
          />
          <span className="text-sm text-gray-600 dark:text-gray-400">
            Hand Tracking {isHandTrackingInitialized ? 'Ready' : 'Loading...'}
          </span>
        </div>

        {handTrackingError && (
          <div className="text-sm text-red-500">
            Hand Tracking Error: {handTrackingError}
          </div>
        )}

        {handTrackingResults && handTrackingResults.length > 0 && (
          <div className="text-sm text-green-600 dark:text-green-400 font-semibold">
            Hands Detected: {handTrackingResults.length}
          </div>
        )}
      </div>

      {/* Sign Detection Display */}
      {currentSign && (
        <div className="w-full max-w-md">
          <div
            className={`p-6 rounded-lg shadow-lg border-2 transition-all duration-300 ${
              detectionState === DetectionState.CONFIRMED
                ? currentSign.category === 'asl-letter'
                  ? 'bg-purple-50 border-purple-500 scale-105'
                  : 'bg-green-50 border-green-500 scale-105'
                : detectionState === DetectionState.DETECTING
                ? 'bg-blue-50 border-blue-400 animate-pulse'
                : 'bg-gray-50 border-gray-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold text-gray-800">
                {detectionState === DetectionState.CONFIRMED
                  ? currentSign.category === 'asl-letter'
                    ? '✓ ASL Letter'
                    : '✓ Gesture'
                  : detectionState === DetectionState.DETECTING
                  ? '⋯ Detecting...'
                  : 'Sign Detection'}
              </h3>
              <div className="flex gap-2">
                {currentSign.category && (
                  <span
                    className={`text-xs px-2 py-1 rounded-full font-medium ${
                      currentSign.category === 'asl-letter'
                        ? 'bg-purple-200 text-purple-800'
                        : 'bg-orange-200 text-orange-800'
                    }`}
                  >
                    {currentSign.category === 'asl-letter' ? 'ASL' : 'Gesture'}
                  </span>
                )}
                <span
                  className={`text-xs px-2 py-1 rounded-full font-semibold ${
                    detectionState === DetectionState.CONFIRMED
                      ? 'bg-green-200 text-green-800'
                      : detectionState === DetectionState.DETECTING
                      ? 'bg-blue-200 text-blue-800'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {detectionState}
                </span>
              </div>
            </div>

            <div className="text-center my-4">
              <div
                className={`font-bold mb-2 ${
                  currentSign.category === 'asl-letter'
                    ? 'text-6xl text-purple-700'
                    : 'text-4xl text-gray-900'
                }`}
              >
                {currentSign.category === 'asl-letter'
                  ? currentSign.sign
                  : currentSign.sign.replace(/_/g, ' ')}
              </div>
              <div className="text-sm text-gray-600">
                Confidence: {(currentSign.confidence * 100).toFixed(1)}%
              </div>
            </div>

            {detectionState === DetectionState.CONFIRMED && (
              <div className="text-xs text-gray-500 text-center">
                Duration:{' '}
                {currentSign.endTime && currentSign.startTime
                  ? ((currentSign.endTime - currentSign.startTime) / 1000).toFixed(2)
                  : '0.00'}
                s
              </div>
            )}
          </div>
        </div>
      )}

      {/* Spelled Word Display - shows concatenated ASL letters */}
      {detectedSigns.filter((s) => s.category === 'asl-letter').length > 0 && (
        <div className="w-full max-w-2xl">
          <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-purple-800">
                Spelled Letters
              </h3>
              <button
                onClick={clearHistory}
                className="px-2 py-1 text-xs bg-purple-200 hover:bg-purple-300 text-purple-800 rounded transition-colors"
              >
                Clear
              </button>
            </div>
            <div className="text-3xl font-mono font-bold text-purple-900 tracking-wider">
              {detectedSigns
                .filter((s) => s.category === 'asl-letter')
                .slice(0, 20)
                .reverse()
                .map((s) => s.sign)
                .join('')}
            </div>
          </div>
        </div>
      )}

      {/* Detection History */}
      {detectedSigns.length > 0 && (
        <div className="w-full max-w-4xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold text-gray-800">
              Detection History
            </h3>
            <button
              onClick={clearHistory}
              className="px-3 py-1 text-sm bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-md transition-colors"
            >
              Clear History
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {detectedSigns.slice(0, 12).map((sign, index) => (
              <div
                key={`${sign.timestamp}-${index}`}
                className={`p-4 rounded-lg shadow border ${
                  sign.category === 'asl-letter'
                    ? 'bg-purple-50 border-purple-200'
                    : 'bg-white border-gray-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-bold ${
                        sign.category === 'asl-letter'
                          ? 'text-2xl text-purple-700'
                          : 'text-gray-900'
                      }`}
                    >
                      {sign.category === 'asl-letter'
                        ? sign.sign
                        : sign.sign.replace(/_/g, ' ')}
                    </span>
                    {sign.category && (
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                          sign.category === 'asl-letter'
                            ? 'bg-purple-200 text-purple-700'
                            : 'bg-orange-200 text-orange-700'
                        }`}
                      >
                        {sign.category === 'asl-letter' ? 'ASL' : 'Gesture'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500">
                    {new Date(sign.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-sm text-gray-600">
                  <div>Confidence: {(sign.confidence * 100).toFixed(1)}%</div>
                  {sign.endTime && sign.startTime && (
                    <div className="text-xs text-gray-500 mt-1">
                      Duration: {((sign.endTime - sign.startTime) / 1000).toFixed(2)}s
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
