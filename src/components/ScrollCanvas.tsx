import React, { useEffect, useRef } from 'react';
import {
  BLOSSOM_BLUEPRINTS,
  PIGMENT_MAP,
  PIGMENTS,
  SCROLL_BACKDROP_SRC,
} from '../constants/xiaoHanData';
import { HandTrackingFrame } from '../hooks/useHandTracker';
import {
  GameState,
  GestureKind,
  Particle,
  PetalState,
  PigmentId,
  TrailPoint,
} from '../types/xiaoHan';
import { xiaoHanAudio } from '../utils/audioSynth';
import {
  findPetalAtPoint,
  getBlossomCenter,
  getScrollGeometry,
  renderFinishedArtworkDataUrl,
  renderPlumScrollScene,
} from '../utils/plumRenderer';

interface ScrollCanvasProps {
  gameState: GameState;
  petals: PetalState[];
  activePigment: PigmentId;
  handFrameRef: React.RefObject<HandTrackingFrame>;
  cameraActive: boolean;
  onPaintPetal: (
    petalId: number,
    pigment: PigmentId,
    spreadOrigin: { x: number; y: number }
  ) => void;
  onBloomBlossom: (blossomIndex: number) => void;
  onCyclePigment: () => void;
  onWaveOpenPalm: () => void;
  onHoverChange: (info: { blossomLabel: string; petalNumber: number } | null) => void;
  onBackdropReady?: () => void;
  canvasExportRef: React.MutableRefObject<HTMLCanvasElement | null>;
  finishedArtworkGetterRef: React.MutableRefObject<(() => string) | null>;
}

