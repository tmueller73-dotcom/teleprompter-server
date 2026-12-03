import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import { Mark, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Highlighter,
  BookmarkPlus,
  MessageSquareWarning,
  UserCheck,
  CaseUpper,
  Palette,
} from 'lucide-react';
import type { SpeakerPreset } from '../../../shared/types';

// Custom TipTap Marks so studio cues, stage notes & speaker tags round-trip cleanly
const StudioCueMark = Mark.create({
  name: 'studioCue',
  addAttributes() {
    return {
      'data-cue': { default: 'true' },
      'data-cue-id': { default: null },
      class: { default: 'studio-cue' },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-cue="true"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});

const StageNoteMark = Mark.create({
  name: 'stageNote',
  addAttributes() {
    return {
      'data-stage-note': { default: 'true' },
      class: { default: 'stage-note' },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-stage-note="true"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});

const SpeakerTagMark = Mark.create({
  name: 'speakerTag',
  addAttributes() {
    return {
      'data-speaker': { default: 'true' },
      'data-speaker-name': { default: null },
      style: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-speaker="true"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});

interface ScriptEditorProps {
  scriptId: string;
  contentHtml: string;
  speakers: SpeakerPreset[];
  allCaps: boolean;
  onToggleAllCaps: () => void;
  onChange: (html: string) => void;
}

const TEXT_COLORS = ['#ffffff', '#fde047', '#22d3ee', '#4ade80', '#fb923c', '#f87171', '#c084fc'];
const HIGHLIGHT_COLORS = ['transparent', '#854d0e', '#1e40af', '#166534', '#991b1b', '#6b21a8'];

export const ScriptEditor: React.FC<ScriptEditorProps> = ({
  scriptId,
  contentHtml,
  speakers,
  allCaps,
  onToggleAllCaps,
  onChange,
}) => {
  const [showColors, setShowColors] = useState(false);
  const [showHighlights, setShowHighlights] = useState(false);
  const [showSpeakers, setShowSpeakers] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      StudioCueMark,
      StageNoteMark,
      SpeakerTagMark,
    ],
    content: contentHtml,
    onUpdate({ editor: ed }) {
      onChange(ed.getHTML());
    },
  });

  // Sync external script switches into editor without overwriting active typing
  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() !== contentHtml) {
      editor.commands.setContent(contentHtml, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptId, editor]);

  const insertCue = () => {
    if (!editor) return;
    const label = window.prompt('Cue / Bookmark label (e.g. INTRO, CAMERA 2, SEGMENT 2):');
    if (!label?.trim()) return;
    const clean = label.trim().toUpperCase();
    const id = `cue-${Date.now().toString(36)}`;
    editor
      .chain()
      .focus()
      .insertContent(
        `<p><span data-cue="true" data-cue-id="${id}" class="studio-cue">[${clean}]</span></p>`
      )
      .run();
  };

  const insertStageNote = () => {
    if (!editor) return;
    const note = window.prompt('Production / Stage note (e.g. PAUSE 2s, GRAPHIC UP):');
    if (!note?.trim()) return;
    const clean = note.trim().toUpperCase();
    editor
      .chain()
      .focus()
      .insertContent(
        `<span data-stage-note="true" class="stage-note">[${clean}]</span> `
      )
      .run();
  };

  const insertSpeaker = (speaker: SpeakerPreset) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent(
        `<span data-speaker="true" data-speaker-name="${speaker.name}" style="color: ${speaker.color}; font-weight: 700;">${speaker.name}:</span> `
      )
      .run();
    setShowSpeakers(false);
  };

  if (!editor) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Rich Text & Studio Formatting Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          padding: '8px 12px',
          background: 'var(--bg-2)',
          borderBottom: '1px solid var(--border)',
          position: 'relative',
        }}
      >
        <button
          className={`btn btn-icon ${editor.isActive('bold') ? 'btn-active' : ''}`}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Bold"
        >
          <Bold size={15} />
        </button>
        <button
          className={`btn btn-icon ${editor.isActive('italic') ? 'btn-active' : ''}`}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Italic"
        >
          <Italic size={15} />
        </button>
        <button
          className={`btn btn-icon ${editor.isActive('underline') ? 'btn-active' : ''}`}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="Underline"
        >
          <UnderlineIcon size={15} />
        </button>

        {/* Text Color Picker */}
        <div style={{ position: 'relative' }}>
          <button
            className="btn btn-icon"
            onClick={() => {
              setShowColors((v) => !v);
              setShowHighlights(false);
              setShowSpeakers(false);
            }}
            title="Text Color"
          >
            <Palette size={15} />
          </button>
          {showColors && (
            <div
              className="panel"
              style={{
                position: 'absolute',
                top: 40,
                left: 0,
                padding: 8,
                display: 'flex',
                gap: 6,
                zIndex: 40,
              }}
            >
              {TEXT_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    editor.chain().focus().setColor(c).run();
                    setShowColors(false);
                  }}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: c,
                    border: '1px solid rgba(255,255,255,0.35)',
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Highlight Picker */}
        <div style={{ position: 'relative' }}>
          <button
            className={`btn btn-icon ${editor.isActive('highlight') ? 'btn-active' : ''}`}
            onClick={() => {
              setShowHighlights((v) => !v);
              setShowColors(false);
              setShowSpeakers(false);
            }}
            title="Highlight"
          >
            <Highlighter size={15} />
          </button>
          {showHighlights && (
            <div
              className="panel"
              style={{
                position: 'absolute',
                top: 40,
                left: 0,
                padding: 8,
                display: 'flex',
                gap: 6,
                zIndex: 40,
              }}
            >
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    if (c === 'transparent') {
                      editor.chain().focus().unsetHighlight().run();
                    } else {
                      editor.chain().focus().setHighlight({ color: c }).run();
                    }
                    setShowHighlights(false);
                  }}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: c === 'transparent' ? '#111' : c,
                    border: '1px solid rgba(255,255,255,0.35)',
                    color: '#fff',
                    fontSize: 10,
                  }}
                  title={c === 'transparent' ? 'Clear highlight' : c}
                >
                  {c === 'transparent' ? '×' : ''}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          className={`btn btn-sm ${allCaps ? 'btn-active' : ''}`}
          onClick={onToggleAllCaps}
          title="Toggle ALL CAPS on Prompter Display"
        >
          <CaseUpper size={15} /> CAPS
        </button>

        <div style={{ width: 1, height: 22, background: 'var(--border)', margin: '0 4px' }} />

        {/* Studio Markup Buttons */}
        <button className="btn btn-sm" onClick={insertCue} title="Insert Quick-Jump Cue / Bookmark">
          <BookmarkPlus size={14} color="#60a5fa" /> Cue Marker
        </button>

        <div style={{ position: 'relative' }}>
          <button
            className="btn btn-sm"
            onClick={() => {
              setShowSpeakers((v) => !v);
              setShowColors(false);
              setShowHighlights(false);
            }}
            title="Insert Color-Coded Speaker Tag"
          >
            <UserCheck size={14} color="#facc15" /> Speaker
          </button>
          {showSpeakers && (
            <div
              className="panel"
              style={{
                position: 'absolute',
                top: 38,
                left: 0,
                padding: 6,
                minWidth: 160,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                zIndex: 40,
              }}
            >
              {speakers.map((s) => (
                <button
                  key={s.id}
                  className="btn btn-sm"
                  style={{ justifyContent: 'flex-start', color: s.color }}
                  onClick={() => insertSpeaker(s)}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: s.color,
                    }}
                  />
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          className="btn btn-sm"
          onClick={insertStageNote}
          title="Insert Non-Read Production / Stage Note"
        >
          <MessageSquareWarning size={14} color="#fbbf24" /> Stage Note
        </button>
      </div>

      {/* Editor Body */}
      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-0)' }}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};
