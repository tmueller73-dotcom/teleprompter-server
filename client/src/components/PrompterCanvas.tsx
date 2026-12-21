import React, { useRef } from 'react';
import type { DisplaySettings, PlaybackState } from '../../../shared/types';
import { useSyncedScroll } from '../hooks/useSyncedScroll';

interface PrompterCanvasProps {
  contentHtml: string;
  wordCount: number;
  playback: PlaybackState | null;
  displaySettings: DisplaySettings;
  serverTimeOffset: number;
  mirrorH: boolean;
  mirrorV: boolean;
  /** Scale factor for compact inset preview (e.g. 0.35) */
  previewScale?: number;
  jumpCueSignal?: { cueId: string; seq: number } | null;
  onComputedSeek?: (progress: number) => void;
  onProgressChange?: (progress: number, elapsedMs: number) => void;
}

export const PrompterCanvas: React.FC<PrompterCanvasProps> = ({
  contentHtml,
  wordCount,
  playback,
  displaySettings,
  serverTimeOffset,
  mirrorH,
  mirrorV,
  previewScale = 1,
  jumpCueSignal,
  onComputedSeek,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const { countdownSec } = useSyncedScroll({
    containerRef: scrollRef,
    playback,
    wordCount,
    serverTimeOffset,
    eyeLinePercent: displaySettings.eyeLinePosition,
    jumpCueSignal,
    onComputedSeek,
  });

  const transformParts: string[] = [];
  if (mirrorH) transformParts.push('scaleX(-1)');
  if (mirrorV) transformParts.push('scaleY(-1)');
  const mirrorTransform = transformParts.length ? transformParts.join(' ') : 'none';

  const scaledFontSize = Math.max(12, Math.round(displaySettings.fontSize * previewScale));
  const showArrow =
    displaySettings.eyeLineStyle === 'arrow' || displaySettings.eyeLineStyle === 'both';
  const showBand =
    displaySettings.eyeLineStyle === 'band' || displaySettings.eyeLineStyle === 'both';

  const isLightTheme = displaySettings.theme === 'black-on-white';

  return (
    <div
      className={`prompter-theme-${displaySettings.theme}`}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        userSelect: 'none',
        containerType: 'size',
      }}
    >
      {/* Movable Eye-Line Guide */}
      {showBand && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: `${displaySettings.eyeLinePosition}%`,
            height: `${Math.round(scaledFontSize * displaySettings.lineHeight * 1.15)}px`,
            transform: 'translateY(-35%)',
            background: isLightTheme
              ? 'rgba(37, 99, 235, 0.09)'
              : 'rgba(59, 130, 246, 0.14)',
            borderTop: `1px solid ${isLightTheme ? 'rgba(37,99,235,0.28)' : 'rgba(96,165,250,0.35)'}`,
            borderBottom: `1px solid ${isLightTheme ? 'rgba(37,99,235,0.28)' : 'rgba(96,165,250,0.35)'}`,
            pointerEvents: 'none',
            zIndex: 5,
          }}
        />
      )}

      {showArrow && (
        <>
          <div
            style={{
              position: 'absolute',
              left: Math.max(4, Math.round(12 * previewScale)),
              top: `${displaySettings.eyeLinePosition}%`,
              transform: 'translateY(-50%)',
              width: 0,
              height: 0,
              borderTop: `${Math.max(6, Math.round(14 * previewScale))}px solid transparent`,
              borderBottom: `${Math.max(6, Math.round(14 * previewScale))}px solid transparent`,
              borderLeft: `${Math.max(9, Math.round(20 * previewScale))}px solid #ef4444`,
              pointerEvents: 'none',
              zIndex: 6,
            }}
          />
          <div
            style={{
              position: 'absolute',
              right: Math.max(4, Math.round(12 * previewScale)),
              top: `${displaySettings.eyeLinePosition}%`,
              transform: 'translateY(-50%)',
              width: 0,
              height: 0,
              borderTop: `${Math.max(6, Math.round(14 * previewScale))}px solid transparent`,
              borderBottom: `${Math.max(6, Math.round(14 * previewScale))}px solid transparent`,
              borderRight: `${Math.max(9, Math.round(20 * previewScale))}px solid #ef4444`,
              pointerEvents: 'none',
              zIndex: 6,
            }}
          />
        </>
      )}

      {/* 3-2-1 Countdown Overlay */}
      {countdownSec !== null && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.55)',
            zIndex: 20,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              fontSize: Math.max(42, Math.round(180 * previewScale)),
              fontWeight: 900,
              color: '#facc15',
              textShadow: '0 6px 32px rgba(0,0,0,0.8)',
              transform: mirrorTransform,
            }}
          >
            {countdownSec}
          </div>
        </div>
      )}

      {/* Scrollable Script Container */}
      <div
        ref={scrollRef}
        style={{
          width: '100%',
          height: '100%',
          overflowY: 'hidden',
          overflowX: 'hidden',
          transform: mirrorTransform,
        }}
      >
        <div
          className="prompter-content"
          style={{
            paddingTop: `max(0px, calc(${displaySettings.eyeLinePosition}cqh - 0.6em))`,
            paddingBottom: '75cqh',
            paddingLeft: `${displaySettings.marginX}%`,
            paddingRight: `${displaySettings.marginX}%`,
            fontSize: `${scaledFontSize}px`,
            lineHeight: displaySettings.lineHeight,
            fontFamily: displaySettings.fontFamily,
            textTransform: displaySettings.allCaps ? 'uppercase' : 'none',
            fontWeight: 600,
            wordBreak: 'break-word',
          }}
          dangerouslySetInnerHTML={{ __html: contentHtml }}
        />
      </div>
    </div>
  );
};