export const ScrollCanvas: React.FC<ScrollCanvasProps> = ({
  gameState,
  petals,
  activePigment,
  handFrameRef,
  cameraActive,
  onPaintPetal,
  onBloomBlossom,
  onCyclePigment,
  onWaveOpenPalm,
  onHoverChange,
  onBackdropReady,
  canvasExportRef,
  finishedArtworkGetterRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Sync latest React props into refs so the 60fps loop never resets
  const gameStateRef = useRef(gameState);
  const petalsRef = useRef(petals);
  const activePigmentRef = useRef(activePigment);
  const cameraActiveRef = useRef(cameraActive);
  const onPaintPetalRef = useRef(onPaintPetal);
  const onBloomBlossomRef = useRef(onBloomBlossom);
  const onCyclePigmentRef = useRef(onCyclePigment);
  const onWaveOpenPalmRef = useRef(onWaveOpenPalm);
  const onHoverChangeRef = useRef(onHoverChange);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const bloomMapRef = useRef<Float32Array>(new Float32Array(81));
  const lastColorMapRef = useRef<(PigmentId | null)[]>(new Array(81).fill(null));
  const initializedRef = useRef(false);

  useEffect(() => {
    petalsRef.current = petals;
    if (!initializedRef.current) {
      initializedRef.current = true;
      for (let i = 0; i < petals.length; i++) {
        bloomMapRef.current[i] = petals[i].bloomProgress;
        lastColorMapRef.current[i] = petals[i].coloredBy;
      }
      return;
    }

    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      if (p.coloredBy !== lastColorMapRef.current[i]) {
        lastColorMapRef.current[i] = p.coloredBy;
        bloomMapRef.current[i] =
          p.coloredBy === null ? 0 : p.bloomProgress >= 1 ? 1 : 0.08;
      }
      p.bloomProgress = bloomMapRef.current[i];
    }
  }, [petals]);

  useEffect(() => {
    activePigmentRef.current = activePigment;
  }, [activePigment]);

  useEffect(() => {
    cameraActiveRef.current = cameraActive;
  }, [cameraActive]);

  useEffect(() => {
    onPaintPetalRef.current = onPaintPetal;
  }, [onPaintPetal]);

  useEffect(() => {
    onBloomBlossomRef.current = onBloomBlossom;
  }, [onBloomBlossom]);

  useEffect(() => {
    onCyclePigmentRef.current = onCyclePigment;
  }, [onCyclePigment]);

  useEffect(() => {
    onWaveOpenPalmRef.current = onWaveOpenPalm;
  }, [onWaveOpenPalm]);

  useEffect(() => {
    onHoverChangeRef.current = onHoverChange;
  }, [onHoverChange]);

  const pointerRef = useRef<{
    x: number;
    y: number;
    active: boolean;
    down: boolean;
  }>({ x: 0, y: 0, active: false, down: false });

  const particlesRef = useRef<Particle[]>([]);
  const trailRef = useRef<TrailPoint[]>([]);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const windImpulseRef = useRef<number>(0);

  const dwellStateRef = useRef<{
    petalId: number | null;
    elapsed: number;
  }>({ petalId: null, elapsed: 0 });

  const victoryDwellRef = useRef<{
    blossomIndex: number | null;
    elapsed: number;
  }>({ blossomIndex: null, elapsed: 0 });

  const lastFistSwitchRef = useRef<number>(0);
  const lastWindSoundRef = useRef<number>(0);
  const lastPaintedBurstRef = useRef<{ id: number; time: number }>({ id: -1, time: 0 });
  const lastHoverReportedRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const lastBloomTriggerRef = useRef<number>(0);
  const onBackdropReadyRef = useRef(onBackdropReady);

  useEffect(() => {
    onBackdropReadyRef.current = onBackdropReady;
  }, [onBackdropReady]);

  // Register frameless finished artwork generator
  useEffect(() => {
    finishedArtworkGetterRef.current = () =>
      renderFinishedArtworkDataUrl(petalsRef.current, backdropImgRef.current);
    return () => {
      finishedArtworkGetterRef.current = null;
    };
  }, [finishedArtworkGetterRef]);

  // Load generated Xuan scroll backdrop image (notify parent on load or error)
  useEffect(() => {
    let notified = false;
    const notify = () => {
      if (notified) return;
      notified = true;
      onBackdropReadyRef.current?.();
    };
    const img = new Image();
    img.onload = notify;
    img.onerror = notify;
    img.src = SCROLL_BACKDROP_SRC;
    backdropImgRef.current = img;
    if (img.complete) {
      notify();
    }
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    canvasExportRef.current = canvas;

    let width = container.clientWidth;
    let height = container.clientHeight;
    const resize = () => {
      if (!container || !canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = container.clientWidth;
      height = container.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const spawnInkSplash = (x: number, y: number, pigmentId: PigmentId) => {
      const pig = PIGMENT_MAP[pigmentId];
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 28 + Math.random() * 88;
        particlesRef.current.push({
          kind: 'ink',
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 12,
          size: 1.8 + Math.random() * 3.2,
          alpha: 0.85,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          color: i % 3 === 0 ? pig.highlightHex : pig.hex,
          rotation: 0,
          vRot: 0,
        });
      }
    };

    const triggerPaint = (
      petal: PetalState,
      cx: number,
      cy: number,
      localOffset: { x: number; y: number }
    ) => {
      const now = performance.now();
      const pig = activePigmentRef.current;
      // Avoid repeating identical paint burst on same petal within 240ms
      if (
        petal.coloredBy === pig &&
        lastPaintedBurstRef.current.id === petal.id &&
        now - lastPaintedBurstRef.current.time < 400
      ) {
        return;
      }
      if (
        lastPaintedBurstRef.current.id === petal.id &&
        now - lastPaintedBurstRef.current.time < 220
      ) {
        return;
      }

      lastPaintedBurstRef.current = { id: petal.id, time: now };
      spawnInkSplash(cx, cy, pig);

      const blossomStart = petal.blossomIndex * 9;
      const blossomPetals = petalsRef.current.slice(blossomStart, blossomStart + 9);
      const unpaintedInBlossom = blossomPetals.filter(
        (p) => p.coloredBy === null && p.id !== petal.id
      ).length;
      const isCompletingBlossom = petal.coloredBy === null && unpaintedInBlossom === 0;

      xiaoHanAudio.unlock();
      xiaoHanAudio.playPetalPaint(petal.id, isCompletingBlossom);

      onPaintPetalRef.current(petal.id, pig, localOffset);
    };

    let lastTs = performance.now();
    let animId = 0;

    const tick = (ts: number) => {
      const rawDt = (ts - lastTs) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      lastTs = ts;
      const timeSec = ts / 1000;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animId = requestAnimationFrame(tick);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const currentPetals = petalsRef.current;
      let paintedCount = 0;
      let suggestedPetalId: number | null = null;

      // Advance petal ink bloom animations
      for (let i = 0; i < currentPetals.length; i++) {
        const p = currentPetals[i];
        if (p.coloredBy !== null) {
          paintedCount++;
          if (bloomMapRef.current[i] < 1) {
            bloomMapRef.current[i] = Math.min(1, bloomMapRef.current[i] + dt * 2.4);
          }
          p.bloomProgress = bloomMapRef.current[i];
        } else if (suggestedPetalId === null) {
          suggestedPetalId = p.id;
        }
      }

      // Compute active cursor & gesture (Camera takes priority when hand detected)
      const hand = handFrameRef.current;
      const usingHand = cameraActiveRef.current && hand && hand.detected;

      let cursorX = pointerRef.current.x;
      let cursorY = pointerRef.current.y;
      let cursorActive = pointerRef.current.active;
      let activeGesture: GestureKind = pointerRef.current.down ? 'PINCH' : 'POINT';

      if (usingHand) {
        cursorX = hand.nx * width;
        cursorY = hand.ny * height;
        cursorActive = true;
        activeGesture = hand.gesture;

        // Fist switches pigment with 1s cooldown
        if (
          gameStateRef.current === 'PLAYING' &&
          hand.gesture === 'FIST' &&
          ts - lastFistSwitchRef.current > 1050
        ) {
          lastFistSwitchRef.current = ts;
          xiaoHanAudio.unlock();
          xiaoHanAudio.playPigmentSwitch();
          onCyclePigmentRef.current();
        }

        // Open palm wave blows away falling snow, sways branch, and dismisses lore card
        if (hand.gesture === 'OPEN_PALM' && hand.palmVelocity > 0.008) {
          windImpulseRef.current = Math.min(1, windImpulseRef.current + dt * 3.8);
          if (ts - lastWindSoundRef.current > 1100) {
            lastWindSoundRef.current = ts;
            xiaoHanAudio.unlock();
            xiaoHanAudio.playWindSweep();
          }
          if (gameStateRef.current === 'PLAYING' && hand.palmVelocity > 0.012) {
            onWaveOpenPalmRef.current();
          }
          // Push nearby particles away gently
          for (let i = 0; i < particlesRef.current.length; i++) {
            const pt = particlesRef.current[i];
            const dx = pt.x - cursorX;
            const dy = pt.y - cursorY;
            const d = Math.hypot(dx, dy);
            if (d < 220 && d > 1) {
              const push = ((220 - d) / 220) * 260 * dt;
              pt.vx += (dx / d) * push;
              pt.vy += (dy / d) * push - 20 * dt;
            }
          }
        }
      }

      // Decay wind impulse smoothly
      windImpulseRef.current = Math.max(0, windImpulseRef.current - dt * 0.9);

      // Trail points update
      for (let i = trailRef.current.length - 1; i >= 0; i--) {
        trailRef.current[i].age += dt * 3.2;
        if (trailRef.current[i].age >= 1) {
          trailRef.current.splice(i, 1);
        }
      }
      if (cursorActive && gameStateRef.current === 'PLAYING') {
        const lastT = trailRef.current[trailRef.current.length - 1];
        if (!lastT || Math.hypot(cursorX - lastT.x, cursorY - lastT.y) > 4) {
          trailRef.current.push({
            x: cursorX,
            y: cursorY,
            age: 0,
            pinching: activeGesture === 'PINCH',
            color: PIGMENT_MAP[activePigmentRef.current].hex,
          });
        }
      }

      // Ambient snow & spring petal particle spawning
      const springRatio = paintedCount / 81;
      const snowTarget = Math.round((1 - springRatio * 0.88) * 34);
      const springTarget = springRatio > 0.35 ? Math.round((springRatio - 0.35) * 26) : 0;

      const geom = getScrollGeometry(width, height);

      if (particlesRef.current.length < snowTarget + springTarget + 24) {
        if (Math.random() < 0.28 && particlesRef.current.filter((p) => p.kind === 'snow').length < snowTarget) {
          particlesRef.current.push({
            kind: 'snow',
            x: Math.random() * width,
            y: -10,
            vx: -10 + Math.random() * 20,
            vy: 18 + Math.random() * 24,
            size: 1.4 + Math.random() * 2.2,
            alpha: 0.45 + Math.random() * 0.35,
            life: 0,
            maxLife: 14,
            color: 'rgba(244, 248, 250, 0.9)',
            rotation: 0,
            vRot: 0,
          });
        }

        if (
          springTarget > 0 &&
          Math.random() < 0.22 &&
          particlesRef.current.filter((p) => p.kind === 'springPetal' || p.kind === 'goldMote').length < springTarget
        ) {
          const isGold = springRatio > 0.7 && Math.random() < 0.45;
          particlesRef.current.push({
            kind: isGold ? 'goldMote' : 'springPetal',
            x: Math.random() * width,
            y: isGold ? height * (0.2 + Math.random() * 0.6) : -12,
            vx: 14 + Math.random() * 26,
            vy: isGold ? -8 - Math.random() * 14 : 18 + Math.random() * 22,
            size: isGold ? 1.8 + Math.random() * 2 : 3 + Math.random() * 2.5,
            alpha: isGold ? 0.65 : 0.72,
            life: 0,
            maxLife: 9 + Math.random() * 4,
            color: isGold ? '#E5BE67' : PIGMENTS[0].highlightHex,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 2.2,
          });
        }
      }

      // Advance particle physics
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life += dt;
        pt.x += (pt.vx + windImpulseRef.current * 45) * dt;
        pt.y += pt.vy * dt;
        pt.rotation += pt.vRot * dt;

        if (pt.kind === 'ink') {
          pt.vx *= 0.94;
          pt.vy += 40 * dt;
          pt.alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        } else {
          pt.vx += Math.sin(timeSec * 1.5 + i) * 6 * dt;
          if (pt.life > pt.maxLife - 1) {
            pt.alpha *= 0.95;
          }
        }

        if (
          pt.life >= pt.maxLife ||
          pt.y > height + 30 ||
          pt.y < -40 ||
          pt.x < -40 ||
          pt.x > width + 40
        ) {
          particlesRef.current.splice(i, 1);
        }
      }

      // Hit-test hovered petal / blossom during PLAYING
      let hoveredPetalId: number | null = null;
      let pinchHoldProgress = 0;

      const findClosestBlossomAtPoint = (px: number, py: number, tSec: number): number | null => {
        let bestIdx: number | null = null;
        let bestDistSq = Infinity;
        for (let b = 0; b < BLOSSOM_BLUEPRINTS.length; b++) {
          const c = getBlossomCenter(b, geom.paperRect, tSec, windImpulseRef.current);
          const dx = px - c.x;
          const dy = py - c.y;
          const r = c.radius * 1.15;
          const dSq = dx * dx + dy * dy;
          if (dSq <= r * r && dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = b;
          }
        }
        return bestIdx;
      };

      if (gameStateRef.current === 'PLAYING' && cursorActive) {
        const hit = findPetalAtPoint(
          cursorX,
          cursorY,
          geom.paperRect,
          currentPetals,
          timeSec,
          windImpulseRef.current
        );

        if (hit) {
          hoveredPetalId = hit.petal.id;
        }

        // Peace sign (VICTORY) blooms the entire hovered blossom after brief hold
        if (usingHand && activeGesture === 'VICTORY') {
          dwellStateRef.current = { petalId: null, elapsed: 0 };
          const bIdx = hit
            ? hit.petal.blossomIndex
            : findClosestBlossomAtPoint(cursorX, cursorY, timeSec);
          if (bIdx !== null) {
            const blossomPetals = currentPetals.slice(bIdx * 9, bIdx * 9 + 9);
            const hasUnpainted = blossomPetals.some((p) => p.coloredBy === null);
            if (hasUnpainted) {
              if (victoryDwellRef.current.blossomIndex === bIdx) {
                victoryDwellRef.current.elapsed += dt;
              } else {
                victoryDwellRef.current = { blossomIndex: bIdx, elapsed: 0 };
              }
              pinchHoldProgress = Math.min(1, victoryDwellRef.current.elapsed / 0.36);
              if (victoryDwellRef.current.elapsed >= 0.36) {
                victoryDwellRef.current = { blossomIndex: null, elapsed: 0 };
                const c = getBlossomCenter(bIdx, geom.paperRect, timeSec, windImpulseRef.current);
                spawnInkSplash(c.x, c.y, activePigmentRef.current);
                xiaoHanAudio.unlock();
                xiaoHanAudio.playBlossomCompleteChord();
                onBloomBlossomRef.current(bIdx);
              }
            } else {
              victoryDwellRef.current = { blossomIndex: null, elapsed: 0 };
            }
          } else {
            victoryDwellRef.current = { blossomIndex: null, elapsed: 0 };
          }
        } else {
          victoryDwellRef.current = { blossomIndex: null, elapsed: 0 };

          if (hit) {
            if (activeGesture === 'PINCH') {
              dwellStateRef.current = { petalId: null, elapsed: 0 };
              triggerPaint(hit.petal, hit.cx, hit.cy, hit.localOffset);
            } else if (usingHand && activeGesture === 'POINT' && hit.petal.coloredBy === null) {
              // Effortless hand-pointing dwell-to-paint (0.52s)
              if (dwellStateRef.current.petalId === hit.petal.id) {
                dwellStateRef.current.elapsed += dt;
              } else {
                dwellStateRef.current = { petalId: hit.petal.id, elapsed: 0 };
              }
              pinchHoldProgress = Math.min(1, dwellStateRef.current.elapsed / 0.52);
              if (dwellStateRef.current.elapsed >= 0.52) {
                dwellStateRef.current = { petalId: null, elapsed: 0 };
                triggerPaint(hit.petal, hit.cx, hit.cy, hit.localOffset);
              }
            } else {
              dwellStateRef.current = { petalId: null, elapsed: 0 };
            }
          } else {
            dwellStateRef.current = { petalId: null, elapsed: 0 };
          }
        }
      }

      // Notify parent only when hovered petal changes
      if (hoveredPetalId !== lastHoverReportedRef.current) {
        lastHoverReportedRef.current = hoveredPetalId;
        if (hoveredPetalId !== null) {
          const p = currentPetals[hoveredPetalId];
          onHoverChangeRef.current({
            blossomLabel: BLOSSOM_BLUEPRINTS[p.blossomIndex].nineLabel,
            petalNumber: p.petalIndex + 1,
          });
        } else {
          onHoverChangeRef.current(null);
        }
      }

      renderPlumScrollScene({
        ctx,
        width,
        height,
        time: timeSec,
        petals: currentPetals,
        paintedCount,
        hoveredPetalId,
        suggestedPetalId: gameStateRef.current === 'PLAYING' ? suggestedPetalId : null,
        cursor: {
          x: cursorX,
          y: cursorY,
          active: cursorActive && gameStateRef.current === 'PLAYING',
        },
        gesture: activeGesture,
        pinchHoldProgress,
        activePigment: activePigmentRef.current,
        particles: particlesRef.current,
        trail: trailRef.current,
        backdropImg: backdropImgRef.current,
        windImpulse: windImpulseRef.current,
      });

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [canvasExportRef, handFrameRef]);

  const updatePointerCoords = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerRef.current.x = clientX - rect.left;
    pointerRef.current.y = clientY - rect.top;
    pointerRef.current.active = true;
  };

  const bloomBlossomAtPoint = (px: number, py: number) => {
    if (gameStateRef.current !== 'PLAYING' || !containerRef.current) return;
    const now = performance.now();
    if (now - lastBloomTriggerRef.current < 450) return;

    const geom = getScrollGeometry(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );

    let bestIdx: number | null = null;
    let bestDistSq = Infinity;
    for (let b = 0; b < BLOSSOM_BLUEPRINTS.length; b++) {
      const c = getBlossomCenter(b, geom.paperRect, now / 1000, windImpulseRef.current);
      const dx = px - c.x;
      const dy = py - c.y;
      const r = c.radius * 1.18;
      const dSq = dx * dx + dy * dy;
      if (dSq <= r * r && dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = b;
      }
    }

    if (bestIdx !== null) {
      lastBloomTriggerRef.current = now;
      xiaoHanAudio.unlock();
      xiaoHanAudio.playBlossomCompleteChord();
      const c = getBlossomCenter(bestIdx, geom.paperRect, now / 1000, windImpulseRef.current);
      const pig = PIGMENT_MAP[activePigmentRef.current] || PIGMENTS[0];
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 38 + Math.random() * 105;
        particlesRef.current.push({
          kind: 'ink',
          x: c.x,
          y: c.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 15,
          size: 2 + Math.random() * 3.2,
          alpha: 0.9,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.35,
          color: i % 2 === 0 ? pig.highlightHex : pig.hex,
          rotation: 0,
          vRot: 0,
        });
      }
      onBloomBlossomRef.current(bestIdx);
    }
  };

  useEffect(() => {
    const handleWindowBlur = () => {
      pointerRef.current.down = false;
      pointerRef.current.active = false;
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, []);

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    bloomBlossomAtPoint(e.clientX - rect.left, e.clientY - rect.top);
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerMove={(e) => {
          updatePointerCoords(e.clientX, e.clientY);
        }}
        onPointerDown={(e) => {
          xiaoHanAudio.unlock();
          updatePointerCoords(e.clientX, e.clientY);
          pointerRef.current.down = true;

          // Manual double-tap support for touch screens where dblclick may not fire
          if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            const now = performance.now();
            const dt = now - lastTapRef.current.time;
            const dist = Math.hypot(
              pointerRef.current.x - lastTapRef.current.x,
              pointerRef.current.y - lastTapRef.current.y
            );
            if (dt > 40 && dt <= 320 && dist <= 40) {
              lastTapRef.current = { time: 0, x: 0, y: 0 };
              bloomBlossomAtPoint(pointerRef.current.x, pointerRef.current.y);
            } else {
              lastTapRef.current = {
                time: now,
                x: pointerRef.current.x,
                y: pointerRef.current.y,
              };
            }
          }
        }}
        onPointerUp={() => {
          pointerRef.current.down = false;
        }}
        onPointerCancel={() => {
          pointerRef.current.down = false;
          pointerRef.current.active = false;
        }}
        onPointerLeave={() => {
          pointerRef.current.active = false;
          pointerRef.current.down = false;
        }}
        onDoubleClick={handleDoubleClick}
        className="block h-full w-full touch-none cursor-crosshair"
      />
    </div>
  );
};
