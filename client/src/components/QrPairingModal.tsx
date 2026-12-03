import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, X, Monitor, Smartphone, Home } from 'lucide-react';
import type { NetworkInfo } from '../../../shared/types';

interface QrPairingModalProps {
  scriptId?: string;
  networkInfo: NetworkInfo | null;
  onClose: () => void;
}

export const QrPairingModal: React.FC<QrPairingModalProps> = ({
  scriptId,
  networkInfo,
  onClose,
}) => {
  const [target, setTarget] = useState<'display' | 'remote' | 'hub'>(
    scriptId ? 'display' : 'hub'
  );
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const baseUrl = networkInfo?.primaryUrl || window.location.origin;
  const fullUrl =
    target === 'hub' || !scriptId
      ? baseUrl
      : `${baseUrl}/${target}/${scriptId}`;

  useEffect(() => {
    QRCode.toDataURL(fullUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#090b10', light: '#ffffff' },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [fullUrl]);

  const handleCopy = () => {
    navigator.clipboard.writeText(fullUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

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
        style={{ width: 420, maxWidth: '100%', padding: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>Pair iPad or LAN Device</h3>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {scriptId && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            <button
              className={`btn btn-sm ${target === 'display' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => setTarget('display')}
            >
              <Monitor size={14} /> Prompter Display
            </button>
            <button
              className={`btn btn-sm ${target === 'remote' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => setTarget('remote')}
            >
              <Smartphone size={14} /> Handheld Remote
            </button>
            <button
              className={`btn btn-sm ${target === 'hub' ? 'btn-primary' : ''}`}
              onClick={() => setTarget('hub')}
              title="Studio Hub"
            >
              <Home size={14} />
            </button>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            background: '#fff',
            borderRadius: 12,
            padding: 16,
            marginBottom: 16,
          }}
        >
          {qrUrl ? (
            <img src={qrUrl} alt="QR Code" style={{ width: 220, height: 220 }} />
          ) : (
            <div style={{ width: 220, height: 220 }} />
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input className="input" readOnly value={fullUrl} style={{ flex: 1, fontSize: 12 }} />
          <button className="btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>
          Scan with your iPad camera while connected to the same studio Wi-Fi network.
          {networkInfo && networkInfo.addresses.length > 1 && (
            <>
              <br />
              Other LAN IPs: {networkInfo.addresses.slice(1).join(', ')}
            </>
          )}
        </p>
      </div>
    </div>
  );
};
