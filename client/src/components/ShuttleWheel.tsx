import React, { useEffect, useRef, useState } from 'react';

interface ShuttleWheelProps {
  isPlaying: boolean;
  speed: number;
  direction: 1 | -1;
  /** Called when wheel changes playback state (throttled while dragging) */
  onChange: (next: { isPlaying: boolean; speed: number; direction: 1 | -1 }) => void;
  /** Optional width in px */
  width?: number;
}

const DEADZONE = 0.08;
const MAX_SPEED = 10.0;
const MIN_SPEED = 0.4;

function normToSpeed(norm: number): number {
  const abs = Math.abs(norm);
  if (abs < DEADZONE) return 0;
  const mag = (abs - DEADZONE) / (1 - DEADZONE);
  const raw = MIN_SPEED + Math.pow(mag, 1.4) * (MAX_SPEED - MIN_SPEED);
  return Math.round(raw * 4) / 4; // 0.25x increments
}

function playbackToNorm(isPlaying: boolean, speed: number, direction: 1 | -1): number {
  if (!isPlaying) return 0;
  const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const mag = Math.pow((clamped - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 1 / 1.4);
  const norm = DEADZONE + mag * (1 - DEADZONE);
  return direction === 1 ? norm : -norm;
}

export const ShuttleWheel: React.FC<ShuttleWheelProps> = ({
  isPlaying,
  speed,
  direction,
  onChange,
  width = 84,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [norm, setNorm] = useState(() => playbackToNorm(isPlaying, speed, direction));
  const [springMode, setSpringMode] = useState(
    () => localStorage.getItem('remote_shuttleSpring') === 'true'
  );
  const lastEmitRef = useRef(0);

  useEffect(() => {
    localStorage.setItem('remote_shuttleSpring', String(springMode));
  }, [springMode]);

  // Sync handle position when external playback state changes (e.g. Operator PC or Play/Pause button)
  useEffect(() => {
    if (!dragging) {
      setNorm(playbackToNorm(isPlaying, speed, direction));
    }
  }, [isPlaying, speed, direction, dragging]);

  const emitFromNorm = (n: number, force = false) => {
    const now = performance.now();
    if (!force && now - lastEmitRef.current < 40) return;
    lastEmitRef.current = now;

    const nextSpeed = normToSpeed(n);
    if (nextSpeed === 0) {
      onChange({ isPlaying: false, speed, direction });
    } else {
      onChange({
        isPlaying: true,
        speed: nextSpeed,
        direction: n >= 0 ? 1 : -1,
      });
    }
  };

  const clientYToNorm = (clientY: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const pad = 22;
    const usable = Math.max(1, rect.height - pad * 2);
    const ratio = (clientY - (rect.top + pad)) / usable; // 0 = top, 1 = bottom
    const clamped = Math.min(1, Math.max(0, ratio));
    const rawNorm = 1 - clamped * 2; // +1 = top (FWD), -1 = bottom (REV)
    return Math.abs(rawNorm) < DEADZONE ? 0 : rawNorm;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const nextNorm = clientYToNorm(e.clientY);
    setNorm(nextNorm);
    emitFromNorm(nextNorm, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const nextNorm = clientYToNorm(e.clientY);
    setNorm(nextNorm);
    emitFromNorm(nextNorm, false);
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (springMode) {
      setNorm(0);
      emitFromNorm(0, true);
    } else {
      emitFromNorm(norm, true);
    }
  };

  const displaySpeed = normToSpeed(norm);
  const handleTopPercent = ((1 - norm) / 2) * 100; // 0% = top, 50% = center, 100% = bottom
  const isFwd = displaySpeed > 0 && norm > 0;
  const isRev = displaySpeed > 0 && norm < 0;

  const activeColor = isFwd ? '#22c55e' : isRev ? '#f59e0b' : '#64748b';

  return (
    <div
      style={{
        width,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        userSelect: 'none',
      }}
    >
      {/* Vertical Shuttle Track */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          flex: 1,
          position: 'relative',
          borderRadius: 12,
          border: `2px solid ${dragging ? activeColor : 'var(--border)'}`,
          background:
            'linear-gradient(180deg, rgba(34,197,94,0.12) 0%, #0d121c 45%, #0d121c 55%, rgba(245,158,11,0.12) 100%)',
          touchAction: 'none',
          cursor: 'ns-resize',
          overflow: 'hidden',
        }}
      >
        {/* Top FWD / Bottom REV Labels */}
        <div
          style={{
            position: 'absolute',
            top: 6,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 10,
            fontWeight: 800,
            color: '#4ade80',
            letterSpacing: '0.06em',
            pointerEvents: 'none',
          }}
        >
          FWD ▲
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: 6,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 10,
            fontWeight: 800,
            color: '#fbbf24',
            letterSpacing: '0.06em',
            pointerEvents: 'none',
          }}
        >
          ▼ REV
        </div>

        {/* Center STOP Detent Line */}
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: 6,
            right: 6,
            height: 2,
            background: 'rgba(148,163,184,0.45)',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
          }}
        />

        {/* Subtle Tick Marks */}
        {[20, 35, 65, 80].map((pct) => (
          <div
            key={pct}
            style={{
              position: 'absolute',
              top: `${pct}%`,
              left: '28%',
              right: '28%',
              height: 1,
              background: 'rgba(148,163,184,0.2)',
              pointerEvents: 'none',
            }}
          />
        ))}

        {/* Active Fill Bar from Center */}
        {displaySpeed > 0 && (
          <div
            style={{
              position: 'absolute',
              left: '42%',
              right: '42%',
              top: isFwd ? `${handleTopPercent}%` : '50%',
              bottom: isRev ? `${100 - handleTopPercent}%` : '50%',
              background: activeColor,
              opacity: 0.55,
              borderRadius: 4,
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Tactile Thumb Handle */}
        <div
          style={{
            position: 'absolute',
            left: 5,
            right: 5,
            top: `calc(22px + (100% - 44px) * ${(1 - norm) / 2})`,
            transform: 'translateY(-50%)',
            height: 40,
            borderRadius: 9,
            background: dragging
              ? activeColor
              : displaySpeed > 0
                ? isFwd
                  ? '#15803d'
                  : '#b45309'
                : '#1e293b',
            border: `1px solid ${dragging ? '#ffffff' : 'rgba(255,255,255,0.28)'}`,
            boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            transition: dragging ? 'none' : 'top 0.12s ease-out',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 800, color: '#fff', fontFamily: 'monospace' }}>
            {displaySpeed === 0
              ? 'STOP'
              : `${isFwd ? '+' : '-'}${displaySpeed.toFixed(1)}`}
          </span>
        </div>
      </div>

      {/* Hold vs Spring Mode Toggle */}
      <button
        className={`btn btn-sm ${springMode ? 'btn-active' : ''}`}
        style={{
          padding: '5px 4px',
          fontSize: 11,
          width: '100%',
        }}
        onClick={() => setSpringMode((v) => !v)}
        title={
          springMode
            ? 'Spring mode: returns to STOP when you lift your finger'
            : 'Hold mode: stays at the speed you dial'
        }
      >
        {springMode ? 'Spring' : 'Hold'}
      </button>
    </div>
  );
};
