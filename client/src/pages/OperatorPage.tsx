import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Play,
  Pause,
  Rewind,
  RotateCcw,
  Timer,
  Home,
  QrCode,
  Monitor,
  Smartphone,
  Keyboard,
  Lock,
  Unlock,
  Upload,
  Download,
  Plus,
  FlipHorizontal2,
  FlipVertical2,
  Eye,
  EyeOff,
  Bookmark,
  ChevronUp,
  ChevronDown,
  Users,
  FileText,
  ListVideo,
  Trash2,
} from 'lucide-react';
import type {
  EyeLineStyle,
  KeyBindingMap,
  PlaybackState,
  PrompterTheme,
  Rundown,
  ScriptDocument,
  ScriptSummary,
} from '../../../shared/types';
import {
  computeCurrentProgress,
  computeElapsedMs,
  estimateRemainingSeconds,
  formatDuration,
} from '../../../shared/scriptUtils';
import { api, getStoredPin, setStoredPin } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { useHardwareControls } from '../hooks/useHardwareControls';
import { ScriptEditor } from '../components/ScriptEditor';
import { PrompterCanvas } from '../components/PrompterCanvas';
import { QrPairingModal } from '../components/QrPairingModal';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { PinModal } from '../components/PinModal';

export const OperatorPage: React.FC = () => {
  const { scriptId } = useParams<{ scriptId: string }>();
  const [searchParams] = useSearchParams();
  const activeRundownId = searchParams.get('rundown');
  const navigate = useNavigate();

  const {
    socket,
    connected,
    serverTimeOffset,
    devices,
    settings,
    networkInfo,
    pinRequired,
    setPinRequired,
    submitPin,
    updateDisplaySettings,
    refreshSettings,
  } = useStudio();

  const [scripts, setScripts] = useState<ScriptSummary[]>([]);
  const [rundowns, setRundowns] = useState<Rundown[]>([]);
  const [script, setScript] = useState<ScriptDocument | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [liveProgress, setLiveProgress] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [jumpCueSignal, setJumpCueSignal] = useState<{ cueId: string; seq: number } | null>(null);

  // Inset mirror preview controls
  const [showInsetPreview, setShowInsetPreview] = useState(true);
  const [insetMirrorH, setInsetMirrorH] = useState(true);
  const [insetMirrorV, setInsetMirrorV] = useState(false);

  // Sidebar tab
  const [leftTab, setLeftTab] = useState<'scripts' | 'rundown'>(
    activeRundownId ? 'rundown' : 'scripts'
  );
  const [selectedRundownId, setSelectedRundownId] = useState<string | null>(activeRundownId);

  // Modals
  const [showQr, setShowQr] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [syncBadge, setSyncBadge] = useState<'saved' | 'syncing'>('saved');

  const editDebounceRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadLibrary = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([api.listScripts(), api.listRundowns()]);
      setScripts(s);
      setRundowns(r);
      if (!selectedRundownId && r.length > 0) {
        setSelectedRundownId(r[0].id);
      }
    } catch {
      // ignore
    }
  }, [selectedRundownId]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    if (!scriptId) return;
    api.getScript(scriptId).then(setScript).catch(() => {});
  }, [scriptId]);

  // Join Socket.IO room as Operator
  const joinSession = useCallback(() => {
    if (!socket || !scriptId) return;
    socket.emit(
      'session:join',
      { scriptId, role: 'operator', name: 'Operator PC', pin: getStoredPin() },
      (res: { ok: boolean; error?: string; playback?: PlaybackState }) => {
        if (!res.ok && res.error === 'PIN_REQUIRED') {
          setPinRequired(true);
        } else if (res.ok && res.playback) {
          setPlayback(res.playback);
        }
      }
    );
  }, [socket, scriptId, setPinRequired]);

  useEffect(() => {
    if (!socket || !scriptId) return;
    joinSession();
    socket.on('connect', joinSession);

    const onPlayback = (state: PlaybackState) => {
      if (state.scriptId === scriptId) setPlayback(state);
    };
    const onScriptUpdated = (updated: ScriptDocument) => {
      if (updated.id === scriptId) setScript(updated);
    };
    const onJumpCue = (payload: { scriptId: string; cueId: string }) => {
      if (payload.scriptId === scriptId) {
        setJumpCueSignal((prev) => ({ cueId: payload.cueId, seq: (prev?.seq ?? 0) + 1 }));
      }
    };

    socket.on('playback:state', onPlayback);
    socket.on('script:updated', onScriptUpdated);
    socket.on('playback:jumpCue', onJumpCue);
    socket.on('scripts:listChanged', loadLibrary);
    socket.on('rundowns:listChanged', loadLibrary);

    return () => {
      socket.off('connect', joinSession);
      socket.off('playback:state', onPlayback);
      socket.off('script:updated', onScriptUpdated);
      socket.off('playback:jumpCue', onJumpCue);
      socket.off('scripts:listChanged', loadLibrary);
      socket.off('rundowns:listChanged', loadLibrary);
    };
  }, [socket, scriptId, joinSession, loadLibrary]);

  // Update timer readouts smoothly
  useEffect(() => {
    if (!playback) return;
    const tick = () => {
      const now = Date.now() + serverTimeOffset;
      setLiveProgress(computeCurrentProgress(playback, script?.wordCount ?? 100, now));
      setElapsedMs(computeElapsedMs(playback, now));
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [playback, script?.wordCount, serverTimeOffset]);

  const sendCommand = useCallback(
    (payload: Record<string, unknown>) => {
      if (!socket || !scriptId) return;
      socket.emit('playback:command', {
        scriptId,
        rundownId: selectedRundownId,
        pin: getStoredPin(),
        ...payload,
      });
    },
    [socket, scriptId, selectedRundownId]
  );

  // Live editing broadcast (debounced 180ms)
  const handleContentChange = useCallback(
    (html: string) => {
      if (!script) return;
      setScript((prev) => (prev ? { ...prev, contentHtml: html } : prev));
      setSyncBadge('syncing');
      if (editDebounceRef.current) window.clearTimeout(editDebounceRef.current);
      editDebounceRef.current = window.setTimeout(() => {
        socket?.emit('script:liveUpdate', {
          scriptId: script.id,
          contentHtml: html,
          pin: getStoredPin(),
        });
        // Refresh cues/wordcount from server cleanly
        api.getScript(script.id).then((fresh) => {
          setScript((prev) =>
            prev
              ? { ...prev, cues: fresh.cues, wordCount: fresh.wordCount }
              : fresh
          );
          setSyncBadge('saved');
        });
      }, 180);
    },
    [script, socket]
  );

  const handleTitleBlur = async (newTitle: string) => {
    if (!script || !newTitle.trim() || newTitle.trim() === script.title) return;
    const updated = await api.updateScript(script.id, { title: newTitle.trim() });
    setScript(updated);
    loadLibrary();
  };

  const speed = playback?.speed ?? 3.0;
  const isPlaying = playback?.isPlaying ?? false;
  const isReverse = playback?.direction === -1;
  const cues = script?.cues ?? [];

  const jumpRelativeCue = useCallback(
    (dir: 1 | -1) => {
      if (cues.length === 0) return;
      const idx = cues.findIndex((c) => c.positionHint > liveProgress + 0.02);
      const targetIdx =
        dir === 1
          ? idx === -1
            ? cues.length - 1
            : idx
          : idx === -1
            ? cues.length - 1
            : Math.max(0, idx - 2);
      sendCommand({ action: 'jumpCue', cueId: cues[targetIdx].id });
    },
    [cues, liveProgress, sendCommand]
  );

  useHardwareControls({
    enabled: !pinRequired && !showShortcuts,
    keyBindings: settings.keyBindings,
    actions: {
      onPlayPause: () => sendCommand({ action: 'toggle' }),
      onSpeedUp: () => sendCommand({ action: 'speed', speed: Math.min(12, speed + 0.5) }),
      onSpeedDown: () => sendCommand({ action: 'speed', speed: Math.max(0.25, speed - 0.5) }),
      onReverseToggle: () => sendCommand({ action: 'direction' }),
      onResetTop: () => sendCommand({ action: 'reset' }),
      onNextCue: () => jumpRelativeCue(1),
      onPrevCue: () => jumpRelativeCue(-1),
      onCountdown: () => sendCommand({ action: 'countdown' }),
      onNudgeForward: () => sendCommand({ action: 'nudge', delta: 0.03 }),
      onNudgeBackward: () => sendCommand({ action: 'nudge', delta: -0.03 }),
    },
  });

  // Switch script & optionally redirect all connected displays/remotes
  const switchScriptAllDevices = (toScriptId: string, pushToAll: boolean) => {
    if (pushToAll && scriptId && socket) {
      socket.emit('rundown:switchScript', {
        fromScriptId: scriptId,
        toScriptId,
        rundownId: selectedRundownId ?? undefined,
        pin: getStoredPin(),
      });
    }
    const q = selectedRundownId ? `?rundown=${selectedRundownId}` : '';
    navigate(`/operator/${toScriptId}${q}`);
  };

  // Rundown editing helpers
  const activeRundown = rundowns.find((r) => r.id === selectedRundownId) ?? null;

  const updateRundownIds = async (nextIds: string[]) => {
    if (!activeRundown) return;
    await api.updateRundown(activeRundown.id, { scriptIds: nextIds });
    loadLibrary();
  };

  const handleTogglePinLock = async () => {
    if (settings.pinEnabled) {
      if (!window.confirm('Disable Studio PIN lock?')) return;
      await api.updateSettings({ pinEnabled: false });
      refreshSettings();
    } else {
      const code = window.prompt('Set a 4-digit Studio PIN to protect editing & remote controls:', '1234');
      if (!code?.trim()) return;
      setStoredPin(code.trim());
      await api.updateSettings({ pinEnabled: true, pinCode: code.trim() });
      refreshSettings();
    }
  };

  const handleSaveKeyBindings = async (next: KeyBindingMap) => {
    await api.updateSettings({ keyBindings: next });
    refreshSettings();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const doc = await api.importScript(file);
      loadLibrary();
      navigate(`/operator/${doc.id}`);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Import failed');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreateScript = async () => {
    const title = window.prompt('New script title:', 'Untitled Segment');
    if (!title?.trim()) return;
    const doc = await api.createScript(title.trim());
    loadLibrary();
    navigate(`/operator/${doc.id}`);
  };

  const remainingSec = estimateRemainingSeconds(script?.wordCount ?? 0, liveProgress, speed);
  const roomDevices = devices.filter((d) => d.scriptId === scriptId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {/* TOP HEADER BAR */}
      <header
        style={{
          height: 54,
          padding: '0 14px',
          background: 'var(--bg-1)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button className="btn btn-icon" onClick={() => navigate('/')} title="Studio Hub">
            <Home size={16} />
          </button>
          <input
            className="input"
            key={script?.id}
            defaultValue={script?.title ?? ''}
            onBlur={(e) => handleTitleBlur(e.target.value)}
            style={{
              fontWeight: 700,
              fontSize: 15,
              width: 260,
              maxWidth: '30vw',
              background: 'transparent',
              borderColor: 'transparent',
            }}
          />
          <span
            className="badge"
            style={{
              background: connected
                ? syncBadge === 'saved'
                  ? 'rgba(34,197,94,0.16)'
                  : 'rgba(245,158,11,0.2)'
                : 'rgba(239,68,68,0.2)',
              color: connected
                ? syncBadge === 'saved'
                  ? '#4ade80'
                  : '#fbbf24'
                : '#f87171',
            }}
          >
            {!connected ? 'OFFLINE' : syncBadge === 'saved' ? 'LIVE SYNCED' : 'SYNCING...'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="btn btn-sm"
            onClick={() => window.open(`/display/${scriptId}`, '_blank')}
            title="Open Prompter Display Window (drag to second monitor)"
          >
            <Monitor size={14} /> Open Display
          </button>
          <button
            className="btn btn-sm"
            onClick={() => window.open(`/remote/${scriptId}`, '_blank')}
            title="Open Handheld Remote View"
          >
            <Smartphone size={14} /> Remote
          </button>
          <button className="btn btn-sm btn-primary" onClick={() => setShowQr(true)}>
            <QrCode size={14} /> Pair iPad
          </button>
          <button
            className="btn btn-icon"
            onClick={() => setShowShortcuts(true)}
            title="Keyboard, Foot Pedal & Gamepad Controls"
          >
            <Keyboard size={15} />
          </button>
          <button
            className={`btn btn-icon ${settings.pinEnabled ? 'btn-active' : ''}`}
            onClick={handleTogglePinLock}
            title={settings.pinEnabled ? 'Studio PIN Lock Enabled (Click to disable)' : 'Enable Studio PIN Lock'}
          >
            {settings.pinEnabled ? <Lock size={15} /> : <Unlock size={15} />}
          </button>
        </div>
      </header>

      {/* MAIN 3-COLUMN WORKSPACE */}
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '250px 1fr 360px', overflow: 'hidden' }}>
        {/* LEFT SIDEBAR: SCRIPTS & RUNDOWN */}
        <aside
          style={{
            background: 'var(--bg-1)',
            borderRight: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
            <button
              onClick={() => setLeftTab('scripts')}
              style={{
                flex: 1,
                padding: '10px 8px',
                border: 'none',
                background: leftTab === 'scripts' ? 'var(--bg-2)' : 'transparent',
                color: leftTab === 'scripts' ? '#60a5fa' : 'var(--text-2)',
                fontWeight: 700,
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <FileText size={14} /> SCRIPTS
            </button>
            <button
              onClick={() => setLeftTab('rundown')}
              style={{
                flex: 1,
                padding: '10px 8px',
                border: 'none',
                background: leftTab === 'rundown' ? 'var(--bg-2)' : 'transparent',
                color: leftTab === 'rundown' ? '#facc15' : 'var(--text-2)',
                fontWeight: 700,
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <ListVideo size={14} /> RUNDOWN
            </button>
          </div>

          {leftTab === 'scripts' ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div style={{ padding: 10, display: 'flex', gap: 6, borderBottom: '1px solid var(--border)' }}>
                <button className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={handleCreateScript}>
                  <Plus size={14} /> New
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.docx,.pdf,.rtf"
                  style={{ display: 'none' }}
                  onChange={handleImportFile}
                />
                <button
                  className="btn btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Import .docx, .txt, .md, .pdf, .rtf"
                >
                  <Upload size={14} /> Import
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {scripts.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => switchScriptAllDevices(s.id, true)}
                    style={{
                      padding: '9px 10px',
                      borderRadius: 8,
                      cursor: 'pointer',
                      background: s.id === scriptId ? 'rgba(59,130,246,0.18)' : 'var(--bg-0)',
                      border: `1px solid ${s.id === scriptId ? '#3b82f6' : 'var(--border)'}`,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{s.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 2 }}>
                      {s.wordCount} words · {s.cueCount} cues
                    </div>
                  </div>
                ))}
              </div>

              {/* Export Bar */}
              {scriptId && (
                <div style={{ padding: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 6 }}>
                  <a
                    href={api.getExportUrl(scriptId, 'docx')}
                    className="btn btn-sm"
                    style={{ flex: 1, textDecoration: 'none' }}
                  >
                    <Download size={13} /> .DOCX
                  </a>
                  <a
                    href={api.getExportUrl(scriptId, 'txt')}
                    className="btn btn-sm"
                    style={{ flex: 1, textDecoration: 'none' }}
                  >
                    <Download size={13} /> .TXT
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 10, gap: 10 }}>
              <select
                className="input"
                value={selectedRundownId ?? ''}
                onChange={(e) => setSelectedRundownId(e.target.value || null)}
              >
                {rundowns.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>

              {activeRundown && (
                <>
                  <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {activeRundown.scriptIds.map((sid, idx) => {
                      const info = scripts.find((s) => s.id === sid);
                      if (!info) return null;
                      return (
                        <div
                          key={`${sid}-${idx}`}
                          style={{
                            padding: 8,
                            borderRadius: 8,
                            background: sid === scriptId ? 'rgba(250,204,21,0.14)' : 'var(--bg-0)',
                            border: `1px solid ${sid === scriptId ? '#facc15' : 'var(--border)'}`,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <div
                            style={{ flex: 1, cursor: 'pointer', minWidth: 0 }}
                            onClick={() => switchScriptAllDevices(sid, true)}
                          >
                            <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {idx + 1}. {info.title}
                            </div>
                          </div>
                          <button
                            className="btn btn-icon"
                            style={{ width: 24, height: 24, padding: 2 }}
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...activeRundown.scriptIds];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              updateRundownIds(next);
                            }}
                          >
                            <ChevronUp size={13} />
                          </button>
                          <button
                            className="btn btn-icon"
                            style={{ width: 24, height: 24, padding: 2 }}
                            disabled={idx === activeRundown.scriptIds.length - 1}
                            onClick={() => {
                              const next = [...activeRundown.scriptIds];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              updateRundownIds(next);
                            }}
                          >
                            <ChevronDown size={13} />
                          </button>
                          <button
                            className="btn btn-icon btn-danger"
                            style={{ width: 24, height: 24, padding: 2 }}
                            onClick={() => {
                              const next = activeRundown.scriptIds.filter((_, i) => i !== idx);
                              updateRundownIds(next);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add script to rundown */}
                  <select
                    className="input"
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      updateRundownIds([...activeRundown.scriptIds, e.target.value]);
                    }}
                  >
                    <option value="">+ Add script to rundown...</option>
                    {scripts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
        </aside>

        {/* CENTER: LIVE RICH TEXT SCRIPT EDITOR */}
        <main style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {script ? (
            <ScriptEditor
              scriptId={script.id}
              contentHtml={script.contentHtml}
              speakers={settings.speakers}
              allCaps={settings.display.allCaps}
              onToggleAllCaps={() =>
                updateDisplaySettings({ allCaps: !settings.display.allCaps })
              }
              onChange={handleContentChange}
            />
          ) : (
            <div style={{ padding: 24, color: 'var(--text-2)' }}>Loading script...</div>
          )}
        </main>

        {/* RIGHT PANEL: INSET MIRROR PREVIEW, PLAYBACK, OPTICS & DEVICES */}
        <aside
          style={{
            background: 'var(--bg-1)',
            borderLeft: '1px solid var(--border)',
            overflowY: 'auto',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* INSET MIRRORED LIVE PREVIEW */}
          <div className="panel" style={{ overflow: 'hidden' }}>
            <div
              style={{
                padding: '7px 10px',
                background: 'var(--bg-2)',
                borderBottom: showInsetPreview ? '1px solid var(--border)' : 'none',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.05em', color: 'var(--text-1)' }}>
                INSET MIRROR PREVIEW
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  className={`btn btn-sm ${insetMirrorH ? 'btn-active' : ''}`}
                  style={{ padding: '3px 7px', fontSize: 11 }}
                  onClick={() => setInsetMirrorH((v) => !v)}
                  title="Mirror Horizontal"
                >
                  <FlipHorizontal2 size={12} /> H
                </button>
                <button
                  className={`btn btn-sm ${insetMirrorV ? 'btn-active' : ''}`}
                  style={{ padding: '3px 7px', fontSize: 11 }}
                  onClick={() => setInsetMirrorV((v) => !v)}
                  title="Mirror Vertical"
                >
                  <FlipVertical2 size={12} /> V
                </button>
                <button
                  className="btn btn-sm"
                  style={{ padding: '3px 7px' }}
                  onClick={() => setShowInsetPreview((v) => !v)}
                  title={showInsetPreview ? 'Hide Preview' : 'Show Preview'}
                >
                  {showInsetPreview ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
              </div>
            </div>

            {showInsetPreview && (
              <div style={{ height: 185, position: 'relative' }}>
                <PrompterCanvas
                  contentHtml={script?.contentHtml ?? ''}
                  wordCount={script?.wordCount ?? 100}
                  playback={playback}
                  displaySettings={settings.display}
                  serverTimeOffset={serverTimeOffset}
                  mirrorH={insetMirrorH}
                  mirrorV={insetMirrorV}
                  previewScale={0.28}
                  jumpCueSignal={jumpCueSignal}
                />
              </div>
            )}
          </div>

          {/* PLAYBACK & TIMING DECK */}
          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'monospace', fontSize: 13 }}>
              <span>ELAP: <strong>{formatDuration(elapsedMs / 1000)}</strong></span>
              <span style={{ color: '#60a5fa' }}>REM: <strong>-{formatDuration(remainingSec)}</strong></span>
              <span style={{ color: 'var(--text-2)' }}>{Math.round(liveProgress * 100)}%</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: 6 }}>
              <button
                className={`btn ${isPlaying ? 'btn-danger' : 'btn-success'}`}
                onClick={() => sendCommand({ action: 'toggle' })}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                className={`btn ${isReverse ? 'btn-primary' : ''}`}
                onClick={() => sendCommand({ action: 'direction' })}
                title="Reverse Direction"
              >
                <Rewind size={15} />
              </button>
              <button
                className="btn"
                onClick={() => sendCommand({ action: 'countdown' })}
                title="3-2-1 Countdown"
              >
                <Timer size={15} color="#facc15" />
              </button>
              <button
                className="btn"
                onClick={() => sendCommand({ action: 'reset' })}
                title="Reset to Top"
              >
                <RotateCcw size={15} />
              </button>
            </div>

            {/* Scrubber */}
            <div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.002}
                value={liveProgress}
                onChange={(e) => sendCommand({ action: 'seek', progress: Number(e.target.value) })}
                style={{ width: '100%', accentColor: '#3b82f6' }}
              />
            </div>

            {/* Speed Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-2)' }}>Speed</span>
                <strong>{speed.toFixed(1)} ({Math.round(speed * 50)} WPM)</strong>
              </div>
              <input
                type="range"
                min={0.5}
                max={10}
                step={0.25}
                value={speed}
                onChange={(e) => sendCommand({ action: 'speed', speed: Number(e.target.value) })}
                style={{ width: '100%', accentColor: '#3b82f6' }}
              />
            </div>

            {/* Cue Quick-Jump Chips */}
            {cues.length > 0 && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-2)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Bookmark size={12} color="#60a5fa" /> QUICK-JUMP CUES
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {cues.map((c) => (
                    <button
                      key={c.id}
                      className="btn btn-sm"
                      onClick={() => sendCommand({ action: 'jumpCue', cueId: c.id })}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* TYPOGRAPHY & OPTICS (SYNCED ACROSS DISPLAYS) */}
          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.05em', color: 'var(--text-2)' }}>
              DISPLAY TYPOGRAPHY & EYE-LINE
            </div>

            <div style={{ fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Font Size</span>
                <strong>{settings.display.fontSize}px</strong>
              </div>
              <input
                type="range"
                min={28}
                max={220}
                value={settings.display.fontSize}
                onChange={(e) => updateDisplaySettings({ fontSize: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Line Height</span>
                <strong>{settings.display.lineHeight.toFixed(2)}</strong>
              </div>
              <input
                type="range"
                min={1.1}
                max={2.2}
                step={0.05}
                value={settings.display.lineHeight}
                onChange={(e) => updateDisplaySettings({ lineHeight: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Side Margins</span>
                <strong>{settings.display.marginX}%</strong>
              </div>
              <input
                type="range"
                min={0}
                max={28}
                value={settings.display.marginX}
                onChange={(e) => updateDisplaySettings({ marginX: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Eye-Line Position</span>
                <strong>{settings.display.eyeLinePosition}%</strong>
              </div>
              <input
                type="range"
                min={15}
                max={70}
                value={settings.display.eyeLinePosition}
                onChange={(e) =>
                  updateDisplaySettings({ eyeLinePosition: Number(e.target.value) })
                }
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <select
                className="input"
                value={settings.display.theme}
                onChange={(e) =>
                  updateDisplaySettings({ theme: e.target.value as PrompterTheme })
                }
              >
                <option value="white-on-black">White / Black</option>
                <option value="yellow-on-black">Yellow / Black</option>
                <option value="green-on-black">Green / Black</option>
                <option value="black-on-white">Black / White</option>
              </select>

              <select
                className="input"
                value={settings.display.eyeLineStyle}
                onChange={(e) =>
                  updateDisplaySettings({ eyeLineStyle: e.target.value as EyeLineStyle })
                }
              >
                <option value="both">Arrow + Band</option>
                <option value="arrow">Arrows Only</option>
                <option value="band">Band Only</option>
                <option value="none">No Guide</option>
              </select>
            </div>
          </div>

          {/* CONNECTED DEVICES PANEL */}
          <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.05em', color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Users size={13} /> CONNECTED DEVICES ({roomDevices.length})
            </div>

            {roomDevices.map((d) => (
              <div
                key={d.socketId}
                style={{
                  padding: '7px 9px',
                  borderRadius: 8,
                  background: 'var(--bg-0)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{d.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-2)', textTransform: 'uppercase' }}>
                    {d.role}
                  </div>
                </div>

                {d.role === 'display' && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className={`btn btn-sm ${d.mirrorH ? 'btn-active' : ''}`}
                      style={{ padding: '2px 6px', fontSize: 10 }}
                      onClick={() =>
                        socket?.emit('device:remoteCommand', {
                          targetSocketId: d.socketId,
                          mirrorH: !d.mirrorH,
                          pin: getStoredPin(),
                        })
                      }
                      title="Remote Toggle Mirror H"
                    >
                      H
                    </button>
                    <button
                      className={`btn btn-sm ${d.mirrorV ? 'btn-active' : ''}`}
                      style={{ padding: '2px 6px', fontSize: 10 }}
                      onClick={() =>
                        socket?.emit('device:remoteCommand', {
                          targetSocketId: d.socketId,
                          mirrorV: !d.mirrorV,
                          pin: getStoredPin(),
                        })
                      }
                      title="Remote Toggle Mirror V"
                    >
                      V
                    </button>
                    <button
                      className={`btn btn-sm ${d.touchLocked ? 'btn-active' : ''}`}
                      style={{ padding: '2px 6px', fontSize: 10 }}
                      onClick={() =>
                        socket?.emit('device:remoteCommand', {
                          targetSocketId: d.socketId,
                          touchLocked: !d.touchLocked,
                          pin: getStoredPin(),
                        })
                      }
                      title="Remote Toggle Touch Lock"
                    >
                      {d.touchLocked ? <Lock size={11} /> : <Unlock size={11} />}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </aside>
      </div>

      {showQr && (
        <QrPairingModal
          scriptId={scriptId}
          networkInfo={networkInfo}
          onClose={() => setShowQr(false)}
        />
      )}
      {showShortcuts && (
        <ShortcutsModal
          bindings={settings.keyBindings}
          onSave={handleSaveKeyBindings}
          onClose={() => setShowShortcuts(false)}
        />
      )}
      {pinRequired && (
        <PinModal
          onSubmit={async (pin) => {
            const ok = await submitPin(pin);
            if (ok) joinSession();
            return ok;
          }}
        />
      )}
    </div>
  );
};
