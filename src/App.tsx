import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HulkRunnerEngine } from './game/HulkRunnerEngine';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  score: 0,
  bestScore: 0,
  distance: 0,
  speedKmh: 63,
  thanosPursuing: false,
  stumbleActive: false,
  gammaCharge: 0,
  gammaSurgeActive: false,
  gammaSurgeRemaining: 0,
  energyBoostActive: false,
  boostBannerText: null,
  obstaclesSmashed: 0,
  coresCollected: 0,
  isNewBest: false,
  webglError: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HulkRunnerEngine | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const phaseRef = useRef(INITIAL_HUD.phase);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    phaseRef.current = hud.phase;
  }, [hud.phase]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new HulkRunnerEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const pressedKeys = new Set<string>();
    let lastPausedViaP = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      const code = e.code;
      pressedKeys.add(code);
      const phase = phaseRef.current;

      // Silent hidden A+P auto-play toggle (zero on-screen visibility)
      if (
        !e.repeat &&
        ((code === 'KeyP' && pressedKeys.has('KeyA')) ||
          (code === 'KeyA' && pressedKeys.has('KeyP')))
      ) {
        e.preventDefault();
        if (code === 'KeyA' && phase === 'PAUSED' && performance.now() - lastPausedViaP < 250) {
          engine.togglePause();
        }
        engine.toggleAutoMode();
        return;
      }

      if (code === 'KeyM' && !e.repeat) {
        const nextMuted = !engine.isMuted();
        engine.setMuted(nextMuted);
        setMuted(nextMuted);
        return;
      }

      if (phase === 'TITLE' || phase === 'GAME_OVER') {
        if ((code === 'Space' || code === 'Enter') && !e.repeat) {
          e.preventDefault();
          engine.startGame();
        }
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        if (code === 'KeyP') {
          lastPausedViaP = phase === 'PLAYING' ? performance.now() : 0;
        }
        engine.togglePause();
        return;
      }

      if (phase === 'PAUSED') {
        if ((code === 'Space' || code === 'Enter') && !e.repeat) {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }

      if (phase === 'PLAYING' && !e.repeat) {
        if (code === 'ArrowLeft' || code === 'KeyA') {
          e.preventDefault();
          engine.slideLeft();
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          e.preventDefault();
          engine.slideRight();
        } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
          e.preventDefault();
          engine.jump();
        } else if (code === 'ArrowDown' || code === 'KeyS') {
          e.preventDefault();
          engine.duckOrSlam();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };

    const onBlur = () => {
      pressedKeys.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const triggerSwipe = (dx: number, dy: number) => {
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 24 || phaseRef.current !== 'PLAYING') return;

    const engine = engineRef.current;
    if (!engine) return;

    if (absX > absY) {
      if (dx < 0) engine.slideLeft();
      else engine.slideRight();
    } else {
      if (dy < 0) engine.jump();
      else engine.duckOrSlam();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 0) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length === 0) return;
    const end = e.changedTouches[0];
    triggerSwipe(end.clientX - start.x, end.clientY - start.y);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    window.focus();
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    triggerSwipe(e.clientX - start.x, e.clientY - start.y);
  };

  const toggleMute = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    window.focus();
    const engine = engineRef.current;
    if (!engine) return;
    const next = !muted;
    engine.setMuted(next);
    setMuted(next);
  };

  const handleStartGame = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    window.focus();
    engineRef.current?.startGame();
  };

  const handleTogglePause = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    window.focus();
    engineRef.current?.togglePause();
  };

  return (
    <div
      className="relative h-dvh w-screen overflow-hidden select-none bg-[#090d0b] text-zinc-100"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" aria-label="Hulk 3D Runner Viewport" />

      {/* Top HUD Bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 p-4 sm:p-6">
        <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 py-2.5 shadow-lg sm:gap-5">
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
              Capsules
            </div>
            <div className="font-mono-num flex items-center gap-1.5 text-2xl font-bold leading-tight text-emerald-400">
              <span aria-hidden="true" className="text-xl leading-none">☢</span>
              <span>{hud.coresCollected}</span>
            </div>
          </div>

          <div className="h-8 w-px bg-zinc-800" aria-hidden="true" />

          <div>
            <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Score</div>
            <div className="font-mono-num text-xl font-bold leading-tight text-white">
              {hud.score.toLocaleString()}
            </div>
          </div>

          <div className="hidden h-8 w-px bg-zinc-800 sm:block" aria-hidden="true" />

          <div className="hidden sm:block">
            <div className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Distance</div>
            <div className="font-mono-num text-lg font-semibold leading-tight text-zinc-200">
              {hud.distance} m
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          {/* Gamma Surge Meter */}
          <div className="hidden flex-col justify-center rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 py-2 shadow-lg md:flex">
            <div className="mb-1.5 flex items-center justify-between gap-4 text-xs font-semibold">
              <span className={hud.gammaSurgeActive ? 'text-emerald-400' : 'text-zinc-300'}>
                {hud.gammaSurgeActive
                  ? `Gamma Surge · ${hud.gammaSurgeRemaining}s`
                  : `Gamma · ${hud.gammaCharge}%`}
              </span>
              <span className="font-mono-num text-zinc-400">{hud.speedKmh} km/h</span>
            </div>
            <div className="h-2 w-44 overflow-hidden rounded-sm bg-zinc-800">
              <div
                className={`h-full transition-[width] duration-100 ${
                  hud.gammaSurgeActive ? 'bg-emerald-400' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, hud.gammaCharge))}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/90 text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900 focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>

          {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED') && (
            <button
              type="button"
              onClick={handleTogglePause}
              aria-label={hud.phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
              className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 text-sm font-semibold whitespace-nowrap text-zinc-100 transition-colors hover:border-zinc-700 hover:bg-zinc-900 focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              {hud.phase === 'PAUSED' ? (
                <>
                  <Play className="h-4 w-4 text-emerald-400" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* WebGL Error / Fallback Banner */}
      {hud.webglError && (
        <div className="absolute inset-x-0 top-24 z-20 mx-auto max-w-md px-4">
          <div className="rounded-xl border border-amber-500/40 bg-zinc-950/95 px-4 py-3 text-sm text-amber-200 shadow-lg">
            {hud.webglError}
          </div>
        </div>
      )}

      {/* Whole-Score Energy Boost Milestone Callout */}
      {hud.phase === 'PLAYING' && hud.boostBannerText && (
        <div className="pointer-events-none absolute inset-x-0 top-24 z-10 flex justify-center px-4">
          <div className="rounded-xl border border-emerald-400/50 bg-zinc-950/90 px-5 py-2 font-display text-xl font-extrabold tracking-wide text-emerald-400 uppercase shadow-lg">
            {hud.boostBannerText}
          </div>
        </div>
      )}

      {/* Mobile Touch Action Buttons */}
      {hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between p-4 sm:p-6 md:hidden">
          <div className="pointer-events-auto flex w-full items-end justify-between">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.slideLeft()}
                aria-label="Slide left"
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950/90 text-white active:bg-emerald-600"
              >
                <ArrowLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.slideRight()}
                aria-label="Slide right"
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950/90 text-white active:bg-emerald-600"
              >
                <ArrowRight className="h-6 w-6" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.duckOrSlam()}
                aria-label="Slam or duck"
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950/90 text-white active:bg-amber-600"
              >
                <ArrowDown className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.jump()}
                aria-label="Jump"
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-emerald-500/60 bg-emerald-600/90 text-white active:bg-emerald-500"
              >
                <ArrowUp className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'TITLE' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center p-4 pb-6 sm:items-center sm:justify-end sm:p-10">
          <section className="pointer-events-auto w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950/92 p-6 shadow-2xl">
            <div className="flex items-start gap-4">
              <div className="flex shrink-0 gap-2">
                <div className="h-24 w-16 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900">
                  <img
                    src="/assets/aistudio/Screenshot_2026-12-02_004658_ca037478.png"
                    alt="Hulk character reference artwork"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="h-24 w-16 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900">
                  <img
                    src="/assets/aistudio/Screenshot_2026-12-02_014901_eb4d57e0.png"
                    alt="Thanos pursuer reference artwork"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold tracking-wide text-emerald-400">
                  3D Endless Avenue Runner
                </p>
                <h1 className="font-display mt-1 text-4xl font-extrabold tracking-tight text-white uppercase sm:text-5xl">
                  Hulk: Gamma Run
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                  Outrun Thanos down the city avenue, leap over blockades, and slide left and right across traffic lanes.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-zinc-800 pt-4 text-xs">
              <div className="rounded-lg bg-zinc-900 px-3 py-2">
                <div className="font-semibold text-white">Slide L / R</div>
                <div className="mt-0.5 text-zinc-400">A / D or Arrows</div>
              </div>
              <div className="rounded-lg bg-zinc-900 px-3 py-2">
                <div className="font-semibold text-white">Jump</div>
                <div className="mt-0.5 text-zinc-400">W / Up / Space</div>
              </div>
              <div className="rounded-lg bg-zinc-900 px-3 py-2">
                <div className="font-semibold text-white">Slam / Duck</div>
                <div className="mt-0.5 text-zinc-400">S / Down Arrow</div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              {typeof window !== 'undefined' &&
              window.location.protocol !== 'file:' &&
              !window.location.pathname.endsWith('hulk-gamma-run.html') ? (
                <a
                  href="/hulk-gamma-run.html"
                  download="index.html"
                  title="Download self-contained HTML file for GitHub Pages"
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-semibold whitespace-nowrap text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-zinc-800"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-400" />
                  <span>HTML File</span>
                </a>
              ) : (
                <div className="text-xs text-zinc-400">
                  Collect Gamma Capsules for speed &amp; score surges
                </div>
              )}
              <button
                type="button"
                onClick={handleStartGame}
                className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-bold whitespace-nowrap text-zinc-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Run</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'PAUSED' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-white uppercase">
              Run Paused
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Current distance: {hud.distance} m · Score: {hud.score.toLocaleString()}
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={handleTogglePause}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-bold whitespace-nowrap text-zinc-950 transition-colors hover:bg-emerald-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleStartGame}
                className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-semibold whitespace-nowrap text-zinc-100 transition-colors hover:bg-zinc-800"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'GAME_OVER' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-4xl font-extrabold tracking-tight text-white uppercase">
                Caught by Thanos
              </h2>
              {hud.isNewBest && (
                <span className="text-xs font-bold tracking-wide text-amber-400 uppercase">
                  New Best Run
                </span>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400">Gamma Capsules</div>
                <div className="font-mono-num mt-1 flex items-center gap-1.5 text-2xl font-bold text-emerald-400">
                  <span aria-hidden="true">☢</span>
                  <span>{hud.coresCollected}</span>
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400">Final Score</div>
                <div className="font-mono-num mt-1 text-2xl font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400">Distance</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-zinc-100">
                  {hud.distance} m
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400">Obstacles Hit</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-zinc-100">
                  {hud.obstaclesSmashed}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-4">
              <div className="text-xs text-zinc-400">
                Best Score: <span className="font-mono-num font-semibold text-zinc-200">{hud.bestScore.toLocaleString()}</span>
              </div>
              <button
                type="button"
                onClick={handleStartGame}
                className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-bold whitespace-nowrap text-zinc-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-white"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Run Again</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
