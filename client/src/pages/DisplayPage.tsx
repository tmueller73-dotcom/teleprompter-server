import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  Unlock,
  Maximize,
  Minimize,
  Home,
  WifiOff,
} from 'lucide-react';
import type { PlaybackState, ScriptDocument } from '../../../shared/types';
import { api } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { useWakeLock } from '../hooks/useWakeLock';
import { PrompterCanvas } from '../components/PrompterCanvas';

export const DisplayPage: React.FC = () => {
  const { scriptId } = useParams<{ scriptId: string }>();
  const navigate = useNavigate();
  const { socket, connected, serverTimeOffset, settings } = useStudio();

  const [script, setScript] = useState<ScriptDocument | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [jumpCueSignal, setJumpCueSignal] = useState<{ cueId: string; seq: number } | null>(null);

  // Per-device mirror & touch-lock persisted locally per iPad/browser
  const [mirrorH, setMirrorH] = useState(() => localStorage.getItem('display_mirrorH') === 'true');
  const [mirrorV, setMirrorV] = useState(() => localStorage.getItem('display_mirrorV') === 'true');
  const [touchLocked, setTouchLocked] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hudTimerRef = useRef<number | null>(null);
  const unlockTimerRef = useRef<number | null>(null);
  const [unlockHolding, setUnlockHolding] = useState(false);

  // Keep iPad/tablet display awake
  useWakeLock(true);

  useEffect(() => {
    localStorage.setItem('display_mirrorH', String(mirrorH));
    localStorage.setItem('display_mirrorV', String(mirrorV));
    socket?.emit('device:status', { mirrorH, mirrorV, touchLocked });
  }, [mirrorH, mirrorV, touchLocked, socket]);

  // Fetch initial script
  useEffect(() => {
    if (!scriptId) return;
    api.getScript(scriptId).then(setScript).catch(() => {});
  }, [scriptId]);

  // Join Socket.IO room as Prompter Display
  useEffect(() => {
    if (!socket || !scriptId) return;

    const join = () => {
      const deviceName = /iPad|iPhone|Macintosh/.test(navigator.userAgent)
        ? 'iPad Prompter Display'
        : 'Prompter Display';
      socket.emit(
        'session:join',
        { scriptId, role: 'display', name: deviceName, mirrorH, mirrorV, touchLocked },
        (res: { ok: boolean; playback?: PlaybackState }) => {
          if (res.ok && res.playback) {
            setPlayback(res.playback);
          }
        }
      );
    };

    join();
    socket.on('connect', join);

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
    const onApplyCommand = (cmd: { mirrorH: boolean; mirrorV: boolean; touchLocked: boolean }) => {
      setMirrorH(cmd.mirrorH);
      setMirrorV(cmd.mirrorV);
      setTouchLocked(cmd.touchLocked);
    };
    const onRedirect = (payload: { toScriptId: string }) => {
      navigate(`/display/${payload.toScriptId}`, { replace: true });
    };

    socket.on('playback:state', onPlayback);
    socket.on('script:updated', onScriptUpdated);
    socket.on('playback:jumpCue', onJumpCue);
    socket.on('device:applyCommand', onApplyCommand);
    socket.on('session:redirectScript', onRedirect);

    return () => {
      socket.off('connect', join);
      socket.off('playback:state', onPlayback);
      socket.off('script:updated', onScriptUpdated);
      socket.off('playback:jumpCue', onJumpCue);
      socket.off('device:applyCommand', onApplyCommand);
      socket.off('session:redirectScript', onRedirect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, scriptId, navigate]);

  // Auto-hide HUD after 3 seconds of inactivity
  const pokeHud = () => {
    if (touchLocked) return;
    setHudVisible(true);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudVisible(false), 3200);
  };

  useEffect(() => {
    pokeHud();
    return () => {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touchLocked]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const startHoldUnlock = () => {
    setUnlockHolding(true);
    unlockTimerRef.current = window.setTimeout(() => {
      setTouchLocked(false);
      setUnlockHolding(false);
      setHudVisible(true);
    }, 1800);
  };

  const cancelHoldUnlock = () => {
    setUnlockHolding(false);
    if (unlockTimerRef.current) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
  };

  return (
    <div
      style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden', background: '#000' }}
      onMouseMove={pokeHud}
      onTouchStart={pokeHud}
    >
      <PrompterCanvas
        contentHtml={script?.contentHtml ?? '<p>Loading script...</p>'}
        wordCount={script?.wordCount ?? 100}
        playback={playback}
        displaySettings={settings.display}
        serverTimeOffset={serverTimeOffset}
        mirrorH={mirrorH}
        mirrorV={mirrorV}
        jumpCueSignal={jumpCueSignal}
      />

      {/* Disconnected Banner */}
      {!connected && (
        <div
          style={{
            position: 'fixed',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(239,68,68,0.9)',
            color: '#fff',
            padding: '6px 14px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            zIndex: 50,
          }}
        >
          <WifiOff size={15} /> Reconnecting to Studio PC...
        </div>
      )}

      {/* Touch Lock Corner Unlock Button (Hold 2s) */}
      {touchLocked ? (
        <button
          onMouseDown={startHoldUnlock}
          onMouseUp={cancelHoldUnlock}
          onMouseLeave={cancelHoldUnlock}
          onTouchStart={startHoldUnlock}
          onTouchEnd={cancelHoldUnlock}
          style={{
            position: 'fixed',
            bottom: 16,
            right: 16,
            padding: '10px 14px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.25)',
            background: unlockHolding ? 'rgba(239,68,68,0.8)' : 'rgba(0,0,0,0.55)',
            color: '#fff',
            fontSize: 12,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            zIndex: 40,
            opacity: unlockHolding ? 1 : 0.45,
          }}
        >
          <Lock size={14} /> {unlockHolding ? 'Hold to Unlock...' : 'Locked (Hold 2s)'}
        </button>
      ) : (
        /* Auto-hiding Display Controls HUD */
        <div
          style={{
            position: 'fixed',
            bottom: 18,
            right: 18,
            display: 'flex',
            gap: 8,
            padding: 8,
            borderRadius: 12,
            background: 'rgba(15, 20, 30, 0.85)',
            border: '1px solid rgba(255,255,255,0.16)',
            backdropFilter: 'blur(8px)',
            opacity: hudVisible ? 1 : 0,
            pointerEvents: hudVisible ? 'auto' : 'none',
            transition: 'opacity 0.25s',
            zIndex: 40,
          }}
        >
          <button
            className="btn btn-sm"
            onClick={() => navigate('/')}
            title="Back to Hub"
          >
            <Home size={15} />
          </button>
          <button
            className={`btn btn-sm ${mirrorH ? 'btn-active' : ''}`}
            onClick={() => setMirrorH((v) => !v)}
            title="Mirror Horizontal (Beam-Splitter Glass)"
          >
            <FlipHorizontal2 size={15} /> Mirror H
          </button>
          <button
            className={`btn btn-sm ${mirrorV ? 'btn-active' : ''}`}
            onClick={() => setMirrorV((v) => !v)}
            title="Mirror Vertical"
          >
            <FlipVertical2 size={15} /> Mirror V
          </button>
          <button
            className="btn btn-sm"
            onClick={() => setTouchLocked(true)}
            title="Lock Screen Touches"
          >
            <Unlock size={15} /> Lock
          </button>
          <button
            className="btn btn-sm"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
          </button>
        </div>
      )}
    </div>
  );
};
