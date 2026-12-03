import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Upload,
  Monitor,
  Smartphone,
  Sliders,
  QrCode,
  Trash2,
  ListVideo,
  FileText,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Rundown, ScriptSummary } from '../../../shared/types';
import { api } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { QrPairingModal } from '../components/QrPairingModal';
import { PinModal } from '../components/PinModal';

export const HubPage: React.FC = () => {
  const navigate = useNavigate();
  const { socket, connected, devices, networkInfo, pinRequired, setPinRequired, submitPin } =
    useStudio();

  const [scripts, setScripts] = useState<ScriptSummary[]>([]);
  const [rundowns, setRundowns] = useState<Rundown[]>([]);
  const [showQr, setShowQr] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async () => {
    try {
      const [s, r] = await Promise.all([api.listScripts(), api.listRundowns()]);
      setScripts(s);
      setRundowns(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load library');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    socket.on('scripts:listChanged', loadData);
    socket.on('rundowns:listChanged', loadData);
    return () => {
      socket.off('scripts:listChanged', loadData);
      socket.off('rundowns:listChanged', loadData);
    };
  }, [socket]);

  const handleCreateScript = async () => {
    const title = window.prompt('New script title:', 'New Broadcast Script');
    if (!title?.trim()) return;
    try {
      const created = await api.createScript(title.trim());
      navigate(`/operator/${created.id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'PIN_REQUIRED') {
        setPinRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to create script');
      }
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError('');
    try {
      const imported = await api.importScript(file);
      navigate(`/operator/${imported.id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'PIN_REQUIRED') {
        setPinRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Import failed');
      }
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteScript = async (id: string, title: string) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    try {
      await api.deleteScript(id);
      loadData();
    } catch (err) {
      if (err instanceof Error && err.message === 'PIN_REQUIRED') {
        setPinRequired(true);
      }
    }
  };

  const handleCreateRundown = async () => {
    const title = window.prompt('New rundown / show playlist title:', 'Evening Show Rundown');
    if (!title?.trim()) return;
    try {
      await api.createRundown(title.trim(), scripts.slice(0, 1).map((s) => s.id));
      loadData();
    } catch (err) {
      if (err instanceof Error && err.message === 'PIN_REQUIRED') {
        setPinRequired(true);
      }
    }
  };

  return (
    <div style={{ minHeight: '100%', padding: '24px 28px', maxWidth: 1200, margin: '0 auto' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, letterSpacing: '-0.02em' }}>
            Studio Teleprompter
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, fontSize: 13, color: 'var(--text-2)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {connected ? <Wifi size={14} color="#22c55e" /> : <WifiOff size={14} color="#ef4444" />}
              {connected ? 'Server Connected' : 'Reconnecting...'}
            </span>
            {networkInfo && (
              <span>
                LAN: <strong style={{ color: 'var(--text-1)' }}>{networkInfo.primaryUrl}</strong>
              </span>
            )}
            <span>{devices.length} active device{devices.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="btn" onClick={() => setShowQr(true)}>
            <QrCode size={15} /> Pair iPad / QR
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.docx,.pdf,.rtf"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
          <button
            className="btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            <Upload size={15} /> {importing ? 'Importing...' : 'Import Script'}
          </button>
          <button className="btn btn-primary" onClick={handleCreateScript}>
            <Plus size={15} /> New Script
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '10px 14px',
            marginBottom: 16,
            borderRadius: 8,
            background: 'rgba(239,68,68,0.16)',
            border: '1px solid rgba(239,68,68,0.4)',
            color: '#fca5a5',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {/* Main Grid: Scripts & Rundowns */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 20,
        }}
      >
        {/* Scripts Column */}
        <div className="panel" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={17} color="#60a5fa" /> Script Library ({scripts.length})
            </h2>
          </div>

          {scripts.length === 0 ? (
            <p style={{ color: 'var(--text-2)', fontSize: 13 }}>
              No scripts yet. Create a new script or import a .docx, .txt, .md, .pdf, or .rtf file.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {scripts.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: 'var(--bg-0)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{s.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 3 }}>
                        {s.wordCount} spoken words · {s.cueCount} cue{s.cueCount === 1 ? '' : 's'}
                      </div>
                    </div>
                    <button
                      className="btn btn-icon btn-danger"
                      onClick={() => handleDeleteScript(s.id, s.title)}
                      title="Delete script"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/operator/${s.id}`)}
                    >
                      <Sliders size={14} /> Operator
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => navigate(`/display/${s.id}`)}
                    >
                      <Monitor size={14} /> Prompter Display
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => navigate(`/remote/${s.id}`)}
                    >
                      <Smartphone size={14} /> Handheld Remote
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rundowns Column */}
        <div className="panel" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ListVideo size={17} color="#facc15" /> Show Rundowns ({rundowns.length})
            </h2>
            <button className="btn btn-sm" onClick={handleCreateRundown}>
              <Plus size={14} /> New Rundown
            </button>
          </div>

          {rundowns.length === 0 ? (
            <p style={{ color: 'var(--text-2)', fontSize: 13 }}>
              Chain multiple scripts into a Show Rundown to advance segments across all connected iPads.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {rundowns.map((r) => {
                const firstId = r.scriptIds[0] || scripts[0]?.id;
                return (
                  <div
                    key={r.id}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: 'var(--bg-0)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{r.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 3 }}>
                      {r.scriptIds.length} segment{r.scriptIds.length === 1 ? '' : 's'}
                    </div>
                    {firstId && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => navigate(`/operator/${firstId}?rundown=${r.id}`)}
                        >
                          <Sliders size={14} /> Open in Operator
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() => navigate(`/remote/${firstId}?rundown=${r.id}`)}
                        >
                          <Smartphone size={14} /> Remote
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showQr && <QrPairingModal networkInfo={networkInfo} onClose={() => setShowQr(false)} />}
      {pinRequired && (
        <PinModal onSubmit={submitPin} onCancel={() => setPinRequired(false)} />
      )}
    </div>
  );
};
