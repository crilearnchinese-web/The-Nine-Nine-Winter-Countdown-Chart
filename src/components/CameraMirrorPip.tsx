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
  NONE: 'Show your hand in frame',
  POINT: 'Pointing · Hold on petal',
  PINCH: 'Pinching · Painting petal',
  VICTORY: 'Peace Sign · Bloom flower',
  OPEN_PALM: 'Open Palm · Blow snow / close',
  FIST: 'Fist · Switching color',
};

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
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const frame = frameRef.current;
          if (frame && frame.detected && frame.landmarks) {
            const lm = frame.landmarks;
            const w = canvas.width;
            const h = canvas.height;

            ctx.save();
            ctx.strokeStyle =
              frame.gesture === 'PINCH' ? '#EA7062' : 'rgba(229, 195, 122, 0.85)';
            ctx.lineWidth = 1.6;

            for (const [a, b] of HAND_CONNECTIONS) {
              const pa = lm[a];
              const pb = lm[b];
              ctx.beginPath();
              ctx.moveTo((1 - pa.x) * w, pa.y * h);
              ctx.lineTo((1 - pb.x) * w, pb.y * h);
              ctx.stroke();
            }

            for (let i = 0; i < lm.length; i++) {
              const pt = lm[i];
              const isTip = i === 4 || i === 8;
              ctx.beginPath();
              ctx.arc((1 - pt.x) * w, pt.y * h, isTip ? 3.5 : 2, 0, Math.PI * 2);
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
  }, [frameRef, status]);

  const isVisible = status === 'loading' || status === 'active';

  return (
    <div
      className={`pointer-events-auto transition-opacity duration-200 ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none fixed -left-[9999px]'
      }`}
    >
      <div className="w-[128px] overflow-hidden rounded-lg border border-[#D4B888]/30 bg-[#1B1410]/90 shadow-xl sm:w-[208px]">
        <div className="relative h-[86px] w-full bg-[#120D0A] sm:h-[132px]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full -scale-x-100 object-cover opacity-80"
          />
          <canvas
            ref={overlayCanvasRef}
            width={208}
            height={132}
            className="absolute inset-0 h-full w-full"
          />
          {status === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#120D0A]/80 px-2 text-center text-[10px] text-[#E8DFD1] sm:px-3 sm:text-xs">
              Starting hand tracking…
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
