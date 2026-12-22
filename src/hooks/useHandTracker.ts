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

const MODEL_LOAD_TIMEOUT_MS = 22000;

function withTimeout<T>(promise: Promise<T>, ms: number, errorCode: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(errorCode)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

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

async function openPreferredCameraStream(): Promise<MediaStream> {
  const isPortraitViewport =
    typeof window !== 'undefined' && window.innerWidth < window.innerHeight;

  const constraintAttempts: MediaStreamConstraints[] = [
    {
      video: {
        width: { ideal: isPortraitViewport ? 480 : 640 },
        height: { ideal: isPortraitViewport ? 640 : 480 },
        facingMode: { ideal: 'user' },
      },
      audio: false,
    },
    {
      video: { facingMode: { ideal: 'user' } },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastErr: unknown;
  for (const constraints of constraintAttempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      // Do not retry if the user explicitly denied camera permission
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
      ) {
        throw err;
      }
    }
  }
  throw lastErr;
}

export function useHandTracker() {
  const [status, setStatus] = useState<TrackerStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentGesture, setCurrentGesture] = useState<GestureKind>('NONE');
  const [handDetected, setHandDetected] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const visionRef = useRef<Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null>(null);
  const delegateRef = useRef<'GPU' | 'CPU'>('GPU');
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastDetectTsRef = useRef<number>(0);
  const lastFrameRunMsRef = useRef<number>(0);
  const consecutiveErrorsRef = useRef<number>(0);
  const switchingToCpuRef = useRef<boolean>(false);
  const activeRef = useRef<boolean>(false);
  const startingRef = useRef<boolean>(false);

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

  const attachStreamToVideo = useCallback(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', 'true');
    if (video.paused) {
      video.play().catch(() => {});
    }
  }, []);

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    startingRef.current = false;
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
    lastVideoTimeRef.current = -1;
    consecutiveErrorsRef.current = 0;
    setHandDetected(false);
    setCurrentGesture('NONE');
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  const createLandmarkerWithDelegate = useCallback(
    async (delegate: 'GPU' | 'CPU') => {
      if (!visionRef.current) {
        const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
        visionRef.current = await withTimeout(
          FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`),
          MODEL_LOAD_TIMEOUT_MS,
          'MODEL_TIMEOUT'
        );
      }
      const instance = await withTimeout(
        HandLandmarker.createFromOptions(visionRef.current, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate,
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.52,
          minHandPresenceConfidence: 0.52,
          minTrackingConfidence: 0.52,
        }),
        MODEL_LOAD_TIMEOUT_MS,
        'MODEL_TIMEOUT'
      );
      delegateRef.current = delegate;
      return instance;
    },
    []
  );

  const fallbackToCpuAtRuntime = useCallback(async () => {
    if (switchingToCpuRef.current || delegateRef.current === 'CPU') return;
    switchingToCpuRef.current = true;
    try {
      const old = landmarkerRef.current;
      landmarkerRef.current = null;
      if (old) {
        try {
          old.close();
        } catch {
          // Ignore close error on broken WebGL delegate
        }
      }
      landmarkerRef.current = await createLandmarkerWithDelegate('CPU');
      consecutiveErrorsRef.current = 0;
      lastVideoTimeRef.current = -1;
    } catch {
      stopCamera();
      setStatus('error');
      setErrorMessage(
        'Hand tracking stopped on this device. Please continue painting with touch or mouse.'
      );
    } finally {
      switchingToCpuRef.current = false;
    }
  }, [createLandmarkerWithDelegate, stopCamera]);

  const detectLoop = useCallback(() => {
    if (!activeRef.current) return;

    attachStreamToVideo();

    const video = videoRef.current;
    const landmarker = landmarkerRef.current;

    if (
      video &&
      landmarker &&
      !switchingToCpuRef.current &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.videoHeight > 0
    ) {
      const nowMs = performance.now();
      const mobile = isMobileBrowser();
      // Keep mid-range Android phones responsive while canvas stays 60fps
      const minIntervalMs = delegateRef.current === 'CPU' ? 46 : mobile ? 32 : 16;

      if (
        nowMs - lastFrameRunMsRef.current >= minIntervalMs &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        lastFrameRunMsRef.current = nowMs;
        lastVideoTimeRef.current = video.currentTime;
        // Guarantee strictly monotonic timestamp for MediaPipe on Android
        const ts = nowMs <= lastDetectTsRef.current ? lastDetectTsRef.current + 1 : nowMs;
        lastDetectTsRef.current = ts;

        try {
          const result = landmarker.detectForVideo(video, ts);
          consecutiveErrorsRef.current = 0;

          if (result.landmarks && result.landmarks.length > 0) {
            const lm = result.landmarks[0];
            const gesture = classifyGesture(lm, prevGestureRef.current);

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

            const alpha = mobile ? 0.40 : 0.34;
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
          consecutiveErrorsRef.current++;
          if (consecutiveErrorsRef.current >= 3 && delegateRef.current === 'GPU') {
            void fallbackToCpuAtRuntime();
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(detectLoop);
  }, [attachStreamToVideo, fallbackToCpuAtRuntime]);

  // Re-attach stream whenever status updates (handles Title -> Playing mount timing)
  useEffect(() => {
    if (status === 'loading' || status === 'active') {
      attachStreamToVideo();
    }
  }, [attachStreamToVideo, status]);

  // Recover video playback when switching back to tab on Android Chrome
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeRef.current) {
        attachStreamToVideo();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [attachStreamToVideo]);

  const startCamera = useCallback(async (): Promise<boolean> => {
    if (startingRef.current || activeRef.current) return true;
    startingRef.current = true;
    setStatus('loading');
    setErrorMessage(null);
    consecutiveErrorsRef.current = 0;
    lastVideoTimeRef.current = -1;

    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        throw new Error('INSECURE_CONTEXT');
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('NO_MEDIA_DEVICES');
      }

      const stream = await openPreferredCameraStream();
      streamRef.current = stream;

      // Cleanly handle Android revoking the camera track (e.g. another app opens camera)
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener(
          'ended',
          () => {
            if (activeRef.current) {
              stopCamera();
              setStatus('error');
              setErrorMessage(
                'Camera stream ended. Tap Hand Tracking to resume or keep painting with touch.'
              );
            }
          },
          { once: true }
        );
      }

      attachStreamToVideo();

      if (!landmarkerRef.current) {
        try {
          landmarkerRef.current = await createLandmarkerWithDelegate('GPU');
        } catch (gpuErr) {
          if (gpuErr instanceof Error && gpuErr.message === 'MODEL_TIMEOUT') {
            throw gpuErr;
          }
          // Automatic CPU fallback for Android WebGL drivers / iOS Safari
          landmarkerRef.current = await createLandmarkerWithDelegate('CPU');
        }
      }

      startingRef.current = false;
      activeRef.current = true;
      setStatus('active');
      rafRef.current = requestAnimationFrame(detectLoop);
      return true;
    } catch (err) {
      startingRef.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      const msg =
        err instanceof Error && err.message === 'INSECURE_CONTEXT'
          ? 'Camera tracking requires HTTPS. You can paint with touch or mouse.'
          : err instanceof Error && err.message === 'NO_MEDIA_DEVICES'
            ? 'Camera access is not supported in this browser. Please paint using mouse or touch.'
            : err instanceof Error && err.message === 'MODEL_TIMEOUT'
              ? 'Hand-tracking model took too long to load. Check your connection or paint with touch.'
              : err instanceof DOMException &&
                  (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
                ? 'Camera permission denied. Allow camera access in browser settings or use touch.'
                : err instanceof DOMException && err.name === 'NotFoundError'
                  ? 'No camera detected. You can paint the blossoms with mouse or touch.'
                  : err instanceof DOMException && err.name === 'NotReadableError'
                    ? 'Camera is busy in another app. Close it and retry, or paint with touch.'
                    : 'Hand motion tracking could not start. Mouse and touch brush mode is ready.';
      setStatus('error');
      setErrorMessage(msg);
      return false;
    }
  }, [attachStreamToVideo, createLandmarkerWithDelegate, detectLoop, stopCamera]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      startingRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (landmarkerRef.current) {
        try {
          landmarkerRef.current.close();
        } catch {
          // Ignore teardown errors
        }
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
