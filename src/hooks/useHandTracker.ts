import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FilesetResolver,
  HandLandmarker,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { GestureKind } from '../types/xiaoHan';

export type TrackerStatus = 'idle' | 'loading' | 'active' | 'error';

export interface HandTrackingFrame {
  detected: boolean;
  nx: number; // 0..1 normalized screen X (mirrored)
  ny: number; // 0..1 normalized screen Y
  gesture: GestureKind;
  palmVelocity: number;
  landmarks: NormalizedLandmark[] | null;
}

const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function mapActiveRange(v: number, pad = 0.12): number {
  return Math.max(0, Math.min(1, (v - pad) / (1 - pad * 2)));
}

function classifyGesture(
  lm: NormalizedLandmark[],
  prevGesture: GestureKind
): GestureKind {
  const wrist = lm[0];
  const middleMcp = lm[9];
  const palmScale = Math.max(0.04, dist2D(wrist, middleMcp));

  const thumbTip = lm[4];
  const indexTip = lm[8];
  const middleTip = lm[12];
  const ringTip = lm[16];
  const pinkyTip = lm[20];

  const indexPip = lm[6];
  const middlePip = lm[10];
  const ringPip = lm[14];
  const pinkyPip = lm[18];

  const pinchDist = dist2D(thumbTip, indexTip) / palmScale;
  const pinchThreshold = prevGesture === 'PINCH' ? 0.56 : 0.43;

  const indexExtended = dist2D(wrist, indexTip) > dist2D(wrist, indexPip) * 1.12;
  const middleExtended = dist2D(wrist, middleTip) > dist2D(wrist, middlePip) * 1.12;
  const ringExtended = dist2D(wrist, ringTip) > dist2D(wrist, ringPip) * 1.12;
  const pinkyExtended = dist2D(wrist, pinkyTip) > dist2D(wrist, pinkyPip) * 1.12;

  const indexCurled = dist2D(wrist, indexTip) < dist2D(wrist, indexPip) * 1.04;
  const middleCurled = dist2D(wrist, middleTip) < dist2D(wrist, middlePip) * 1.04;
  const ringCurled = dist2D(wrist, ringTip) < dist2D(wrist, ringPip) * 1.04;
  const pinkyCurled = dist2D(wrist, pinkyTip) < dist2D(wrist, pinkyPip) * 1.04;

  // Fist: all four fingers curled
  if (indexCurled && middleCurled && ringCurled && pinkyCurled) {
    return 'FIST';
  }

  // Victory / Peace sign: index and middle extended, ring and pinky curled
  if (indexExtended && middleExtended && ringCurled && pinkyCurled) {
    return 'VICTORY';
  }

  // Pinch: thumb tip and index tip close together
  if (pinchDist < pinchThreshold) {
    return 'PINCH';
  }

  // Open palm: all four fingers clearly extended
  if (indexExtended && middleExtended && ringExtended && pinkyExtended) {
    return 'OPEN_PALM';
  }

  return 'POINT';
}

