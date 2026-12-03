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

  // Smooth 60fps requestAnimationFrame loop
  useEffect(() => {
    if (!playback) return;

    let lastUiTick = 0;

    const tick = (frameTime: number) => {
      const serverNow = Date.now() + serverTimeOffset;
      const prog = computeCurrentProgress(playback, wordCount, serverNow);

      // Countdown calculation
      let cd: number | null = null;
      if (playback.countdownUntil && playback.countdownUntil > serverNow) {
        cd = Math.ceil((playback.countdownUntil - serverNow) / 1000);
      }

      // Apply scroll directly to DOM at 60fps without React re-render overhead
      const el = containerRef.current;
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTop = prog * maxScroll;
      }

      // Update React HUD state at ~10Hz so timers & progress bars stay crisp without jank
      if (frameTime - lastUiTick > 100) {
        lastUiTick = frameTime;
        setLiveProgress(prog);
        setElapsedMs(computeElapsedMs(playback, serverNow));
        setCountdownSec(cd);
      }

      if (playback.isPlaying || cd !== null) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setLiveProgress(prog);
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

    container.scrollTop = desiredScrollTop;
    setLiveProgress(exactProgress);
    if (onComputedSeek) {
      onComputedSeek(exactProgress);
    }
  }, [jumpCueSignal, containerRef, eyeLinePercent, onComputedSeek]);

  return { liveProgress, elapsedMs, countdownSec };
}
