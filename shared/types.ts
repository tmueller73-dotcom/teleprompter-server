export type DeviceRole = 'operator' | 'display' | 'remote';

export type PrompterTheme =
  | 'white-on-black'
  | 'yellow-on-black'
  | 'green-on-black'
  | 'black-on-white';

export type EyeLineStyle = 'arrow' | 'band' | 'both' | 'none';

export interface CueMarker {
  id: string;
  label: string;
  /** Approximate 0..1 vertical position hint based on text offset */
  positionHint: number;
}

export interface ScriptDocument {
  id: string;
  title: string;
  contentHtml: string;
  cues: CueMarker[];
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScriptSummary {
  id: string;
  title: string;
  wordCount: number;
  cueCount: number;
  updatedAt: string;
}

export interface Rundown {
  id: string;
  title: string;
  scriptIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SpeakerPreset {
  id: string;
  name: string;
  color: string;
}

export interface DisplaySettings {
  fontSize: number; // px, e.g. 56
  lineHeight: number; // e.g. 1.45
  marginX: number; // percentage 0..30
  theme: PrompterTheme;
  allCaps: boolean;
  eyeLinePosition: number; // percentage from top 15..75
  eyeLineStyle: EyeLineStyle;
  fontFamily: string;
}

export interface PlaybackState {
  scriptId: string;
  rundownId: string | null;
  isPlaying: boolean;
  /** 1 = forward, -1 = reverse */
  direction: 1 | -1;
  /** Scroll speed in normalized units (0.5 to 12, where 3.0 ≈ comfortable 150 WPM) */
  speed: number;
  /** Normalized scroll position 0..1 */
  anchorProgress: number;
  /** Server epoch ms when anchorProgress was recorded */
  anchorServerTime: number;
  /** Optional server epoch ms when 3-2-1 countdown finishes and playback begins */
  countdownUntil: number | null;
  /** Cumulative elapsed playback time in ms before current play segment */
  elapsedBaseMs: number;
  /** Server epoch ms when current play segment started (for elapsed timer) */
  elapsedStartServerTime: number | null;
}

export interface ConnectedDevice {
  socketId: string;
  name: string;
  role: DeviceRole;
  scriptId: string | null;
  mirrorH: boolean;
  mirrorV: boolean;
  touchLocked: boolean;
  connectedAt: string;
}

export interface KeyBindingMap {
  playPause: string;
  speedUp: string;
  speedDown: string;
  reverseToggle: string;
  resetTop: string;
  nextCue: string;
  prevCue: string;
  countdown: string;
  nudgeForward: string;
  nudgeBackward: string;
}

export interface AppSettings {
  display: DisplaySettings;
  speakers: SpeakerPreset[];
  pinEnabled: boolean;
  /** Plain 4-digit PIN stored locally on PC (never sent to unauthenticated clients) */
  pinCode: string;
  keyBindings: KeyBindingMap;
}

export interface PublicAppSettings {
  display: DisplaySettings;
  speakers: SpeakerPreset[];
  pinEnabled: boolean;
  keyBindings: KeyBindingMap;
}

export interface NetworkInfo {
  port: number;
  addresses: string[];
  primaryUrl: string;
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  fontSize: 64,
  lineHeight: 1.45,
  marginX: 8,
  theme: 'white-on-black',
  allCaps: false,
  eyeLinePosition: 32,
  eyeLineStyle: 'both',
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
};

export const DEFAULT_SPEAKERS: SpeakerPreset[] = [
  { id: 'anchor-1', name: 'ANCHOR 1', color: '#facc15' },
  { id: 'anchor-2', name: 'ANCHOR 2', color: '#22d3ee' },
  { id: 'guest', name: 'GUEST', color: '#4ade80' },
  { id: 'reporter', name: 'REPORTER', color: '#f472b6' },
];

export const DEFAULT_KEY_BINDINGS: KeyBindingMap = {
  playPause: 'Space',
  speedUp: 'ArrowUp',
  speedDown: 'ArrowDown',
  reverseToggle: 'KeyR',
  resetTop: 'Home',
  nextCue: 'PageDown',
  prevCue: 'PageUp',
  countdown: 'KeyC',
  nudgeForward: 'ArrowRight',
  nudgeBackward: 'ArrowLeft',
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  display: DEFAULT_DISPLAY_SETTINGS,
  speakers: DEFAULT_SPEAKERS,
  pinEnabled: false,
  pinCode: '1234',
  keyBindings: DEFAULT_KEY_BINDINGS,
};
