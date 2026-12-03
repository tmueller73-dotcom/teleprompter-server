import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type PublicAppSettings,
  type Rundown,
  type ScriptDocument,
  type ScriptSummary,
} from '../shared/types.js';
import { countSpokenWords, extractCuesFromHtml } from '../shared/scriptUtils.js';

const SAMPLE_SCRIPT_HTML = `<p><span data-cue="true" data-cue-id="cue-intro" class="studio-cue">[INTRO]</span></p>
<p><span data-speaker="true" data-speaker-name="ANCHOR 1" style="color: #facc15; font-weight: 700;">ANCHOR 1:</span> Good evening, and welcome to the <strong>Studio Live Broadcast</strong>. Tonight we have a packed rundown covering the latest headlines, live interviews, and community updates.</p>
<p><span data-stage-note="true" class="stage-note">[PAUSE 2s — WAIT FOR LOWER THIRD GRAPHIC]</span></p>
<p><span data-cue="true" data-cue-id="cue-cam2" class="studio-cue">[CAMERA 2]</span></p>
<p><span data-speaker="true" data-speaker-name="ANCHOR 2" style="color: #22d3ee; font-weight: 700;">ANCHOR 2:</span> That is right. We are coming to you live with full multi-device teleprompter sync. You can edit any line from the Operator PC while the prompter keeps rolling smoothly on every connected iPad.</p>
<p><span data-stage-note="true" class="stage-note">[GRAPHIC UP — FULL SCREEN MAP]</span></p>
<p><span data-cue="true" data-cue-id="cue-seg2" class="studio-cue">[SEGMENT 2: WEATHER &amp; TRAFFIC]</span></p>
<p><span data-speaker="true" data-speaker-name="ANCHOR 1" style="color: #facc15; font-weight: 700;">ANCHOR 1:</span> Let us take a look at conditions across the metro area. Skies stay clear through the evening with mild temperatures, making it a great night for outdoor events downtown.</p>
<p><span data-cue="true" data-cue-id="cue-outro" class="studio-cue">[OUTRO]</span></p>
<p><span data-speaker="true" data-speaker-name="ANCHOR 2" style="color: #22d3ee; font-weight: 700;">ANCHOR 2:</span> Thank you for watching tonight. Remember you can jump directly to any bracketed cue marker from the Operator screen or Handheld Remote. Good night!</p>`;

export class Storage {
  private readonly dataDir: string;
  private readonly scriptsDir: string;
  private readonly rundownsFile: string;
  private readonly settingsFile: string;

