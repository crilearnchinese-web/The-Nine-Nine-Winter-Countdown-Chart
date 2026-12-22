import React, { useEffect, useRef } from 'react';
import { HandTrackingFrame, TrackerStatus } from '../hooks/useHandTracker';
import { GestureKind } from '../types/xiaoHan';

interface CameraMirrorPipProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  frameRef: React.RefObject<HandTrackingFrame>;
  status: TrackerStatus;
  currentGesture: GestureKind;
  handDetected: boolean;
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const GESTURE_LABELS: Record<GestureKind, string> = {
  NONE: 'Show your hand',
  POINT: 'Pointing · Hold on petal',
  PINCH: 'Pinching · Painting',
  VICTORY: 'Peace · Bloom flower',
  OPEN_PALM: 'Wave · Blow / close',
  FIST: 'Fist · Switch color',
};

/**
 * Maps normalized 0..1 MediaPipe landmarks to canvas coordinates matching CSS object-cover
 * so the skeleton aligns accurately on both portrait (3:4 / 9:16) and landscape cameras.
 */
function mapLandmarkToCoverCanvas(
  lmX: number,
  lmY: number,
  videoW: number,
  videoH: number,
  boxW: number,
  boxH: number
): { x: number; y: number } {
  const mirroredX = 1 - lmX;
  if (videoW <= 0 || videoH <= 0) {
    return { x: mirroredX * boxW, y: lmY * boxH };
  }

  const videoAspect = videoW / videoH;
  const boxAspect = boxW / boxH;

  let drawW = boxW;
  let drawH = boxH;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > boxAspect) {
    // Video is wider than container: cropped left & right
    drawH = boxH;
    drawW = boxH * videoAspect;
    offsetX = (boxW - drawW) * 0.5;
  } else {
    // Video is taller than container: cropped top & bottom
    drawW = boxW;
    drawH = boxW / videoAspect;
    offsetY = (boxH - drawH) * 0.5;
  }

  return {
    x: offsetX + mirroredX * drawW,
    y: offsetY + lmY * drawH,
  };
}

export const CameraMirrorPip: React.FC<CameraMirrorPipProps> = ({
  videoRef,
  frameRef,
  status,
  currentGesture,
  handDetected,
}) => {
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const drawSkeleton = () => {
      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const boxW = rect.width;
          const boxH = rect.height;
          ctx.clearRect(0, 0, boxW, boxH);

          const frame = frameRef.current;
          if (frame && frame.detected && frame.landmarks) {
            const lm = frame.landmarks;
            const video = videoRef.current;
            const vw = video?.videoWidth || 0;
            const vh = video?.videoHeight || 0;

            ctx.save();
            ctx.strokeStyle =
              frame.gesture === 'PINCH' ? '#EA7062' : 'rgba(229, 195, 122, 0.85)';
            ctx.lineWidth = 1.6;

            for (const [a, b] of HAND_CONNECTIONS) {
              const pa = mapLandmarkToCoverCanvas(lm[a].x, lm[a].y, vw, vh, boxW, boxH);
              const pb = mapLandmarkToCoverCanvas(lm[b].x, lm[b].y, vw, vh, boxW, boxH);
              ctx.beginPath();
              ctx.moveTo(pa.x, pa.y);
              ctx.lineTo(pb.x, pb.y);
              ctx.stroke();
            }

            for (let i = 0; i < lm.length; i++) {
              const pt = mapLandmarkToCoverCanvas(lm[i].x, lm[i].y, vw, vh, boxW, boxH);
              const isTip = i === 4 || i === 8;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, isTip ? 3.5 : 2, 0, Math.PI * 2);
              ctx.fillStyle =
                i === 8
                  ? '#C83228'
                  : i === 4
                    ? '#E5C37A'
                    : 'rgba(244, 239, 230, 0.9)';
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }
      raf = requestAnimationFrame(drawSkeleton);
    };

    if (status === 'active' || status === 'loading') {
      raf = requestAnimationFrame(drawSkeleton);
    }
    return () => cancelAnimationFrame(raf);
  }, [frameRef, status, videoRef]);

  const isVisible = status === 'loading' || status === 'active';

  return (
    <div
      className={`pointer-events-auto transition-opacity duration-200 ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none fixed -left-[9999px]'
      }`}
    >
      <div className="w-[96px] overflow-hidden rounded-lg border border-[#D4B888]/30 bg-[#1B1410]/90 shadow-xl sm:w-[208px]">
        <div className="relative h-[116px] w-full bg-[#120D0A] sm:h-[132px]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full -scale-x-100 object-cover opacity-80"
          />
          <canvas
            ref={overlayCanvasRef}
            className="absolute inset-0 h-full w-full"
          />
          {status === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#120D0A]/80 px-2 text-center text-[10px] text-[#E8DFD1] sm:px-3 sm:text-xs">
              Starting camera…
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-[#D4B888]/15 px-2 py-1 text-[10px] text-[#E8DFD1]/90 sm:px-2.5 sm:py-1.5 sm:text-[11px]">
          <span className="truncate font-sans">
            {handDetected ? GESTURE_LABELS[currentGesture] : GESTURE_LABELS.NONE}
          </span>
        </div>
      </div>
    </div>
  );
};
