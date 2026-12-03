import type { CueMarker } from './types.js';

/**
 * Extracts cue/bookmark markers from script HTML.
 * Supports:
 *   - Explicit cue spans: <span data-cue="true" data-cue-id="cue-1">[INTRO]</span>
 *   - Plain bracketed cue tags like [[INTRO]] or [CUE: CAMERA 2]
 */
export function extractCuesFromHtml(html: string): CueMarker[] {
  const cues: CueMarker[] = [];
  const plain = html.replace(/<[^>]+>/g, ' ');
  const totalLen = Math.max(plain.length, 1);

  // Match explicit data-cue spans first
  const spanRegex =
    /<span[^>]*data-cue=["']true["'][^>]*>([\s\S]*?)<\/span>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = spanRegex.exec(html)) !== null) {
    const rawText = match[1].replace(/<[^>]+>/g, '').trim();
    const label = rawText.replace(/^\[+|\]+$/g, '').trim();
    if (!label) continue;
    const idMatch = match[0].match(/data-cue-id=["']([^"']+)["']/i);
    const id = idMatch ? idMatch[1] : `cue-${idx}`;
    const approxPos = Math.min(0.98, Math.max(0, match.index / Math.max(html.length, 1)));
    cues.push({ id, label, positionHint: approxPos });
    idx++;
  }

  // Also detect double-bracket [[CUE]] or [CUE: ...] not already captured
  const bracketRegex = /\[\[([^\]]+)\]\]|\[CUE:\s*([^\]]+)\]/gi;
  while ((match = bracketRegex.exec(plain)) !== null) {
    const label = (match[1] || match[2] || '').trim();
    if (!label) continue;
    if (cues.some((c) => c.label.toLowerCase() === label.toLowerCase())) continue;
    cues.push({
      id: `cue-auto-${idx++}`,
      label,
      positionHint: Math.min(0.98, Math.max(0, match.index / totalLen)),
    });
  }

  return cues;
}

/**
 * Counts spoken words in script HTML, excluding non-read stage notes
 * (data-stage-note="true" spans and standalone [NOTE] style stage cues)
 * and cue marker badges.
 */
export function countSpokenWords(html: string): number {
  let cleaned = html
    // Remove cue marker spans
    .replace(/<span[^>]*data-cue=["']true["'][^>]*>[\s\S]*?<\/span>/gi, ' ')
    // Remove stage note spans
    .replace(/<span[^>]*data-stage-note=["']true["'][^>]*>[\s\S]*?<\/span>/gi, ' ')
    // Remove speaker tag badges
    .replace(/<span[^>]*data-speaker=["']true["'][^>]*>[\s\S]*?<\/span>/gi, ' ')
    // Strip all remaining HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Remove bracketed stage notes like [PAUSE 2s] or [[INTRO]]
    .replace(/\[[^\]]+\]/g, ' ')
    // Decode common HTML entities
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"');

  const words = cleaned.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

/**
 * Estimates remaining reading time in seconds given word count,
 * current normalized progress (0..1), and speed setting.
 * Speed 3.0 corresponds to ~150 WPM (typical studio teleprompter pace).
 */
export function estimateRemainingSeconds(
  wordCount: number,
  progress: number,
  speed: number
): number {
  if (wordCount <= 0 || speed <= 0) return 0;
  const remainingWords = Math.max(0, wordCount * (1 - Math.min(1, Math.max(0, progress))));
  const effectiveWpm = Math.max(30, speed * 50); // speed 3.0 => 150 WPM
  return Math.round((remainingWords / effectiveWpm) * 60);
}

/**
 * Formats seconds into MM:SS
 */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes normalized progress delta per second for a given speed and spoken word count.
 * Speed 3.0 ≈ 150 WPM (2.5 words/sec). Using wordCount ensures short and long scripts
 * scroll at the exact same comfortable visual reading pace for a given speed setting.
 */
export function progressPerSecond(speed: number, wordCount: number): number {
  const effectiveWords = Math.max(wordCount, 35);
  const wordsPerSec = Math.max(0.2, (speed * 50) / 60);
  return wordsPerSec / effectiveWords;
}

/**
 * Deterministically computes the current 0..1 scroll progress at a given server timestamp.
 */
export function computeCurrentProgress(
  state: {
    isPlaying: boolean;
    direction: 1 | -1;
    speed: number;
    anchorProgress: number;
    anchorServerTime: number;
    countdownUntil: number | null;
  },
  wordCount: number,
  serverNowMs: number
): number {
  if (!state.isPlaying) {
    return Math.min(1, Math.max(0, state.anchorProgress));
  }
  const effectiveStart =
    state.countdownUntil && state.countdownUntil > state.anchorServerTime
      ? state.countdownUntil
      : state.anchorServerTime;

  if (serverNowMs <= effectiveStart) {
    return Math.min(1, Math.max(0, state.anchorProgress));
  }

  const dtSec = (serverNowMs - effectiveStart) / 1000;
  const delta = state.direction * progressPerSecond(state.speed, wordCount) * dtSec;
  return Math.min(1, Math.max(0, state.anchorProgress + delta));
}

/**
 * Computes cumulative elapsed playback milliseconds at a given server timestamp.
 */
export function computeElapsedMs(
  state: {
    isPlaying: boolean;
    elapsedBaseMs: number;
    elapsedStartServerTime: number | null;
    countdownUntil: number | null;
  },
  serverNowMs: number
): number {
  if (!state.isPlaying || state.elapsedStartServerTime === null) {
    return state.elapsedBaseMs;
  }
  const start =
    state.countdownUntil && state.countdownUntil > state.elapsedStartServerTime
      ? state.countdownUntil
      : state.elapsedStartServerTime;
  if (serverNowMs <= start) return state.elapsedBaseMs;
  return state.elapsedBaseMs + (serverNowMs - start);
}