  constructor(baseDir?: string) {
    this.dataDir = baseDir ?? path.resolve(process.cwd(), 'data');
    this.scriptsDir = path.join(this.dataDir, 'scripts');
    this.rundownsFile = path.join(this.dataDir, 'rundowns.json');
    this.settingsFile = path.join(this.dataDir, 'settings.json');
    this.ensureDirs();
    this.seedIfEmpty();
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.scriptsDir, { recursive: true });
  }

  private writeJsonAtomic(filePath: string, data: unknown): void {
    const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, filePath);
  }

  private seedIfEmpty(): void {
    const files = fs.readdirSync(this.scriptsDir).filter((f) => f.endsWith('.json'));
    if (files.length === 0) {
      const sample = this.createScript('Evening Broadcast — Sample Script', SAMPLE_SCRIPT_HTML);
      if (!fs.existsSync(this.rundownsFile)) {
        this.createRundown('Tonight\'s Show Rundown', [sample.id]);
      }
    }
    if (!fs.existsSync(this.settingsFile)) {
      this.writeJsonAtomic(this.settingsFile, DEFAULT_APP_SETTINGS);
    }
    if (!fs.existsSync(this.rundownsFile)) {
      this.writeJsonAtomic(this.rundownsFile, []);
    }
  }

  // ---------- SCRIPTS ----------

  listScripts(): ScriptSummary[] {
    const files = fs.readdirSync(this.scriptsDir).filter((f) => f.endsWith('.json'));
    const summaries: ScriptSummary[] = [];
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this.scriptsDir, file), 'utf-8');
        const doc = JSON.parse(raw) as ScriptDocument;
        summaries.push({
          id: doc.id,
          title: doc.title,
          wordCount: doc.wordCount,
          cueCount: doc.cues?.length ?? 0,
          updatedAt: doc.updatedAt,
        });
      } catch {
        // skip corrupted file
      }
    }
    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getScript(id: string): ScriptDocument | null {
    const safeId = path.basename(id);
    const filePath = path.join(this.scriptsDir, `${safeId}.json`);
    if (!fs.existsSync(filePath)) return null;
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ScriptDocument;
    } catch {
      return null;
    }
  }

  createScript(title: string, contentHtml = '<p></p>'): ScriptDocument {
    const now = new Date().toISOString();
    const doc: ScriptDocument = {
      id: crypto.randomUUID().slice(0, 8),
      title: title.trim() || 'Untitled Script',
      contentHtml,
      cues: extractCuesFromHtml(contentHtml),
      wordCount: countSpokenWords(contentHtml),
      createdAt: now,
      updatedAt: now,
    };
    this.writeJsonAtomic(path.join(this.scriptsDir, `${doc.id}.json`), doc);
    return doc;
  }

  updateScript(
    id: string,
    patch: { title?: string; contentHtml?: string }
  ): ScriptDocument | null {
    const existing = this.getScript(id);
    if (!existing) return null;
    const contentHtml = patch.contentHtml ?? existing.contentHtml;
    const updated: ScriptDocument = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      contentHtml,
      cues: extractCuesFromHtml(contentHtml),
      wordCount: countSpokenWords(contentHtml),
      updatedAt: new Date().toISOString(),
    };
    this.writeJsonAtomic(path.join(this.scriptsDir, `${updated.id}.json`), updated);
    return updated;
  }

  deleteScript(id: string): boolean {
    const safeId = path.basename(id);
    const filePath = path.join(this.scriptsDir, `${safeId}.json`);
    if (!fs.existsSync(filePath)) return false;
    fs.unlinkSync(filePath);

    // Also remove from any rundowns
    const rundowns = this.listRundowns();
    let changed = false;
    for (const r of rundowns) {
      const next = r.scriptIds.filter((sid) => sid !== safeId);
      if (next.length !== r.scriptIds.length) {
        r.scriptIds = next;
        r.updatedAt = new Date().toISOString();
        changed = true;
      }
    }
    if (changed) {
      this.writeJsonAtomic(this.rundownsFile, rundowns);
    }
    return true;
  }

  // ---------- RUNDOWNS ----------

  listRundowns(): Rundown[] {
    if (!fs.existsSync(this.rundownsFile)) return [];
    try {
      return JSON.parse(fs.readFileSync(this.rundownsFile, 'utf-8')) as Rundown[];
    } catch {
      return [];
    }
  }

  getRundown(id: string): Rundown | null {
    return this.listRundowns().find((r) => r.id === id) ?? null;
  }

  createRundown(title: string, scriptIds: string[] = []): Rundown {
    const rundowns = this.listRundowns();
    const now = new Date().toISOString();
    const rundown: Rundown = {
      id: crypto.randomUUID().slice(0, 8),
      title: title.trim() || 'New Rundown',
      scriptIds,
      createdAt: now,
      updatedAt: now,
    };
    rundowns.unshift(rundown);
    this.writeJsonAtomic(this.rundownsFile, rundowns);
    return rundown;
  }

  updateRundown(
    id: string,
    patch: { title?: string; scriptIds?: string[] }
  ): Rundown | null {
    const rundowns = this.listRundowns();
    const idx = rundowns.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const existing = rundowns[idx];
    const updated: Rundown = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      scriptIds: patch.scriptIds ?? existing.scriptIds,
      updatedAt: new Date().toISOString(),
    };
    rundowns[idx] = updated;
    this.writeJsonAtomic(this.rundownsFile, rundowns);
    return updated;
  }

  deleteRundown(id: string): boolean {
    const rundowns = this.listRundowns();
    const filtered = rundowns.filter((r) => r.id !== id);
    if (filtered.length === rundowns.length) return false;
    this.writeJsonAtomic(this.rundownsFile, filtered);
    return true;
  }

  // ---------- SETTINGS ----------

  getSettings(): AppSettings {
    if (!fs.existsSync(this.settingsFile)) {
      return { ...DEFAULT_APP_SETTINGS };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.settingsFile, 'utf-8')) as Partial<AppSettings>;
      return {
        ...DEFAULT_APP_SETTINGS,
        ...parsed,
        display: { ...DEFAULT_APP_SETTINGS.display, ...(parsed.display ?? {}) },
        keyBindings: { ...DEFAULT_APP_SETTINGS.keyBindings, ...(parsed.keyBindings ?? {}) },
        speakers: parsed.speakers ?? DEFAULT_APP_SETTINGS.speakers,
      };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  getPublicSettings(): PublicAppSettings {
    const full = this.getSettings();
    return {
      display: full.display,
      speakers: full.speakers,
      pinEnabled: full.pinEnabled,
      keyBindings: full.keyBindings,
    };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
      display: patch.display ? { ...current.display, ...patch.display } : current.display,
      keyBindings: patch.keyBindings
        ? { ...current.keyBindings, ...patch.keyBindings }
        : current.keyBindings,
      speakers: patch.speakers ?? current.speakers,
    };
    this.writeJsonAtomic(this.settingsFile, next);
    return next;
  }

  verifyPin(pin: string | undefined): boolean {
    const settings = this.getSettings();
    if (!settings.pinEnabled) return true;
    return Boolean(pin && pin === settings.pinCode);
  }
}
