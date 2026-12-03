import React, { useState } from 'react';
import { Lock } from 'lucide-react';

interface PinModalProps {
  onSubmit: (pin: string) => Promise<boolean>;
  onCancel?: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({ onSubmit, onCancel }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const ok = await onSubmit(pin.trim());
      if (!ok) {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } catch {
      setError('Failed to verify PIN.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.82)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200,
        padding: 16,
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="panel"
        style={{ width: 340, maxWidth: '100%', padding: 24, textAlign: 'center' }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'rgba(59,130,246,0.18)',
            color: '#60a5fa',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 12px',
          }}
        >
          <Lock size={24} />
        </div>
        <h3 style={{ margin: '0 0 6px' }}>Studio PIN Required</h3>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-2)' }}>
          Enter the Operator PIN to edit scripts or control playback.
        </p>

        <input
          className="input"
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Enter PIN"
          style={{
            width: '100%',
            textAlign: 'center',
            fontSize: 22,
            letterSpacing: '0.3em',
            marginBottom: 12,
          }}
        />

        {error && (
          <div style={{ color: '#f87171', fontSize: 12, marginBottom: 12 }}>{error}</div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          {onCancel && (
            <button type="button" className="btn" style={{ flex: 1 }} onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={loading || !pin}
          >
            {loading ? 'Checking...' : 'Unlock'}
          </button>
        </div>
      </form>
    </div>
  );
};
