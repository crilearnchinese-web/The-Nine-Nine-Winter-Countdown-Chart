import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  CameraOff,
  Download,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CameraMirrorPip } from './components/CameraMirrorPip';
import { ScrollCanvas } from './components/ScrollCanvas';
import {
  createInitialPetals,
  getSolarPhaseInfo,
  LEGACY_PIGMENT_MAP,
  PIGMENTS,
  WINTER_SOLSTICE_TRIVIA,
} from './constants/xiaoHanData';
import { useHandTracker } from './hooks/useHandTracker';
import { GameState, PetalState, PigmentId, SolsticeTrivia } from './types/xiaoHan';
import { xiaoHanAudio } from './utils/audioSynth';

const STORAGE_KEY = 'xiaohan_plum_scroll_v1';

interface SavedScrollState {
  coloredByList: (string | null)[];
  activePigment: string;
}

function loadSavedScroll(): { petals: PetalState[]; activePigment: PigmentId } {
  const fresh = createInitialPetals();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { petals: fresh, activePigment: 'red' };
    const parsed = JSON.parse(raw) as SavedScrollState;
    if (Array.isArray(parsed.coloredByList) && parsed.coloredByList.length === 81) {
      parsed.coloredByList.forEach((pig, idx) => {
        if (pig) {
          fresh[idx].coloredBy = LEGACY_PIGMENT_MAP[pig] || 'red';
          fresh[idx].bloomProgress = 1;
        }
      });
    }
    return {
      petals: fresh,
      activePigment: LEGACY_PIGMENT_MAP[parsed.activePigment] || 'red',
    };
  } catch {
    return { petals: fresh, activePigment: 'red' };
  }
}

