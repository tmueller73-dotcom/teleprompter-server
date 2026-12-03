import { useEffect, useRef } from 'react';
import type { KeyBindingMap } from '../../../shared/types';

export interface HardwareActions {
  onPlayPause: () => void;
  onSpeedUp: () => void;
  onSpeedDown: () => void;
  onReverseToggle: () => void;
  onResetTop: () => void;
  onNextCue: () => void;
  onPrevCue: () => void;
  onCountdown: () => void;
  onNudgeForward: () => void;
  onNudgeBackward: () => void;
}

interface UseHardwareControlsOptions {
  enabled: boolean;
  keyBindings: KeyBindingMap;
  actions: HardwareActions;
}

/**
 * Listens for:
 * 1. Keyboard shortcuts (including Bluetooth presenter remotes & USB foot pedals that emulate keys)
 * 2. Web Gamepad API controllers / Shuttle devices (buttons + analog stick jog/speed)
 */
export function useHardwareControls({
  enabled,
  keyBindings,
  actions,
}: UseHardwareControlsOptions) {
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const bindingsRef = useRef(keyBindings);
  bindingsRef.current = keyBindings;

  // Keyboard / Bluetooth presenter / Foot pedal handler
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not hijack keys while typing in an input, textarea, or TipTap editor
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('.tiptap'))
      ) {
        return;
      }

      const b = bindingsRef.current;
      const a = actionsRef.current;
      const code = e.code;

      if (code === b.playPause) {
        e.preventDefault();
        a.onPlayPause();
      } else if (code === b.speedUp) {
        e.preventDefault();
        a.onSpeedUp();
      } else if (code === b.speedDown) {
        e.preventDefault();
        a.onSpeedDown();
      } else if (code === b.reverseToggle) {
        e.preventDefault();
        a.onReverseToggle();
      } else if (code === b.resetTop) {
        e.preventDefault();
        a.onResetTop();
      } else if (code === b.nextCue) {
        e.preventDefault();
        a.onNextCue();
      } else if (code === b.prevCue) {
        e.preventDefault();
        a.onPrevCue();
      } else if (code === b.countdown) {
        e.preventDefault();
        a.onCountdown();
      } else if (code === b.nudgeForward) {
        e.preventDefault();
        a.onNudgeForward();
      } else if (code === b.nudgeBackward) {
        e.preventDefault();
        a.onNudgeBackward();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);

  // Web Gamepad API polling loop
  useEffect(() => {
    if (!enabled || typeof navigator.getGamepads !== 'function') return;

    const prevButtons = new Map<number, boolean[]>();
    let lastAxisTime = 0;
    let rafId = 0;

    const poll = (now: number) => {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        const prev = prevButtons.get(pad.index) ?? [];
        const curr = pad.buttons.map((b) => b.pressed);

        const justPressed = (idx: number) => Boolean(curr[idx] && !prev[idx]);

        if (justPressed(0)) actionsRef.current.onPlayPause(); // A / Cross
        if (justPressed(1)) actionsRef.current.onReverseToggle(); // B / Circle
        if (justPressed(2)) actionsRef.current.onCountdown(); // X / Square
        if (justPressed(3)) actionsRef.current.onResetTop(); // Y / Triangle
        if (justPressed(4)) actionsRef.current.onPrevCue(); // LB
        if (justPressed(5)) actionsRef.current.onNextCue(); // RB
        if (justPressed(12)) actionsRef.current.onSpeedUp(); // D-pad Up
        if (justPressed(13)) actionsRef.current.onSpeedDown(); // D-pad Down
        if (justPressed(14)) actionsRef.current.onNudgeBackward(); // D-pad Left
        if (justPressed(15)) actionsRef.current.onNudgeForward(); // D-pad Right

        // Analog stick vertical axis for jog/speed nudge (debounced to 120ms)
        if (now - lastAxisTime > 120 && pad.axes.length >= 2) {
          const y = pad.axes[1];
          if (y > 0.55) {
            actionsRef.current.onNudgeForward();
            lastAxisTime = now;
          } else if (y < -0.55) {
            actionsRef.current.onNudgeBackward();
            lastAxisTime = now;
          }
        }

        prevButtons.set(pad.index, curr);
      }
      rafId = requestAnimationFrame(poll);
    };

    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [enabled]);
}
