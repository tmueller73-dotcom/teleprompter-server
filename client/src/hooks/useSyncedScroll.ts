import { useEffect, useRef, useState } from 'react';
import type { PlaybackState } from '../../../shared/types';
import { computeCurrentProgress, computeElapsedMs } from '../../../shared/scriptUtils';

interface UseSyncedScrollOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  playback: PlaybackState | null;
  wordCount: number;
  serverTimeOffset: number;
  eyeLinePercent: number;
  /** Incrementing signal or cueId to jump directly to a DOM cue element */
  jumpCueSignal?: { cueId: string; seq: number } | null;
  /** Optional callback when a DOM cue jump computes exact normalized progress */
  onComputedSeek?: (progress: number) => void;
}

export function useSyncedScroll({
  containerRef,
  playback,
  wordCount,
  serverTimeOffset,
  eyeLinePercent,
  jumpCueSignal,
  onComputedSeek,
}: UseSyncedScrollOptions) {
  const [liveProgress, setLiveProgress] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const displayedProgressRef = useRef<number | null>(null);
  const lastScriptIdRef = useRef<string | null>(null);

  // Smooth 60fps requestAnimationFrame loop with exponential motion damping
  useEffect(() => {
    if (!playback) return;

    // Reset displayed progress immediately when switching scripts
    if (lastScriptIdRef.current !== playback.scriptId) {
      lastScriptIdRef.current = playback.scriptId;
      displayedProgressRef.current = playback.anchorProgress;
    } else if (displayedProgressRef.current === null) {
      displayedProgressRef.current = playback.anchorProgress;
    }

    let lastUiTick = 0;
    let lastFrameTime = performance.now();

    const tick = (frameTime: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (frameTime - lastFrameTime) / 1000));
      lastFrameTime = frameTime;

      const serverNow = Date.now() + serverTimeOffset;
      const targetProg = computeCurrentProgress(playback, wordCount, serverNow);

      // Smoothly damp displayed progress toward targetProg to eliminate Wi-Fi packet stutter
      // during manual track-pad scrolling and momentum coasting.
      const current = displayedProgressRef.current ?? targetProg;
      const diff = targetProg - current;
      let nextDisplayed = targetProg;

      if (Math.abs(diff) > 0.00005 && Math.abs(diff) < 0.35) {
        const dampingRate = playback.isPlaying ? 22 : 16;
        const alpha = 1 - Math.exp(-dampingRate * dt);
        nextDisplayed = current + diff * alpha;
      }
      displayedProgressRef.current = nextDisplayed;

      // Countdown calculation
      let cd: number | null = null;
      if (playback.countdownUntil && playback.countdownUntil > serverNow) {
        cd = Math.ceil((playback.countdownUntil - serverNow) / 1000);
      }

      // Apply scroll directly to DOM at 60fps without React re-render overhead
      const el = containerRef.current;
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTop = nextDisplayed * maxScroll;
      }

      // Update React HUD state at ~10Hz so timers & progress bars stay crisp without jank
      if (frameTime - lastUiTick > 100) {
        lastUiTick = frameTime;
        setLiveProgress(nextDisplayed);
        setElapsedMs(computeElapsedMs(playback, serverNow));
        setCountdownSec(cd);
      }

      const stillSettling = Math.abs(targetProg - nextDisplayed) > 0.00005;
      if (playback.isPlaying || cd !== null || stillSettling) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setLiveProgress(targetProg);
        setElapsedMs(computeElapsedMs(playback, serverNow));
        setCountdownSec(null);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [containerRef, playback, wordCount, serverTimeOffset]);

  // Exact DOM cue jump
  useEffect(() => {
    if (!jumpCueSignal || !containerRef.current) return;
    const container = containerRef.current;
    const target = container.querySelector<HTMLElement>(
      `[data-cue-id="${CSS.escape(jumpCueSignal.cueId)}"]`
    );
    if (!target) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const currentOffsetInScroll = targetRect.top - containerRect.top + container.scrollTop;
    const eyeLineOffset = (eyeLinePercent / 100) * container.clientHeight;
    const desiredScrollTop = Math.max(0, currentOffsetInScroll - eyeLineOffset);
    const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
    const exactProgress = Math.min(1, Math.max(0, desiredScrollTop / maxScroll));

    displayedProgressRef.current = exactProgress;
    container.scrollTop = desiredScrollTop;
    setLiveProgress(exactProgress);
    if (onComputedSeek) {
      onComputedSeek(exactProgress);
    }
  }, [jumpCueSignal, containerRef, eyeLinePercent, onComputedSeek]);

  return { liveProgress, elapsedMs, countdownSec };
}