export function useHandTracker() {
  const [status, setStatus] = useState<TrackerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentGesture, setCurrentGesture] = useState<GestureKind>('NONE');
  const [handDetected, setHandDetected] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const activeRef = useRef<boolean>(false);

  const frameRef = useRef<HandTrackingFrame>({
    detected: false,
    nx: 0.5,
    ny: 0.5,
    gesture: 'NONE',
    palmVelocity: 0,
    landmarks: null,
  });

  const smoothPosRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const prevPalmRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const prevGestureRef = useRef<GestureKind>('NONE');
  const uiSyncTimerRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    frameRef.current = {
      detected: false,
      nx: 0.5,
      ny: 0.5,
      gesture: 'NONE',
      palmVelocity: 0,
      landmarks: null,
    };
    prevGestureRef.current = 'NONE';
    setHandDetected(false);
    setCurrentGesture('NONE');
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  const detectLoop = useCallback(() => {
    if (!activeRef.current) return;

    const video = videoRef.current;
    const landmarker = landmarkerRef.current;

    if (video && landmarker && video.readyState >= 2) {
      const nowMs = performance.now();
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        try {
          const result = landmarker.detectForVideo(video, nowMs);
          if (result.landmarks && result.landmarks.length > 0) {
            const lm = result.landmarks[0];
            const gesture = classifyGesture(lm, prevGestureRef.current);

            // Use midpoint of thumb & index during PINCH, otherwise index fingertip
            const targetLm =
              gesture === 'PINCH'
                ? {
                    x: (lm[4].x + lm[8].x) * 0.5,
                    y: (lm[4].y + lm[8].y) * 0.5,
                  }
                : gesture === 'OPEN_PALM'
                  ? { x: lm[9].x, y: lm[9].y }
                  : { x: lm[8].x, y: lm[8].y };

            const rawNx = mapActiveRange(1 - targetLm.x);
            const rawNy = mapActiveRange(targetLm.y);

            const alpha = 0.34;
            const sx = smoothPosRef.current.x + (rawNx - smoothPosRef.current.x) * alpha;
            const sy = smoothPosRef.current.y + (rawNy - smoothPosRef.current.y) * alpha;
            smoothPosRef.current = { x: sx, y: sy };

            const palmX = 1 - lm[9].x;
            const palmY = lm[9].y;
            const palmVel = Math.hypot(
              palmX - prevPalmRef.current.x,
              palmY - prevPalmRef.current.y
            );
            prevPalmRef.current = { x: palmX, y: palmY };
            prevGestureRef.current = gesture;

            frameRef.current = {
              detected: true,
              nx: sx,
              ny: sy,
              gesture,
              palmVelocity: palmVel,
              landmarks: lm,
            };

            if (nowMs - uiSyncTimerRef.current > 110) {
              uiSyncTimerRef.current = nowMs;
              setHandDetected(true);
              setCurrentGesture(gesture);
            }
          } else {
            prevGestureRef.current = 'NONE';
            frameRef.current = {
              ...frameRef.current,
              detected: false,
              gesture: 'NONE',
              palmVelocity: 0,
              landmarks: null,
            };
            if (nowMs - uiSyncTimerRef.current > 160) {
              uiSyncTimerRef.current = nowMs;
              setHandDetected(false);
              setCurrentGesture('NONE');
            }
          }
        } catch {
          // Ignore single-frame detection hiccups
        }
      }
    }

    rafRef.current = requestAnimationFrame(detectLoop);
  }, []);

  const startCamera = useCallback(async (): Promise<boolean> => {
    if (status === 'loading' || status === 'active') return true;
    setStatus('loading');
    setErrorMessage(null);

    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        throw new Error('INSECURE_CONTEXT');
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('NO_MEDIA_DEVICES');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (!landmarkerRef.current) {
        const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
        const vision = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
        try {
          landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        } catch {
          // Automatic CPU fallback for iOS Safari / mobile browsers without compatible WebGL delegate
          landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        }
      }

      activeRef.current = true;
      setStatus('active');
      rafRef.current = requestAnimationFrame(detectLoop);
      return true;
    } catch (err) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      const msg =
        err instanceof Error && err.message === 'INSECURE_CONTEXT'
          ? 'Camera tracking requires HTTPS. You can paint with touch or mouse.'
          : err instanceof Error && err.message === 'NO_MEDIA_DEVICES'
            ? 'Camera access is not supported in this browser. Please paint using mouse or touch.'
            : err instanceof DOMException &&
                (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
              ? 'Camera permission denied. Mouse and touch brush mode remains active.'
              : err instanceof DOMException && err.name === 'NotFoundError'
                ? 'No camera detected. You can paint the blossoms with mouse or touch.'
                : 'Hand motion tracking could not start. Mouse and touch brush mode is ready.';
      setStatus('error');
      setErrorMessage(msg);
      return false;
    }
  }, [detectLoop, status]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, []);

  return {
    videoRef,
    frameRef,
    status,
    errorMessage,
    currentGesture,
    handDetected,
    startCamera,
    stopCamera,
  };
}