export default function App() {
  const initialData = useMemo(() => loadSavedScroll(), []);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [petals, setPetals] = useState<PetalState[]>(initialData.petals);
  const [activePigment, setActivePigment] = useState<PigmentId>(
    initialData.activePigment
  );
  const [muted, setMuted] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<{
    blossomLabel: string;
    petalNumber: number;
  } | null>(null);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [activeTrivia, setActiveTrivia] = useState<SolsticeTrivia | null>(null);
  const [finishedArtworkUrl, setFinishedArtworkUrl] = useState<string>('');
  const [backdropReady, setBackdropReady] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [bootDismissed, setBootDismissed] = useState(false);
  const [hideLoaderNode, setHideLoaderNode] = useState(false);

  const canvasExportRef = useRef<HTMLCanvasElement | null>(null);
  const finishedArtworkGetterRef = useRef<(() => string) | null>(null);
  const completionTimeoutRef = useRef<number | null>(null);
  const triviaTimerRef = useRef<number | null>(null);
  const triviaOpenedAtRef = useRef<number>(0);

  const {
    videoRef,
    frameRef,
    status: trackerStatus,
    errorMessage: trackerError,
    currentGesture,
    handDetected,
    startCamera,
    stopCamera,
  } = useHandTracker();

  const paintedCount = useMemo(
    () => petals.filter((p) => p.coloredBy !== null).length,
    [petals]
  );

  const completedBlossomCount = useMemo(() => {
    let count = 0;
    for (let b = 0; b < 9; b++) {
      const slice = petals.slice(b * 9, b * 9 + 9);
      if (slice.every((p) => p.coloredBy !== null)) count++;
    }
    return count;
  }, [petals]);

  const solarPhase = useMemo(() => getSolarPhaseInfo(paintedCount), [paintedCount]);

  // Persist scroll progress in localStorage
  useEffect(() => {
    try {
      const payload: SavedScrollState = {
        coloredByList: petals.map((p) => p.coloredBy),
        activePigment,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [petals, activePigment]);

  useEffect(() => {
    if (trackerError) {
      setCameraNotice(trackerError);
    }
  }, [trackerError]);

  // Wait for fonts & backdrop image (max 2.6s fallback so users are never stuck)
  useEffect(() => {
    let active = true;
    const finishFonts = () => {
      if (active) setFontsReady(true);
    };
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(finishFonts).catch(finishFonts);
    } else {
      finishFonts();
    }
    const maxTimer = window.setTimeout(() => {
      if (active) setBootDismissed(true);
    }, 2600);
    return () => {
      active = false;
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if (backdropReady && fontsReady) {
      const t = window.setTimeout(() => setBootDismissed(true), 220);
      return () => window.clearTimeout(t);
    }
  }, [backdropReady, fontsReady]);

  useEffect(() => {
    if (bootDismissed) {
      const t = window.setTimeout(() => setHideLoaderNode(true), 480);
      return () => window.clearTimeout(t);
    }
  }, [bootDismissed]);

  const handleBackdropReady = useCallback(() => {
    setBackdropReady(true);
  }, []);

  useEffect(() => {
    return () => {
      if (completionTimeoutRef.current !== null) {
        window.clearTimeout(completionTimeoutRef.current);
      }
      if (triviaTimerRef.current !== null) {
        window.clearTimeout(triviaTimerRef.current);
      }
    };
  }, []);

  const showBlossomTrivia = useCallback((blossomIndex: number) => {
    const trivia = WINTER_SOLSTICE_TRIVIA[blossomIndex];
    if (!trivia) return;
    triviaOpenedAtRef.current = performance.now();
    setActiveTrivia(trivia);
    if (triviaTimerRef.current !== null) {
      window.clearTimeout(triviaTimerRef.current);
    }
    triviaTimerRef.current = window.setTimeout(() => {
      setActiveTrivia(null);
    }, 11000);
  }, []);

  const dismissTrivia = useCallback(() => {
    if (triviaTimerRef.current !== null) {
      window.clearTimeout(triviaTimerRef.current);
      triviaTimerRef.current = null;
    }
    setActiveTrivia(null);
  }, []);

  const handleWaveOpenPalm = useCallback(() => {
    if (performance.now() - triviaOpenedAtRef.current < 650) return;
    setActiveTrivia((prev) => (prev ? null : prev));
  }, []);

  // Generate clean frameless finished artwork whenever entering SPRING_ARRIVED
  useEffect(() => {
    if (gameState === 'SPRING_ARRIVED' && finishedArtworkGetterRef.current) {
      setFinishedArtworkUrl(finishedArtworkGetterRef.current());
    }
  }, [gameState, petals]);

  const prevCompletedBlossomsRef = useRef<boolean[]>(
    Array.from({ length: 9 }, (_, b) =>
      initialData.petals.slice(b * 9, b * 9 + 9).every((p) => p.coloredBy !== null)
    )
  );

  useEffect(() => {
    for (let b = 0; b < 9; b++) {
      const isNowComplete = petals
        .slice(b * 9, b * 9 + 9)
        .every((p) => p.coloredBy !== null);
      if (isNowComplete && !prevCompletedBlossomsRef.current[b]) {
        showBlossomTrivia(b);
      }
      prevCompletedBlossomsRef.current[b] = isNowComplete;
    }
  }, [petals, showBlossomTrivia]);

  const handlePaintPetal = useCallback(
    (
      petalId: number,
      pigment: PigmentId,
      spreadOrigin: { x: number; y: number }
    ) => {
      setPetals((prev) => {
        const target = prev[petalId];
        if (!target) return prev;
        if (target.coloredBy === pigment && target.bloomProgress >= 0.95) {
          return prev;
        }

        const next = [...prev];
        const wasUnpainted = target.coloredBy === null;
        next[petalId] = {
          ...target,
          coloredBy: pigment,
          paintedAt: Date.now(),
          bloomProgress: wasUnpainted ? 0.08 : 0.18,
          spreadOrigin,
        };

        const nextPaintedCount = next.filter((p) => p.coloredBy !== null).length;
        if (wasUnpainted && nextPaintedCount === 81) {
          if (completionTimeoutRef.current !== null) {
            window.clearTimeout(completionTimeoutRef.current);
          }
          completionTimeoutRef.current = window.setTimeout(() => {
            xiaoHanAudio.playSpringArrived();
            setActiveTrivia(null);
            setGameState('SPRING_ARRIVED');
          }, 1400);
        }

        return next;
      });
    },
    []
  );

  const handleCyclePigment = useCallback(() => {
    setActivePigment((prev) => {
      const idx = PIGMENTS.findIndex((p) => p.id === prev);
      return PIGMENTS[(idx + 1) % PIGMENTS.length].id;
    });
  }, []);

  const handleStartWithPointer = useCallback(() => {
    xiaoHanAudio.unlock();
    setGameState('PLAYING');
  }, []);

  const handleStartWithCamera = useCallback(async () => {
    xiaoHanAudio.unlock();
    setCameraNotice(null);
    setGameState('PLAYING');
    await startCamera();
  }, [startCamera]);

  const handleToggleCamera = useCallback(async () => {
    if (trackerStatus === 'active' || trackerStatus === 'loading') {
      stopCamera();
      setCameraNotice(null);
    } else {
      setCameraNotice(null);
      await startCamera();
    }
  }, [startCamera, stopCamera, trackerStatus]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      xiaoHanAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleResetScroll = useCallback(() => {
    if (completionTimeoutRef.current !== null) {
      window.clearTimeout(completionTimeoutRef.current);
      completionTimeoutRef.current = null;
    }
    if (triviaTimerRef.current !== null) {
      window.clearTimeout(triviaTimerRef.current);
      triviaTimerRef.current = null;
    }
    setActiveTrivia(null);
    setFinishedArtworkUrl('');
    setPetals(createInitialPetals());
    setGameState('PLAYING');
  }, []);

  const handleBloomBlossom = useCallback(
    (blossomIndex: number) => {
      xiaoHanAudio.unlock();
      setPetals((prev) => {
        const hasUnpainted = prev
          .slice(blossomIndex * 9, blossomIndex * 9 + 9)
          .some((p) => p.coloredBy === null);
        if (!hasUnpainted) return prev;

        const next = prev.map((p) =>
          p.blossomIndex === blossomIndex && p.coloredBy === null
            ? {
                ...p,
                coloredBy: activePigment,
                paintedAt: Date.now(),
                bloomProgress: 0.08,
                spreadOrigin: { x: 0, y: 0 },
              }
            : p
        );

        const nextPaintedCount = next.filter((p) => p.coloredBy !== null).length;
        if (nextPaintedCount === 81) {
          if (completionTimeoutRef.current !== null) {
            window.clearTimeout(completionTimeoutRef.current);
          }
          completionTimeoutRef.current = window.setTimeout(() => {
            xiaoHanAudio.playSpringArrived();
            setActiveTrivia(null);
            setGameState('SPRING_ARRIVED');
          }, 1400);
        }
        return next;
      });
    },
    [activePigment]
  );

  const handlePaintOneBlossomDemo = useCallback(() => {
    xiaoHanAudio.unlock();
    setPetals((prev) => {
      const firstUnpainted = prev.find((p) => p.coloredBy === null);
      if (!firstUnpainted) return prev;
      const bIdx = firstUnpainted.blossomIndex;
      const next = prev.map((p) =>
        p.blossomIndex === bIdx && p.coloredBy === null
          ? {
              ...p,
              coloredBy: activePigment,
              paintedAt: Date.now(),
              bloomProgress: 0.08,
              spreadOrigin: { x: 0, y: 0 },
            }
          : p
      );
      const nextPaintedCount = next.filter((p) => p.coloredBy !== null).length;
      xiaoHanAudio.playBlossomCompleteChord();

      if (nextPaintedCount === 81) {
        if (completionTimeoutRef.current !== null) {
          window.clearTimeout(completionTimeoutRef.current);
        }
        completionTimeoutRef.current = window.setTimeout(() => {
          xiaoHanAudio.playSpringArrived();
          setActiveTrivia(null);
          setGameState('SPRING_ARRIVED');
        }, 1400);
      }
      return next;
    });
  }, [activePigment]);

  const downloadDataUrl = useCallback((dataUrl: string, filename: string) => {
    try {
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0]?.match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const binary = atob(parts[1] || '');
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = filename;
      link.href = blobUrl;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    } catch {
      try {
        const link = document.createElement('a');
        link.download = filename;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch {
        setCameraNotice('Could not save image automatically. Long-press the finished artwork to save.');
      }
    }
  }, []);

  const handleExportPng = useCallback(() => {
    const artworkUrl = finishedArtworkGetterRef.current?.() || finishedArtworkUrl;
    const canvas = canvasExportRef.current;
    let href = '';
    if (gameState === 'SPRING_ARRIVED' && artworkUrl) {
      href = artworkUrl;
    } else {
      try {
        href = canvas?.toDataURL('image/png') || artworkUrl;
      } catch {
        href = artworkUrl;
      }
    }
    if (!href) {
      setCameraNotice('Scroll image is not ready yet. Please try again in a moment.');
      return;
    }
    downloadDataUrl(href, `winter_solstice_plum_scroll_${paintedCount}_petals.png`);
  }, [downloadDataUrl, finishedArtworkUrl, gameState, paintedCount]);

  const handleExportFinishedArtworkPng = useCallback(() => {
    const artworkUrl = finishedArtworkGetterRef.current?.() || finishedArtworkUrl;
    if (!artworkUrl) {
      setCameraNotice('Artwork is still preparing. Please try again in a moment.');
      return;
    }
    downloadDataUrl(artworkUrl, 'winter_solstice_nine_nine_plum_artwork.png');
  }, [downloadDataUrl, finishedArtworkUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (gameState === 'TITLE_MENU' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleStartWithPointer();
      } else if (e.key === 'Escape') {
        if (activeTrivia) {
          e.preventDefault();
          dismissTrivia();
        } else if (gameState === 'PLAYING') {
          setGameState('PAUSED');
        } else if (gameState === 'PAUSED') {
          setGameState('PLAYING');
        }
      } else if (gameState === 'PLAYING') {
        const keyNum = parseInt(e.key, 10);
        if (keyNum >= 1 && keyNum <= PIGMENTS.length) {
          e.preventDefault();
          xiaoHanAudio.unlock();
          xiaoHanAudio.playPigmentSwitch();
          setActivePigment(PIGMENTS[keyNum - 1].id);
        } else if (e.key === 'b' || e.key === 'B') {
          if (paintedCount < 81) {
            e.preventDefault();
            handlePaintOneBlossomDemo();
          }
        } else if (e.key === 'm' || e.key === 'M') {
          e.preventDefault();
          handleToggleMute();
        }
      } else if ((e.key === 'm' || e.key === 'M') && gameState !== 'TITLE_MENU') {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTrivia,
    dismissTrivia,
    gameState,
    handlePaintOneBlossomDemo,
    handleStartWithPointer,
    handleToggleMute,
    paintedCount,
  ]);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#18120E]">
      {/* Full-viewport 60fps Xuan Scroll Canvas */}
      <ScrollCanvas
        gameState={gameState}
        petals={petals}
        activePigment={activePigment}
        handFrameRef={frameRef}
        cameraActive={trackerStatus === 'active'}
        onPaintPetal={handlePaintPetal}
        onBloomBlossom={handleBloomBlossom}
        onCyclePigment={handleCyclePigment}
        onWaveOpenPalm={handleWaveOpenPalm}
        onHoverChange={setHoveredInfo}
        onBackdropReady={handleBackdropReady}
        canvasExportRef={canvasExportRef}
        finishedArtworkGetterRef={finishedArtworkGetterRef}
      />

      {/* INITIAL LOADING SCREEN */}
      {!hideLoaderNode && (
        <div
          aria-hidden={bootDismissed}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#18120E] px-6 transition-opacity duration-500 ${
            bootDismissed ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <svg
            width="58"
            height="58"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
            className="animate-pulse drop-shadow-lg"
          >
            <rect
              x="4"
              y="4"
              width="56"
              height="56"
              rx="8"
              fill="#B92B27"
              stroke="#E8DFD1"
              strokeOpacity="0.4"
              strokeWidth="1.5"
            />
            <rect
              x="9"
              y="9"
              width="46"
              height="46"
              rx="5"
              stroke="#FAF5EC"
              strokeOpacity="0.5"
              strokeWidth="1"
            />
            <circle cx="32" cy="32" r="4" fill="#FAF5EC" />
            {[0, 1, 2, 3, 4].map((idx) => {
              const angle = (idx * 72 - 90) * (Math.PI / 180);
              const px = 32 + Math.cos(angle) * 12;
              const py = 32 + Math.sin(angle) * 12;
              return (
                <circle
                  key={idx}
                  cx={px}
                  cy={py}
                  r="5.5"
                  fill="#FAF5EC"
                  fillOpacity="0.92"
                />
              );
            })}
          </svg>
          <h2 className="mt-5 font-serif-sc text-2xl font-semibold text-[#F6F0E4]">
            Winter Solstice Plum Scroll
          </h2>
          <p className="mt-2 text-xs tracking-wide text-[#C8BBA7]/85">
            Preparing scroll…
          </p>
          <div className="mt-4 h-0.5 w-36 overflow-hidden rounded-full bg-[#D4B888]/20">
            <div className="h-full w-1/2 animate-[pulse_1.2s_ease-in-out_infinite] rounded-full bg-[#E5C37A]" />
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {gameState === 'TITLE_MENU' && (
        <div className="safe-area-hud absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#140E0A]/64 px-6 py-8">
          <div className="my-auto max-w-xl text-center">
            {/* Bespoke SVG Traditional Seal Emblem */}
            <div className="mx-auto mb-5 flex justify-center">
              <svg
                width="64"
                height="64"
                viewBox="0 0 64 64"
                fill="none"
                aria-hidden="true"
                className="drop-shadow-lg"
              >
                <rect
                  x="4"
                  y="4"
                  width="56"
                  height="56"
                  rx="8"
                  fill="#B92B27"
                  stroke="#E8DFD1"
                  strokeOpacity="0.4"
                  strokeWidth="1.5"
                />
                <rect
                  x="9"
                  y="9"
                  width="46"
                  height="46"
                  rx="5"
                  stroke="#FAF5EC"
                  strokeOpacity="0.5"
                  strokeWidth="1"
                />
                <circle cx="32" cy="32" r="4" fill="#FAF5EC" />
                {[0, 1, 2, 3, 4].map((idx) => {
                  const angle = (idx * 72 - 90) * (Math.PI / 180);
                  const px = 32 + Math.cos(angle) * 12;
                  const py = 32 + Math.sin(angle) * 12;
                  return (
                    <circle
                      key={idx}
                      cx={px}
                      cy={py}
                      r="5.5"
                      fill="#FAF5EC"
                      fillOpacity="0.92"
                    />
                  );
                })}
              </svg>
            </div>

            <h1
              className="font-serif-sc text-4xl font-semibold tracking-tight text-[#F6F0E4] sm:text-5xl"
              style={{ textWrap: 'balance' }}
            >
              Winter Solstice Plum Scroll
            </h1>

            <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-[#E2D6C3]/90">
              Nine bare plum blossoms, eighty-one petals. Paint one petal for each winter day – and unlock a solstice story every time a full blossom blooms.
            </p>

            {paintedCount > 0 && (
              <p className="mt-2.5 text-xs tracking-wide text-[#E5C37A] tabular-nums">
                Saved Progress: {paintedCount} / 81 Petals · {solarPhase.nineName}
              </p>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={handleStartWithCamera}
                className="inline-flex min-h-[46px] items-center gap-2.5 rounded-lg bg-[#B92B27] px-6 py-3 text-sm font-semibold text-[#FAF5EC] shadow-lg transition-transform duration-150 hover:bg-[#C83228] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>Start Hand Tracking</span>
              </button>

              <button
                type="button"
                onClick={handleStartWithPointer}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-[#D4B888]/40 bg-[#231B16]/85 px-6 py-3 text-sm font-medium text-[#F4EFE6] transition-colors duration-150 hover:border-[#D4B888]/80 hover:bg-[#2F241D] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {paintedCount > 0 ? 'Continue with Mouse' : 'Paint with Mouse / Touch'}
                </span>
              </button>
            </div>

            <p className="mt-6 text-xs tracking-wide text-[#C9BDA9]/80">
              Click / Pinch to paint · Double-click / Peace sign to bloom a flower · Fist to switch color · Wave open hand to blow snow &amp; close lore cards
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY PERIMETER HUD */}
      {gameState !== 'TITLE_MENU' && (
        <div className="safe-area-hud pointer-events-none absolute inset-0 z-10 flex flex-col justify-between gap-2">
          {/* Top Perimeter Bar */}
          <div className="flex items-start justify-between gap-2 sm:gap-4">
            {/* Top-Left: Solar Progress & Verse */}
            <div className="pointer-events-auto min-w-0 rounded-lg border border-[#D4B888]/20 bg-[#1B1410]/84 px-3 py-2 shadow-md sm:px-4 sm:py-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#F4EFE6] sm:text-sm">
                <span className="font-serif-sc font-semibold text-[#E5C37A] whitespace-nowrap">
                  {solarPhase.nineName}
                </span>
                <span aria-hidden="true" className="text-[#D4B888]/40">
                  ·
                </span>
                <span className="tabular-nums whitespace-nowrap">
                  {paintedCount} / 81
                  <span className="hidden sm:inline"> Petals</span>
                </span>
                <span aria-hidden="true" className="hidden text-[#D4B888]/40 sm:inline">
                  ·
                </span>
                <span className="hidden text-xs text-[#C8BBA7] tabular-nums whitespace-nowrap sm:inline">
                  {completedBlossomCount} / 9 Blossoms
                </span>
                {hoveredInfo && (
                  <>
                    <span aria-hidden="true" className="hidden text-[#D4B888]/40 md:inline">
                      ·
                    </span>
                    <span className="hidden text-xs text-[#E8DFD1]/85 tabular-nums whitespace-nowrap md:inline">
                      {hoveredInfo.blossomLabel}, Petal {hoveredInfo.petalNumber}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[#C8BBA7]/85 sm:text-xs">
                {solarPhase.verse}
              </div>
            </div>

            {/* Top-Right: Functional Controls */}
            <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleToggleCamera}
                aria-label={
                  trackerStatus === 'loading'
                    ? 'Starting camera'
                    : trackerStatus === 'active'
                      ? 'Stop camera'
                      : 'Start hand tracking'
                }
                title={
                  trackerStatus === 'active' ? 'Stop Camera' : 'Hand Tracking'
                }
                className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5 ${
                  trackerStatus === 'active'
                    ? 'border-[#C83228]/70 bg-[#B92B27]/90 text-[#FAF5EC]'
                    : 'border-[#D4B888]/25 bg-[#1B1410]/84 text-[#E8DFD1] hover:border-[#D4B888]/60'
                }`}
              >
                {trackerStatus === 'active' ? (
                  <Camera className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                ) : (
                  <CameraOff className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {trackerStatus === 'loading'
                    ? 'Starting…'
                    : trackerStatus === 'active'
                      ? 'Stop Camera'
                      : 'Hand Tracking'}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePaintOneBlossomDemo}
                disabled={paintedCount >= 81}
                aria-label="Bloom next flower"
                title="Bloom Flower (B)"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#D4B888]/25 bg-[#1B1410]/84 px-2.5 py-2 text-xs font-medium text-[#E8DFD1] transition-colors duration-150 hover:border-[#D4B888]/60 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5"
              >
                <Sparkles className="h-4 w-4 text-[#E5C37A] sm:h-3.5 sm:w-3.5" />
                <span className="hidden md:inline">Bloom Flower</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title={muted ? 'Unmute (M)' : 'Mute (M)'}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#D4B888]/25 bg-[#1B1410]/84 px-2.5 py-2 text-[#E8DFD1] transition-colors duration-150 hover:border-[#D4B888]/60 cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setGameState((s) => (s === 'PAUSED' ? 'PLAYING' : 'PAUSED'))
                }
                aria-label="Open guide"
                title="Guide (Esc)"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#D4B888]/25 bg-[#1B1410]/84 px-2.5 py-2 text-xs font-medium text-[#E8DFD1] transition-colors duration-150 hover:border-[#D4B888]/60 whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5"
              >
                <HelpCircle className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Guide</span>
              </button>
            </div>
          </div>

          {/* Blossom Completion Winter Solstice Trivia Card */}
          {activeTrivia && gameState === 'PLAYING' && (
            <div
              role="button"
              tabIndex={0}
              onClick={dismissTrivia}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                  e.preventDefault();
                  dismissTrivia();
                }
              }}
              aria-label="Close Winter Solstice lore card"
              className="pointer-events-auto mx-auto w-full max-w-md cursor-pointer rounded-xl border border-[#E5C37A]/40 bg-[#1D1511]/94 px-5 py-4 shadow-2xl transition-opacity duration-200 hover:border-[#E5C37A]/70"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#E5C37A]">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {activeTrivia.nineLabel} Complete · Winter Solstice Lore
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissTrivia();
                  }}
                  aria-label="Dismiss solstice trivia"
                  className="rounded p-1 text-[#C8BBA7] transition-colors hover:bg-[#2C211B] hover:text-[#FAF5EC] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <h3 className="mt-1.5 font-serif-sc text-base font-semibold text-[#FAF5EC]">
                {activeTrivia.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#DFD3C1]/90">
                {activeTrivia.fact}
              </p>
              <p className="mt-2.5 text-[11px] text-[#C8BBA7]/75">
                Click card or wave open hand to close
              </p>
            </div>
          )}

          {/* Camera Fallback Notice Toast */}
          {cameraNotice && (
            <div className="pointer-events-auto mx-auto flex items-center gap-3 rounded-lg border border-[#D4B888]/30 bg-[#1B1410]/92 px-4 py-2 text-xs text-[#E8DFD1] shadow-lg">
              <span>{cameraNotice}</span>
              <button
                type="button"
                onClick={() => setCameraNotice(null)}
                className="text-[#E5C37A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Bottom Perimeter Bar: Camera PIP + Inkstone Pigments */}
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div className="flex items-end">
              <CameraMirrorPip
                videoRef={videoRef}
                frameRef={frameRef}
                status={trackerStatus}
                currentGesture={currentGesture}
                handDetected={handDetected}
              />
            </div>

            {/* 5-Pigment Inkstone Bar (horizontally scrollable on narrow phones) */}
            <div className="pointer-events-auto no-scrollbar mx-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#D4B888]/25 bg-[#1B1410]/86 p-1.5 shadow-lg sm:mx-0 sm:gap-1.5">
              {PIGMENTS.map((pig, idx) => {
                const isActive = activePigment === pig.id;
                return (
                  <button
                    key={pig.id}
                    type="button"
                    onClick={() => {
                      xiaoHanAudio.unlock();
                      xiaoHanAudio.playPigmentSwitch();
                      setActivePigment(pig.id);
                    }}
                    title={`${pig.description} (${idx + 1})`}
                    aria-label={`Select ${pig.name}`}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer sm:gap-2 sm:px-3 ${
                      isActive
                        ? 'bg-[#2E241E] text-[#FAF5EC] ring-1 ring-[#E5C37A]/70'
                        : 'text-[#C8BBA7] hover:bg-[#261D17] hover:text-[#F4EFE6]'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full border shrink-0 sm:h-3.5 sm:w-3.5 ${
                        pig.id === 'white'
                          ? 'border-[#A39988]/80'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: pig.hex }}
                    />
                    <span className="hidden sm:inline">{pig.weatherLabel}</span>
                  </button>
                );
              })}

              <div className="mx-0.5 h-6 w-px shrink-0 bg-[#D4B888]/20" aria-hidden="true" />

              <button
                type="button"
                onClick={handleExportPng}
                aria-label="Save scroll as PNG"
                title="Download painted scroll as PNG"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#E5C37A] transition-colors duration-150 hover:bg-[#261D17] whitespace-nowrap shrink-0 cursor-pointer sm:px-3"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Save</span>
              </button>

              <button
                type="button"
                onClick={handleResetScroll}
                aria-label="Reset scroll"
                title="Reset scroll to unpainted plum branch"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#C8BBA7] transition-colors duration-150 hover:bg-[#261D17] hover:text-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer sm:px-3"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSED / GESTURE GUIDE MODAL */}
      {gameState === 'PAUSED' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120D0A]/75 px-4 py-4">
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#D4B888]/30 bg-[#1E1612] p-5 shadow-2xl sm:p-7">
            <h2 className="font-serif-sc text-2xl font-semibold text-[#F6F0E4]">
              Gestures & Solstice Tradition
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#C8BBA7]">
              Starting on the Winter Solstice, the Nine-Nine Plum Diagram invites you to paint 81 petals in fresh floral colors until spring returns. Complete any 9-petal flower to unlock a solstice story.
            </p>

            <div className="mt-5 space-y-3 border-t border-[#D4B888]/15 pt-4 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-[#E5C37A] whitespace-nowrap">
                  Paint a Petal
                </span>
                <span className="text-right text-xs text-[#E8DFD1]/85">
                  Click, pinch thumb &amp; index, or hold fingertip steady for 0.5s
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-[#E5C37A] whitespace-nowrap">
                  Bloom Full Flower
                </span>
                <span className="text-right text-xs text-[#E8DFD1]/85">
                  Double-click any flower or show a peace sign (V) over it
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-[#E5C37A] whitespace-nowrap">
                  Switch Color
                </span>
                <span className="text-right text-xs text-[#E8DFD1]/85">
                  Pick from the bottom bar or close your fist to cycle through Red, Pink, Yellow, Purple, and White
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-[#E5C37A] whitespace-nowrap">
                  Blow Snow &amp; Sway
                </span>
                <span className="text-right text-xs text-[#E8DFD1]/85">
                  Wave an open hand to blow away falling snowflakes and gently sway the branches
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-[#E5C37A] whitespace-nowrap">
                  Close Lore Card
                </span>
                <span className="text-right text-xs text-[#E8DFD1]/85">
                  Click anywhere on the pop-up card (or its × button), or wave an open hand
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleResetScroll}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#D4B888]/25 px-4 py-2 text-xs text-[#C8BBA7] transition-colors hover:border-[#D4B888]/60 hover:text-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Scroll</span>
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#D4B888]/25 px-4 py-2 text-xs text-[#E5C37A] transition-colors hover:border-[#D4B888]/60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save PNG</span>
              </button>
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="inline-flex min-h-[42px] items-center rounded-lg bg-[#B92B27] px-5 py-2 text-xs font-semibold text-[#FAF5EC] transition-colors hover:bg-[#C83228] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / SPRING ARRIVED MODAL: Frameless Finished Artwork + Solstice Blessing */}
      {gameState === 'SPRING_ARRIVED' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120D0A]/80 px-4 py-4">
          <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col items-center gap-4 overflow-y-auto sm:gap-5">
            {finishedArtworkUrl && (
              <img
                src={finishedArtworkUrl}
                alt="Completed Nine-Nine Winter Solstice Plum Blossom Painting"
                className="max-h-[58dvh] w-full rounded-sm object-contain shadow-2xl sm:max-h-[62dvh]"
              />
            )}

            <p
              className="max-w-2xl text-center font-serif-sc text-lg text-[#F6F0E4] sm:text-xl"
              style={{ textWrap: 'balance' }}
            >
              May the returning light of the Winter Solstice bring warmth, joy, and spring to every day ahead.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleExportFinishedArtworkPng}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#B92B27] px-5 py-2.5 text-sm font-semibold text-[#FAF5EC] transition-colors hover:bg-[#C83228] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download Image</span>
              </button>
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-[#D4B888]/40 bg-[#1B1410]/85 px-4 py-2.5 text-sm text-[#E8DFD1] transition-colors hover:border-[#D4B888]/75 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admire Scroll
              </button>
              <button
                type="button"
                onClick={handleResetScroll}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#D4B888]/30 bg-[#1B1410]/85 px-4 py-2.5 text-sm text-[#C8BBA7] transition-colors hover:text-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Paint New Scroll</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
