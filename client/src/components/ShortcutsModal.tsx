import React, { useEffect, useState } from 'react';
import { X, Keyboard, Gamepad2, RotateCcw } from 'lucide-react';
import { DEFAULT_KEY_BINDINGS, type KeyBindingMap } from '../../../shared/types';

interface ShortcutsModalProps {
  bindings: KeyBindingMap;
  onSave: (next: KeyBindingMap) => void;
  onClose: () => void;
}

const LABELS: Array<{ key: keyof KeyBindingMap; label: string }> = [
  { key: 'playPause', label: 'Play / Pause' },
  { key: 'speedUp', label: 'Increase Speed' },
  { key: 'speedDown', label: 'Decrease Speed' },
  { key: 'reverseToggle', label: 'Toggle Reverse Direction' },
  { key: 'resetTop', label: 'Reset to Top' },
  { key: 'nextCue', label: 'Jump to Next Cue' },
  { key: 'prevCue', label: 'Jump to Previous Cue' },
  { key: 'countdown', label: 'Start 3-2-1 Countdown' },
  { key: 'nudgeForward', label: 'Nudge Forward' },
  { key: 'nudgeBackward', label: 'Nudge Backward' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  bindings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<KeyBindingMap>({ ...bindings });
  const [capturing, setCapturing] = useState<keyof KeyBindingMap | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setCapturing(null);
        return;
      }
      setDraft((prev) => ({ ...prev, [capturing]: e.code }));
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="panel"
        style={{ width: 520, maxWidth: '100%', maxHeight: '88vh', overflowY: 'auto', padding: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={18} /> Keyboard, Foot Pedal & Hardware Controls
          </h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>
          Click any binding below and press a key on your keyboard, Bluetooth presenter clicker, or USB foot pedal to assign it.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
          {LABELS.map(({ key, label }) => (
            <div
              key={key}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                background: 'var(--bg-0)',
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}
            >
              <span style={{ fontSize: 13 }}>{label}</span>
              <button
                className={`btn btn-sm ${capturing === key ? 'btn-primary' : ''}`}
                onClick={() => setCapturing(key)}
                style={{ minWidth: 120 }}
              >
                {capturing === key ? 'Press any key...' : draft[key]}
              </button>
            </div>
          ))}
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: 'rgba(59,130,246,0.1)',
            border: '1px solid rgba(59,130,246,0.3)',
            fontSize: 12,
            color: 'var(--text-1)',
            marginBottom: 16,
          }}
        >
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <Gamepad2 size={15} /> Gamepad / Shuttle Controller (Auto-Detected)
          </div>
          A/Cross: Play/Pause · B/Circle: Reverse · X/Square: Countdown · Y/Triangle: Reset Top ·
          LB/RB: Prev/Next Cue · D-Pad Up/Down: Speed · Left Stick: Jog Scroll
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <button
            className="btn btn-sm"
            onClick={() => setDraft({ ...DEFAULT_KEY_BINDINGS })}
          >
            <RotateCcw size={14} /> Reset Defaults
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
            >
              Save Bindings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
