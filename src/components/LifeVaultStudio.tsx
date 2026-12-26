import React, { useState } from 'react';
import {
  Calendar,
  Check,
  Clipboard,
  Copy,
  Download,
  Film,
  Link2,
  Lock,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { THEME_PALETTES } from '../services/deviceControlService';
import { geminiLiveService } from '../services/geminiLiveService';
import { roomDbService } from '../services/roomDbService';
import {
  ClipboardItem,
  EventReminder,
  GeneratedPromptResult,
  LifeNote,
  MoodEntry,
  SecurityConfig,
  StudioScriptResult,
  ThemeReactorKey,
  UserMemoryProfile,
  UserMood,
} from '../services/types';

interface LifeVaultStudioProps {
  themeKey: ThemeReactorKey;
  notes: LifeNote[];
  clipboard: ClipboardItem[];
  moods: MoodEntry[];
  events: EventReminder[];
  security: SecurityConfig;
  userMemory: UserMemoryProfile;
  vaultUnlocked: boolean;
  onRefreshData: () => void;
  onUpdateUserMemory: (next: UserMemoryProfile) => void;
  onUnlockRequest: (pinAttempt: string) => boolean;
}

type StudioTab = 'vault' | 'prompt' | 'script' | 'clipboard' | 'moods';

export const LifeVaultStudio: React.FC<LifeVaultStudioProps> = ({
  themeKey,
  notes,
  clipboard,
  moods,
  events,
  security,
  userMemory,
  vaultUnlocked,
  onRefreshData,
  onUpdateUserMemory,
  onUnlockRequest,
}) => {
  const [tab, setTab] = useState<StudioTab>('vault');
  const [newFactInput, setNewFactInput] = useState('');
  const palette = THEME_PALETTES[themeKey];

  // Vault state
  const [searchQuery, setSearchQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<LifeNote['category']>('idea');
  const [newLocked, setNewLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [backupNotice, setBackupNotice] = useState('');

  // Voice-to-Prompt state
  const [sceneInput, setSceneInput] = useState('');
  const [stylePreset, setStylePreset] = useState('Dark Cinematic Noir');
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptResult, setPromptResult] = useState<GeneratedPromptResult | null>(null);
  const [promptError, setPromptError] = useState('');

  // Script & Caption Studio state
  const [rawScriptIdea, setRawScriptIdea] = useState('');
  const [scriptFormat, setScriptFormat] = useState('YouTube Short / Reel');
  const [scriptLoading, setScriptLoading] = useState(false);
  const [scriptResult, setScriptResult] = useState<StudioScriptResult | null>(null);
  const [scriptError, setScriptError] = useState('');

  // Clipboard & Mood state
  const [clipInput, setClipInput] = useState('');
  const [clipSearch, setClipSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [moodSelect, setMoodSelect] = useState<UserMood>('calm');
  const [moodEnergy, setMoodEnergy] = useState(7);
  const [moodNote, setMoodNote] = useState('');

  // Event state
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evWish, setEvWish] = useState('');

  const filteredNotes = searchQuery.trim()
    ? roomDbService.searchWithContextLinking(searchQuery, vaultUnlocked)
    : notes.filter((n) => vaultUnlocked || !n.locked);

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    roomDbService.saveNote({
      title: newTitle.trim() || 'Quick Memory',
      content: newContent.trim(),
      category: newCategory,
      locked: newLocked,
    });
    setNewTitle('');
    setNewContent('');
    setNewLocked(false);
    onRefreshData();
  };

  const handleExportBackup = () => {
    const json = roomDbService.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sofia-roomdb-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Room DB backup exported.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = roomDbService.importBackupJson(String(reader.result || ''));
        setBackupNotice(`Restored ${res.count} records from backup.`);
        onRefreshData();
      } catch {
        setBackupNotice('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleGeneratePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sceneInput.trim()) return;
    setPromptLoading(true);
    setPromptError('');
    try {
      const res = await geminiLiveService.generateCinematicPrompt(sceneInput.trim(), stylePreset);
      setPromptResult(res);
    } catch (err) {
      setPromptError(err instanceof Error ? err.message : 'Prompt generation failed');
    } finally {
      setPromptLoading(false);
    }
  };

  const handleFormatScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawScriptIdea.trim()) return;
    setScriptLoading(true);
    setScriptError('');
    try {
      const res = await geminiLiveService.formatStudioScript(rawScriptIdea.trim(), scriptFormat);
      setScriptResult(res);
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : 'Script formatting failed');
    } finally {
      setScriptLoading(false);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleUnlockVault = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onUnlockRequest(pinInput);
    if (!ok) {
      setPinError('Incorrect PIN or Voice-Print check.');
    } else {
      setPinError('');
      setPinInput('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Sub-navigation */}
      <div className="rounded-2xl bg-[#0D111A] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            Memory Vault & Creator Studio
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Room DB persistence with Auto-Context Linking, Voice-to-Prompt, Script Studio, Clipboard, and Moods.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10">
          {(
            [
              { id: 'vault', label: 'Life Note Vault' },
              { id: 'prompt', label: 'Voice-to-Prompt' },
              { id: 'script', label: 'Script & Captions' },
              { id: 'clipboard', label: 'Smart Clipboard' },
              { id: 'moods', label: 'Mood & Events' },
            ] as Array<{ id: StudioTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: LIFE NOTE VAULT */}
      {tab === 'vault' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-5">
            <h3 className="text-base font-semibold text-slate-100">Save to Life Note Vault</h3>
            <form onSubmit={handleSaveNote} className="space-y-3">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Note title (e.g., Rainy Rooftop Song Hook)"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              />
              <textarea
                rows={4}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Write or dictate ideas, lyrics, code snippets, or personal thoughts…"
                className="w-full p-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as LifeNote['category'])}
                  className="min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-200"
                >
                  <option value="idea">Project Idea</option>
                  <option value="song">Song / Lyrics</option>
                  <option value="code">Code Snippet</option>
                  <option value="journal">Journal</option>
                  <option value="personal">Personal</option>
                </select>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newLocked}
                    onChange={(e) => setNewLocked(e.target.checked)}
                    className="accent-sky-400"
                  />
                  Lock with Voice-Print / PIN
                </label>
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl text-sm font-medium text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: palette.primaryHex }}
              >
                <Plus className="w-4 h-4" />
                Save & Auto-Link Note
              </button>
            </form>

            {/* Backup & Restore */}
            <div className="pt-4 border-t border-white/8 space-y-2.5">
              <div className="text-xs font-medium text-slate-400">Room DB Local Backup</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#07090E] border border-white/10 hover:border-white/25 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <label className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#07090E] border border-white/10 hover:border-white/25 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Restore JSON
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </label>
              </div>
              {backupNotice && <p className="text-xs text-sky-400">{backupNotice}</p>}
            </div>

            {/* Long-Term Memory Profile */}
            <div className="pt-4 border-t border-white/8 space-y-3">
              <div className="text-xs font-medium text-slate-300">Long-Term Personal Memory</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Your Name</label>
                  <input
                    type="text"
                    value={userMemory.userName}
                    onChange={(e) =>
                      onUpdateUserMemory({ ...userMemory, userName: e.target.value })
                    }
                    className="w-full min-w-0 min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Preferred Language</label>
                  <input
                    type="text"
                    value={userMemory.preferredLanguage}
                    onChange={(e) =>
                      onUpdateUserMemory({ ...userMemory, preferredLanguage: e.target.value })
                    }
                    className="w-full min-w-0 min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFactInput}
                  onChange={(e) => setNewFactInput(e.target.value)}
                  placeholder="Add fact Sofia should remember…"
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newFactInput.trim()) return;
                    onUpdateUserMemory({
                      ...userMemory,
                      facts: [newFactInput.trim(), ...userMemory.facts],
                    });
                    setNewFactInput('');
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  Save Fact
                </button>
              </div>

              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {userMemory.facts.map((fact, idx) => (
                  <div
                    key={`${fact}-${idx}`}
                    className="px-2.5 py-1.5 rounded-lg bg-[#07090E] border border-white/8 flex items-center justify-between gap-2 text-xs text-slate-300"
                  >
                    <span className="truncate">{fact}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateUserMemory({
                          ...userMemory,
                          facts: userMemory.facts.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove remembered fact"
                      className="text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder='Ask e.g. "What was that song line or project idea?"'
                  className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100 placeholder:text-slate-500"
                />
              </div>

              {!vaultUnlocked && (
                <form onSubmit={handleUnlockVault} className="flex items-center gap-2">
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={`PIN (${security.pinCode})`}
                    className="w-28 min-h-[42px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Unlock Private
                  </button>
                </form>
              )}
            </div>
            {pinError && <p className="text-xs text-rose-400">{pinError}</p>}

            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {filteredNotes.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  No matching memories found. Try another keyword or add a new note.
                </p>
              ) : (
                filteredNotes.map((note) => (
                  <div
                    key={note.id}
                    className="p-4 rounded-xl bg-[#07090E] border border-white/8 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                          {note.title}
                          {note.locked && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                        </h4>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span className="capitalize">{note.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{new Date(note.createdAt).toLocaleDateString()}</span>
                          {note.linkedNoteIds.length > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-sky-400 inline-flex items-center gap-1">
                                <Link2 className="w-3 h-3" />
                                {note.linkedNoteIds.length} auto-linked
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          roomDbService.deleteNote(note.id);
                          onRefreshData();
                        }}
                        aria-label="Delete note"
                        className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {note.content}
                    </p>

                    {note.tags.length > 0 && (
                      <div className="text-xs text-slate-500">
                        {note.tags.map((t) => `#${t}`).join(' · ')}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: VOICE-TO-PROMPT GENERATOR */}
      {tab === 'prompt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
            <h3 className="text-base font-semibold text-slate-100 mb-1">
              Voice-to-Prompt Generator
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Describe a scene in Bengali, Hindi, or English—Sofia crafts copy-ready English prompts for AI video & image generators.
            </p>
            <form onSubmit={handleGeneratePrompt} className="space-y-3">
              <textarea
                rows={5}
                value={sceneInput}
                onChange={(e) => setSceneInput(e.target.value)}
                placeholder="e.g., বৃষ্টির রাতে ঢাকার ফাঁকা রাস্তায় একটা লাল গাড়ি নিয়নের আলোয় ধীরে ধীরে এগোচ্ছে, ড্রামা লুক…"
                className="w-full p-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              />
              <select
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              >
                <option value="Dark Cinematic Noir">Dark Cinematic Noir</option>
                <option value="Anamorphic 35mm Sci-Fi">Anamorphic 35mm Sci-Fi</option>
                <option value="Moody Rainy Street Documentary">Moody Rainy Street Documentary</option>
                <option value="Ethereal Golden Hour Portrait">Ethereal Golden Hour Portrait</option>
              </select>
              <button
                type="submit"
                disabled={promptLoading || !sceneInput.trim()}
                className="w-full min-h-[44px] rounded-xl text-sm font-medium text-slate-950 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: palette.primaryHex }}
              >
                <Sparkles className="w-4 h-4" />
                {promptLoading ? 'Generating Prompts…' : 'Convert to English AI Prompts'}
              </button>
              {promptError && <p className="text-xs text-rose-400">{promptError}</p>}
            </form>
          </section>

          <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
            {!promptResult ? (
              <p className="text-sm text-slate-400 py-14 text-center">
                Enter your scene description to generate Image, Video, and Camera Direction prompts.
              </p>
            ) : (
              <>
                {[
                  { id: 'img-p', label: 'Image Generator Prompt', text: promptResult.imagePrompt },
                  { id: 'vid-p', label: 'AI Video Generator Prompt', text: promptResult.videoPrompt },
                  { id: 'cam-p', label: 'Camera & Lighting Notes', text: promptResult.cinematicCameraNotes },
                ].map((block) => (
                  <div key={block.id} className="p-4 rounded-xl bg-[#07090E] border border-white/8 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-400">{block.label}</span>
                      <button
                        type="button"
                        onClick={() => copyText(block.id, block.text)}
                        className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === block.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === block.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">{block.text}</p>
                  </div>
                ))}
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: INSTANT SCRIPT & CAPTION STUDIO */}
      {tab === 'script' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
            <h3 className="text-base font-semibold text-slate-100 mb-1">
              Instant Script & Caption Studio
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Paste or speak raw poetry, shayari, or YouTube hooks to format and generate 4 dark cinematic captions.
            </p>
            <form onSubmit={handleFormatScript} className="space-y-3">
              <textarea
                rows={5}
                value={rawScriptIdea}
                onChange={(e) => setRawScriptIdea(e.target.value)}
                placeholder="Paste raw lines, shayari, or rough script notes…"
                className="w-full p-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              />
              <select
                value={scriptFormat}
                onChange={(e) => setScriptFormat(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              >
                <option value="YouTube Short / Reel">YouTube Short / Reel</option>
                <option value="Midnight Poetry / Shayari">Midnight Poetry / Shayari</option>
                <option value="Tech Review Intro">Tech Review Intro</option>
                <option value="Cinematic Documentary Narration">Cinematic Documentary Narration</option>
              </select>
              <button
                type="submit"
                disabled={scriptLoading || !rawScriptIdea.trim()}
                className="w-full min-h-[44px] rounded-xl text-sm font-medium text-slate-950 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: palette.primaryHex }}
              >
                <Film className="w-4 h-4" />
                {scriptLoading ? 'Formatting Studio Output…' : 'Format Script & Captions'}
              </button>
              {scriptError && <p className="text-xs text-rose-400">{scriptError}</p>}
            </form>
          </section>

          <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
            {!scriptResult ? (
              <p className="text-sm text-slate-400 py-14 text-center">
                Formatted script and 4 dark cinematic caption options will appear here.
              </p>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-[#07090E] border border-white/8 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-slate-100">{scriptResult.title}</h4>
                    <button
                      type="button"
                      onClick={() => copyText('full-script', scriptResult.formattedScript)}
                      className="text-xs text-sky-400 cursor-pointer"
                    >
                      {copiedId === 'full-script' ? 'Copied' : 'Copy Script'}
                    </button>
                  </div>
                  <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {scriptResult.formattedScript}
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-400">
                    Dark Cinematic Captions
                  </h4>
                  {scriptResult.captions.map((cap, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#07090E] border border-white/8 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-slate-200">{cap}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`cap-${idx}`, cap)}
                        className="text-xs text-slate-400 hover:text-white shrink-0 cursor-pointer"
                      >
                        {copiedId === `cap-${idx}` ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: SMART CLIPBOARD MANAGER */}
      {tab === 'clipboard' && (
        <div className="rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clipboard className="w-4 h-4 text-sky-400" />
              <h3 className="text-base font-semibold text-slate-100">Smart Clipboard History</h3>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={clipSearch}
                onChange={(e) => setClipSearch(e.target.value)}
                placeholder="Filter clips…"
                className="min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const txt = await navigator.clipboard.readText();
                    if (txt.trim()) {
                      roomDbService.addClipboardItem(txt, 'System Clipboard');
                      onRefreshData();
                    }
                  } catch {
                    // manual paste fallback below
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                Import System Clipboard
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!clipInput.trim()) return;
              roomDbService.addClipboardItem(clipInput.trim(), 'Manual Entry');
              setClipInput('');
              onRefreshData();
            }}
            className="flex gap-2.5"
          >
            <input
              type="text"
              value={clipInput}
              onChange={(e) => setClipInput(e.target.value)}
              placeholder="Paste or save a link, command, or code snippet to Smart Clipboard…"
              className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl text-xs font-medium text-slate-950 cursor-pointer"
              style={{ backgroundColor: palette.primaryHex }}
            >
              Store Clip
            </button>
          </form>

          <div className="space-y-2.5">
            {clipboard
              .filter((c) => c.content.toLowerCase().includes(clipSearch.toLowerCase()))
              .sort((a, b) => Number(b.pinned) - Number(a.pinned))
              .map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-[#07090E] border border-white/8 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">
                      <span className="capitalize">{item.kind}</span> · {item.sourceLabel} ·{' '}
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                    <p className="text-sm font-mono text-slate-200 truncate mt-1">
                      {item.content}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        roomDbService.togglePinClipboard(item.id);
                        onRefreshData();
                      }}
                      className={`p-2 rounded-lg cursor-pointer ${
                        item.pinned ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(item.id, item.content)}
                      className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-slate-200 cursor-pointer"
                    >
                      {copiedId === item.id ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        roomDbService.deleteClipboardItem(item.id);
                        onRefreshData();
                      }}
                      className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 5: MOOD TIMELINE & EVENT TRACKER */}
      {tab === 'moods' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">Weekly Mood Timeline</h3>
            <div className="flex items-end gap-2 h-32 p-3 rounded-xl bg-[#07090E] border border-white/8">
              {moods.slice(-7).map((m) => (
                <div key={m.id} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <div
                    className="w-full rounded-t-md transition-all"
                    style={{
                      height: `${Math.max(18, m.energy * 10)}%`,
                      backgroundColor: palette.primaryHex,
                      opacity: 0.4 + m.energy / 16,
                    }}
                    title={`${m.mood} (${m.energy}/10): ${m.note}`}
                  />
                  <span className="text-[10px] text-slate-400 capitalize truncate max-w-full">
                    {m.mood}
                  </span>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                roomDbService.logMood(moodSelect, moodEnergy, moodNote || 'Manual mood check-in');
                setMoodNote('');
                onRefreshData();
              }}
              className="space-y-3 pt-2"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={moodSelect}
                  onChange={(e) => setMoodSelect(e.target.value as UserMood)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                >
                  <option value="calm">Calm</option>
                  <option value="happy">Happy</option>
                  <option value="playful">Playful</option>
                  <option value="tired">Tired</option>
                  <option value="stressed">Stressed</option>
                  <option value="angry">Frustrated</option>
                </select>
                <div className="flex items-center gap-2 px-3 rounded-xl bg-[#07090E] border border-white/10">
                  <span className="text-xs text-slate-400">Energy</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={moodEnergy}
                    onChange={(e) => setMoodEnergy(Number(e.target.value))}
                    className="flex-1 accent-sky-400"
                  />
                  <span className="text-xs font-mono tabular-nums text-slate-200">{moodEnergy}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={moodNote}
                  onChange={(e) => setMoodNote(e.target.value)}
                  placeholder="How are you feeling right now?"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl text-xs font-medium text-slate-950 cursor-pointer"
                  style={{ backgroundColor: palette.primaryHex }}
                >
                  Log Mood
                </button>
              </div>
            </form>
          </section>

          <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              <h3 className="text-base font-semibold text-slate-100">
                Event Tracker & Auto-Drafted Wishes
              </h3>
            </div>

            <div className="space-y-2.5 max-h-[240px] overflow-y-auto">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3.5 rounded-xl bg-[#07090E] border border-white/8 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-medium ${ev.completed ? 'line-through text-slate-500' : 'text-slate-100'}`}>
                      {ev.title}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-400 tabular-nums">{ev.dateIso}</span>
                      <button
                        type="button"
                        onClick={() => {
                          roomDbService.toggleEventComplete(ev.id);
                          onRefreshData();
                        }}
                        className="text-xs text-sky-400 hover:underline cursor-pointer"
                      >
                        {ev.completed ? 'Reopen' : 'Done'}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400">Draft: {ev.autoDraftWish}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!evTitle.trim() || !evDate) return;
                roomDbService.addEvent({
                  title: evTitle.trim(),
                  dateIso: evDate,
                  category: 'personal',
                  autoDraftWish:
                    evWish.trim() || `Warm wishes and best focus for ${evTitle.trim()}!`,
                });
                setEvTitle('');
                setEvDate('');
                setEvWish('');
                onRefreshData();
              }}
              className="space-y-2 pt-2 border-t border-white/8"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event or deadline title"
                  className="min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                />
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={evWish}
                  onChange={(e) => setEvWish(e.target.value)}
                  placeholder="Optional auto-drafted message…"
                  className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  Add Event
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};
