import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Play,
  Pause,
  Rewind,
  RotateCcw,
  Timer,
  Minus,
  Plus,
  Home,
  ChevronLeft,
  ChevronRight,
  Wifi,
  WifiOff,
  Bookmark,
  GripHorizontal,
} from 'lucide-react';
import type { PlaybackState, Rundown, ScriptDocument } from '../../../shared/types';
import {
  computeCurrentProgress,
  computeElapsedMs,
  estimateRemainingSeconds,
  formatDuration,
} from '../../../shared/scriptUtils';
import { api, getStoredPin } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { useHardwareControls } from '../hooks/useHardwareControls';
import { PrompterCanvas } from '../components/PrompterCanvas';
import { PinModal } from '../components/PinModal';

export const RemotePage: React.FC = () => {
  const { scriptId } = useParams<{ scriptId: string }>();
  const [searchParams] = useSearchParams();
  const rundownId = searchParams.get('rundown');
  const navigate = useNavigate();

  const {
    socket,
    connected,
    serverTimeOffset,
    settings,
    pinRequired,
    setPinRequired,
    submitPin,
  } = useStudio();

  const [script, setScript] = useState<ScriptDocument | null>(null);
  const [rundown, setRundown] = useState<Rundown | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [jumpCueSignal, setJumpCueSignal] = useState<{ cueId: string; seq: number } | null>(null);
  const [liveProgress, setLiveProgress] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  // Jog wheel touch/pointer drag state
  const jogStartY = useRef<number | null>(null);
  const jogStartProgress = useRef<number>(0);

  useEffect(() => {
    if (!scriptId) return;
    api.getScript(scriptId).then(setScript).catch(() => {});
  }, [scriptId]);

  useEffect(() => {
    if (!rundownId) return;
    api
      .listRundowns()
      .then((list) => setRundown(list.find((r) => r.id === rundownId) ?? null))
      .catch(() => {});
  }, [rundownId]);

  // Join Socket.IO room as Handheld Remote
  const joinSession = useCallback(() => {
    if (!socket || !scriptId) return;
    const deviceName = /iPad|iPhone/.test(navigator.userAgent)
      ? 'iPad Handheld Remote'
      : 'Handheld Remote';
    socket.emit(
      'session:join',
      { scriptId, role: 'remote', name: deviceName, pin: getStoredPin() },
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
    const onRedirect = (payload: { toScriptId: string; rundownId?: string | null }) => {
      const q = payload.rundownId ? `?rundown=${payload.rundownId}` : rundownId ? `?rundown=${rundownId}` : '';
      navigate(`/remote/${payload.toScriptId}${q}`, { replace: true });
    };

    socket.on('playback:state', onPlayback);
    socket.on('script:updated', onScriptUpdated);
    socket.on('playback:jumpCue', onJumpCue);
    socket.on('session:redirectScript', onRedirect);

    return () => {
      socket.off('connect', joinSession);
      socket.off('playback:state', onPlayback);
      socket.off('script:updated', onScriptUpdated);
      socket.off('playback:jumpCue', onJumpCue);
      socket.off('session:redirectScript', onRedirect);
    };
  }, [socket, scriptId, rundownId, navigate, joinSession]);

  // Live timer readout loop
  useEffect(() => {
    if (!playback) return;
    const tick = () => {
      const now = Date.now() + serverTimeOffset;
      setLiveProgress(computeCurrentProgress(playback, script?.wordCount ?? 100, now));
      setElapsedMs(computeElapsedMs(playback, now));
    };
    tick();
    const id = window.setInterval(tick, 150);
    return () => window.clearInterval(id);
  }, [playback, script?.wordCount, serverTimeOffset]);

  const sendCommand = useCallback(
    (payload: Record<string, unknown>) => {
      if (!socket || !scriptId) return;
      socket.emit('playback:command', {
        scriptId,
        rundownId,
        pin: getStoredPin(),
        ...payload,
      });
    },
    [socket, scriptId, rundownId]
  );

  const speed = playback?.speed ?? 3.0;
  const isPlaying = playback?.isPlaying ?? false;
  const isReverse = playback?.direction === -1;

  const cues = script?.cues ?? [];
  const jumpRelativeCue = useCallback(
    (dir: 1 | -1) => {
      if (cues.length === 0) return;
      const idx = cues.findIndex((c) => c.positionHint > liveProgress + 0.02);
      let targetIdx = 0;
      if (dir === 1) {
        targetIdx = idx === -1 ? cues.length - 1 : idx;
      } else {
        const prevIdx = idx === -1 ? cues.length - 1 : Math.max(0, idx - 2);
        targetIdx = prevIdx;
      }
      sendCommand({ action: 'jumpCue', cueId: cues[targetIdx].id });
    },
    [cues, liveProgress, sendCommand]
  );

  useHardwareControls({
    enabled: !pinRequired,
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

  // Rundown segment navigation
  const rundownIndex = useMemo(() => {
    if (!rundown || !scriptId) return -1;
    return rundown.scriptIds.indexOf(scriptId);
  }, [rundown, scriptId]);

  const switchRundownSegment = (delta: 1 | -1) => {
    if (!rundown || !scriptId || rundownIndex === -1) return;
    const nextIdx = rundownIndex + delta;
    if (nextIdx < 0 || nextIdx >= rundown.scriptIds.length) return;
    const toScriptId = rundown.scriptIds[nextIdx];
    socket?.emit('rundown:switchScript', {
      fromScriptId: scriptId,
      toScriptId,
      rundownId: rundown.id,
      pin: getStoredPin(),
    });
    navigate(`/remote/${toScriptId}?rundown=${rundown.id}`, { replace: true });
  };

  // Jog Wheel handlers
  const handleJogDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    jogStartY.current = e.clientY;
    jogStartProgress.current = liveProgress;
  };

  const handleJogMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (jogStartY.current === null) return;
    const dy = e.clientY - jogStartY.current;
    // Dragging up advances forward, dragging down rewinds
    const deltaProgress = -dy / 450;
    const next = Math.min(1, Math.max(0, jogStartProgress.current + deltaProgress));
    sendCommand({ action: 'seek', progress: next });
  };

  const handleJogUp = () => {
    jogStartY.current = null;
  };

  const remainingSec = estimateRemainingSeconds(script?.wordCount ?? 0, liveProgress, speed);

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 14,
        maxWidth: 680,
        margin: '0 auto',
        userSelect: 'none',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button className="btn btn-icon" onClick={() => navigate('/')}>
            <Home size={16} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {script?.title ?? 'Loading...'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
              {connected ? <Wifi size={12} color="#22c55e" /> : <WifiOff size={12} color="#ef4444" />}
              Handheld Remote · {Math.round(liveProgress * 100)}%
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'right', fontFamily: 'monospace', fontSize: 13 }}>
          <div style={{ color: 'var(--text-1)' }}>ELAP {formatDuration(elapsedMs / 1000)}</div>
          <div style={{ color: '#60a5fa' }}>REM -{formatDuration(remainingSec)}</div>
        </div>
      </div>

      {/* Compact Live Preview */}
      <div
        className="panel"
        style={{ height: 150, overflow: 'hidden', position: 'relative' }}
      >
        <PrompterCanvas
          contentHtml={script?.contentHtml ?? ''}
          wordCount={script?.wordCount ?? 100}
          playback={playback}
          displaySettings={settings.display}
          serverTimeOffset={serverTimeOffset}
          mirrorH={false}
          mirrorV={false}
          previewScale={0.35}
          jumpCueSignal={jumpCueSignal}
        />
      </div>

      {/* Giant Play / Pause & Reverse */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
        <button
          className={`btn ${isPlaying ? 'btn-danger' : 'btn-success'}`}
          style={{ height: 82, fontSize: 22, borderRadius: 14 }}
          onClick={() => sendCommand({ action: 'toggle' })}
        >
          {isPlaying ? <Pause size={28} /> : <Play size={28} />}
          {isPlaying ? 'PAUSE' : 'PLAY'}
        </button>

        <button
          className={`btn ${isReverse ? 'btn-primary' : ''}`}
          style={{ height: 82, fontSize: 16, borderRadius: 14, flexDirection: 'column' }}
          onClick={() => sendCommand({ action: 'direction' })}
        >
          <Rewind size={24} />
          {isReverse ? 'REVERSING' : 'REVERSE'}
        </button>
      </div>

      {/* Quick Action Row: Countdown & Reset */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <button
          className="btn"
          style={{ height: 48, fontSize: 14 }}
          onClick={() => sendCommand({ action: 'countdown' })}
        >
          <Timer size={17} color="#facc15" /> 3-2-1 Countdown
        </button>
        <button
          className="btn"
          style={{ height: 48, fontSize: 14 }}
          onClick={() => sendCommand({ action: 'reset' })}
        >
          <RotateCcw size={17} /> Reset to Top
        </button>
      </div>

      {/* Speed Control */}
      <div className="panel" style={{ padding: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>SCROLL SPEED</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#60a5fa' }}>
            {speed.toFixed(1)} ({Math.round(speed * 50)} WPM)
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <button
            className="btn"
            style={{ width: 52, height: 48 }}
            onClick={() => sendCommand({ action: 'speed', speed: Math.max(0.25, speed - 0.5) })}
          >
            <Minus size={20} />
          </button>
          <input
            type="range"
            min={0.5}
            max={10}
            step={0.25}
            value={speed}
            onChange={(e) => sendCommand({ action: 'speed', speed: Number(e.target.value) })}
            style={{ flex: 1, height: 32, accentColor: '#3b82f6' }}
          />
          <button
            className="btn"
            style={{ width: 52, height: 48 }}
            onClick={() => sendCommand({ action: 'speed', speed: Math.min(12, speed + 0.5) })}
          >
            <Plus size={20} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {[1.5, 3.0, 4.5, 6.0].map((preset) => (
            <button
              key={preset}
              className={`btn btn-sm ${Math.abs(speed - preset) < 0.2 ? 'btn-active' : ''}`}
              style={{ height: 38 }}
              onClick={() => sendCommand({ action: 'speed', speed: preset })}
            >
              {preset.toFixed(1)}x
            </button>
          ))}
        </div>
      </div>

      {/* Touch Jog / Scrub Wheel */}
      <div
        className="panel"
        onPointerDown={handleJogDown}
        onPointerMove={handleJogMove}
        onPointerUp={handleJogUp}
        onPointerCancel={handleJogUp}
        style={{
          height: 92,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          touchAction: 'none',
          background: 'linear-gradient(180deg, #161d2b 0%, #101521 50%, #161d2b 100%)',
          cursor: 'ns-resize',
        }}
      >
        <GripHorizontal size={22} color="#60a5fa" />
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>
          TOUCH JOG / SCRUB PAD
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-2)' }}>
          Drag up/down smoothly to nudge script position
        </div>
      </div>

      {/* Cue Quick-Jump Buttons */}
      {cues.length > 0 && (
        <div className="panel" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Bookmark size={14} color="#60a5fa" /> JUMP TO CUE
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {cues.map((cue) => (
              <button
                key={cue.id}
                className="btn"
                style={{ minHeight: 42 }}
                onClick={() => sendCommand({ action: 'jumpCue', cueId: cue.id })}
              >
                {cue.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Rundown Next/Prev Segment */}
      {rundown && rundownIndex !== -1 && (
        <div className="panel" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button
            className="btn"
            disabled={rundownIndex <= 0}
            onClick={() => switchRundownSegment(-1)}
          >
            <ChevronLeft size={16} /> Prev Segment
          </button>
          <div style={{ fontSize: 12, textAlign: 'center', color: 'var(--text-1)' }}>
            <strong>{rundown.title}</strong>
            <div style={{ color: 'var(--text-2)' }}>
              Segment {rundownIndex + 1} / {rundown.scriptIds.length}
            </div>
          </div>
          <button
            className="btn"
            disabled={rundownIndex >= rundown.scriptIds.length - 1}
            onClick={() => switchRundownSegment(1)}
          >
            Next Segment <ChevronRight size={16} />
          </button>
        </div>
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
