/**
 * Read-aloud (S53): a speaker button next to a line reads exactly the words
 * on screen, for children who cannot read yet.
 *
 * - Off until a grown-up turns it on, in the Grown-ups corner
 *   (ui/readAloudWire.ts adds the row): each player's own choice, kept on
 *   this tablet in "cr-clone-read-aloud" (a per-player device key: never in
 *   a save code). "off" (the default), "tap" (speaker buttons) or "auto"
 *   (speaker buttons, and each tutorial and coach line is read as it
 *   shows).
 * - Only voices that run on the tablet itself: the Web Speech API's
 *   speechSynthesis with a voice whose localService is true, in the
 *   edition's language (English for Classic, Arabic for the Golden Age).
 *   Every utterance names that voice, so the browser never falls back to
 *   one that sends the words away. With no such voice every speaker button
 *   is hidden and nothing is ever spoken; the grown-ups' row says why.
 * - A button reads the words its line shows at the moment it is tapped
 *   (wordsOf: the visible text, without pictures or hidden parts), so the
 *   numbers come out as the Numbers choice shows them (١٢٣ or 123).
 * - One reading at a time: a new one stops the last; a second tap on the
 *   same button stops it. A reading stops when its line leaves the screen,
 *   when the screen changes, when a battle ends, when the tab is hidden,
 *   and never starts during a friend game's battle (the wire calls
 *   stopReading / setReadAloudBlocked).
 * - While it speaks the music is lowered (setReadAloudDuck: the wire hands
 *   it to the sound engine, which leaves Music Off and Calm sound as they
 *   are).
 * - Recorded lines later: RECORDED_LINES maps a line id to an audio file
 *   and the exact words it says, per language. It is empty: a recording is
 *   used only for a line whose on-screen words are exactly its words, and
 *   the family's own voice is only ever their choice.
 */
import { ARABIC } from "../render3d/theme";
import { tr } from "./i18n";
import { icon } from "./icons";
import { getPrefs } from "./prefs";

// ---- The choice ------------------------------------------------------------------

/** Off, speaker buttons, or speaker buttons and the lessons read as they show. */
export type ReadAloudMode = "off" | "tap" | "auto";
export const READ_ALOUD_MODES: readonly ReadAloudMode[] = ["off", "tap", "auto"];
/** Each player's own choice on this tablet (meta/saveKeys.ts: device, perPlayer). */
export const READ_ALOUD_KEY = "cr-clone-read-aloud";

/** Where the choice lives (localStorage; tests pass their own). */
export interface ModeStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function pageStore(): ModeStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The choice for the player playing now ("off" when unset, unreadable or unknown). */
export function readAloudMode(store: ModeStore | null = pageStore()): ReadAloudMode {
  try {
    const v = store?.getItem(READ_ALOUD_KEY);
    return (READ_ALOUD_MODES as readonly (string | null | undefined)[]).includes(v) ? (v as ReadAloudMode) : "off";
  } catch {
    return "off";
  }
}

/** Change the choice (a grown-up, in the corner). Off removes the key: an unset choice is off. */
export function setReadAloudMode(mode: ReadAloudMode, store: ModeStore | null = pageStore()): void {
  try {
    if (mode === "off") store?.removeItem(READ_ALOUD_KEY);
    else store?.setItem(READ_ALOUD_KEY, mode);
  } catch {
    // storage blocked: this page still follows the change below
  }
  if (mode === "off") stopReading();
  changed();
}

const listeners = new Set<() => void>();

/** Hear every change of the choice or of the tablet's voices; returns the unsubscribe. */
export function onReadAloud(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Something changed (the choice, the voices): every button shows or hides, then the listeners hear it. */
export function changed(): void {
  refreshButtons();
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (err) {
      console.error("read-aloud listener failed", err);
    }
  }
}

// ---- The tablet's voices -----------------------------------------------------------

/** What the game reads of a voice (SpeechSynthesisVoice). */
export interface VoiceLike {
  readonly name: string;
  readonly lang: string;
  readonly localService: boolean;
  readonly default?: boolean;
  readonly voiceURI?: string;
}

/** What the game reads of an utterance (SpeechSynthesisUtterance). */
export interface UtteranceLike {
  text: string;
  lang: string;
  voice: VoiceLike | null;
  rate: number;
  pitch: number;
  volume: number;
  onend: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

/** What the game uses of window.speechSynthesis. */
export interface SynthLike {
  speak(u: UtteranceLike): void;
  cancel(): void;
  getVoices(): readonly VoiceLike[];
  addEventListener?(type: "voiceschanged", fn: () => void): void;
  removeEventListener?(type: "voiceschanged", fn: () => void): void;
}

type UtteranceCtor = new (text?: string) => UtteranceLike;

/** The page's speech synthesis (read when needed, so a test can stub it), or null. */
export function synth(): SynthLike | null {
  try {
    const s = (globalThis as { speechSynthesis?: SynthLike }).speechSynthesis;
    return s && typeof s.speak === "function" && typeof s.getVoices === "function" ? s : null;
  } catch {
    return null;
  }
}

function utteranceCtor(): UtteranceCtor | null {
  try {
    const u = (globalThis as { SpeechSynthesisUtterance?: UtteranceCtor }).SpeechSynthesisUtterance;
    return typeof u === "function" ? u : null;
  } catch {
    return null;
  }
}

/** The edition's language: Arabic for the Golden Age, English for Classic. */
export type SpeechLang = "en" | "ar";
export function editionLang(arabic: boolean = ARABIC): SpeechLang {
  return arabic ? "ar" : "en";
}

/** True when a voice's language tag is `lang` ("ar", "ar-SA", "ar_EG", "AR"…). */
export function voiceSpeaks(voice: Pick<VoiceLike, "lang">, lang: SpeechLang): boolean {
  return new RegExp(`^${lang}(?:[-_]|$)`, "i").test(String(voice.lang ?? "").trim());
}

/** The tablet's own language tag, lower case with hyphens ("" when unknown). */
function tabletTag(): string {
  try {
    return String((typeof navigator !== "undefined" && navigator.language) || "")
      .toLowerCase()
      .replace(/_/g, "-");
  } catch {
    return "";
  }
}

/**
 * The voice to read with: one that runs on the tablet (localService true)
 * and speaks the edition's language. Never a voice that would send the
 * words away. Among several: the one matching the tablet's own language
 * tag, then the tablet's default, then the first. Null when there is none.
 */
export function pickVoice(voices: readonly VoiceLike[], lang: SpeechLang, tablet: string = tabletTag()): VoiceLike | null {
  let best: VoiceLike | null = null;
  let bestScore = -1;
  for (const v of voices) {
    if (!v || v.localService !== true || !voiceSpeaks(v, lang)) continue;
    const tag = String(v.lang).toLowerCase().replace(/_/g, "-");
    const score = (tablet && tag === tablet ? 4 : 0) + (v.default === true ? 2 : 0);
    if (score > bestScore) {
      best = v;
      bestScore = score;
    }
  }
  return best;
}

/** The tablet's voice for this edition now, or null. */
export function localVoice(lang: SpeechLang = editionLang()): VoiceLike | null {
  const s = synth();
  if (!s || !utteranceCtor()) return null;
  try {
    return pickVoice(s.getVoices() ?? [], lang);
  } catch {
    return null;
  }
}

/** The tablet can read in the edition's language without sending anything away. */
export function voiceReady(lang: SpeechLang = editionLang()): boolean {
  return localVoice(lang) !== null;
}

// ---- Recorded lines (a seam for later) -----------------------------------------------

/** A recording of one line: the file (served with the game) and the exact words it says. */
export interface RecordedLine {
  file: string;
  words: string;
}

/**
 * Recorded lines, by "<lang>:<line id>" (for example "en:tutorial.drag").
 * Empty today. A recording plays only when its words are exactly the words
 * on screen (after the same tidying wordsOf does), else the voice reads
 * them; with a recording for every piece of a reading, a button shows even
 * on a tablet with no voice.
 */
export const RECORDED_LINES: ReadonlyMap<string, RecordedLine> = new Map();

let recordings: ReadonlyMap<string, RecordedLine> = RECORDED_LINES;

/** Use other recordings (tests; or a later build's own); returns the function that puts the old ones back. */
export function useRecordings(map: ReadonlyMap<string, RecordedLine>): () => void {
  const was = recordings;
  recordings = map;
  changed();
  return () => {
    recordings = was;
    changed();
  };
}

/** The recording for this piece of a line, if its words are exactly the words shown. */
export function recordingFor(id: string | undefined, words: string, lang: SpeechLang = editionLang()): RecordedLine | null {
  if (!id) return null;
  const r = recordings.get(`${lang}:${id}`);
  return r && spokenText(r.words) === words ? r : null;
}

/** Plays a recorded file; returns the function that stops it. `done` runs once it ends or fails. */
export type FilePlayer = (file: string, volume: number, done: () => void) => () => void;

function htmlAudioPlayer(file: string, volume: number, done: () => void): () => void {
  try {
    const a = new Audio(file);
    a.volume = volume;
    a.addEventListener("ended", done, { once: true });
    a.addEventListener("error", done, { once: true });
    void a.play().catch(done);
    return () => {
      a.pause();
    };
  } catch {
    done();
    return () => undefined;
  }
}

let playFile: FilePlayer = htmlAudioPlayer;

/** Use another file player (tests); returns the function that puts the old one back. */
export function useFilePlayer(p: FilePlayer): () => void {
  const was = playFile;
  playFile = p;
  return () => {
    playFile = was;
  };
}

// ---- The words on screen ------------------------------------------------------------------

/** Invisible direction marks and joiners the screen uses (fmtNum, bidi isolates): never words. */
const MARKS = /[؜​-‏‪-‮⁦-⁩­﻿]/g;

/** A piece of text as a voice should get it: no direction marks, single spaces, trimmed. */
export function spokenText(s: string): string {
  return s.replace(MARKS, "").replace(/[\s  ]+/g, " ").trim();
}

/** Elements that start a new piece (a short pause between them). */
const BLOCKS = new Set(["P", "DIV", "LI", "UL", "OL", "SECTION", "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "FOOTER", "ARTICLE"]);
/** Never words: pictures, code and the speaker buttons themselves. */
const SKIP_TAGS = new Set(["SVG", "SCRIPT", "STYLE", "CANVAS", "IMG", "TEMPLATE"]);

interface NodeLike {
  nodeType?: number;
  tagName?: string;
  textContent: string | null;
  hidden?: boolean;
  childNodes?: ArrayLike<NodeLike>;
  children?: ArrayLike<NodeLike>;
  classList?: { contains(c: string): boolean };
  getAttribute?(k: string): string | null;
}

function skipped(n: NodeLike): boolean {
  const tag = (n.tagName ?? "").toUpperCase();
  if (SKIP_TAGS.has(tag)) return true;
  if (n.hidden === true) return true;
  if (n.getAttribute?.("aria-hidden") === "true") return true;
  if (n.classList?.contains("ra-say")) return true;
  return n.getAttribute?.("data-ra-skip") != null;
}

/**
 * The words an element shows, in pieces: each block (a paragraph, a
 * heading) and each part after a line break is its own piece, so the voice
 * pauses where the eye does. Pictures, hidden parts and speaker buttons are
 * left out; nothing is added or reworded.
 */
export function wordsOf(root: NodeLike | null | undefined): string[] {
  const out: string[] = [];
  let buf = "";
  const flush = (): void => {
    const t = spokenText(buf);
    if (t) out.push(t);
    buf = "";
  };
  const walk = (n: NodeLike): void => {
    const tag = (n.tagName ?? "").toUpperCase();
    if (n.nodeType === 3 || tag === "#TEXT") {
      buf += n.textContent ?? "";
      return;
    }
    if (n.nodeType !== undefined && n.nodeType !== 1) return;
    if (skipped(n)) return;
    if (tag === "BR") {
      flush();
      return;
    }
    const block = BLOCKS.has(tag);
    if (block) flush();
    const kids = n.childNodes ?? n.children;
    if (!kids || kids.length === 0) buf += n.textContent ?? "";
    else for (let i = 0; i < kids.length; i++) walk(kids[i]);
    if (block) flush();
  };
  if (root) walk(root);
  flush();
  return out;
}

/** What a reading is made of: elements on screen (their words) or words already on screen. */
export type ReadSource = Element | string | null | undefined;

/** The pieces of a reading, in order. */
export function piecesOf(sources: readonly ReadSource[]): string[] {
  const out: string[] = [];
  for (const s of sources) {
    if (s == null) continue;
    if (typeof s === "string") {
      const t = spokenText(s);
      if (t) out.push(t);
    } else out.push(...wordsOf(s as unknown as NodeLike));
  }
  return out;
}

// ---- Speaking ----------------------------------------------------------------------

/** Lowers the music while a reading plays (the wire hands it to the sound engine). */
export type Duck = (on: boolean) => void;
let duck: Duck = () => undefined;

/** Set what lowers the music while speaking; returns the function that takes it away. */
export function setReadAloudDuck(fn: Duck): () => void {
  duck = fn;
  return () => {
    if (duck === fn) duck = () => undefined;
  };
}

let blocked = false;

/** A friend game's battle is on: nothing reads (and a reading stops) until it is off again. */
export function setReadAloudBlocked(on: boolean): void {
  blocked = on;
  if (on) stopReading();
}

/** True while nothing may read (a friend game's battle). */
export function readAloudBlocked(): boolean {
  return blocked;
}

/** Speech pace and loudness: a little slower than a voice's own pace; Calm sound slower and softer still. */
export const SPEECH_RATE = 0.9;
export const CALM_RATE = 0.82;
export const CALM_VOLUME = 0.8;
/** A tap is never silent: the reading is at least this loud even with the main volume low. */
export const MIN_VOLUME = 0.3;
/** How often a reading checks that its line is still on screen (ms). */
export const OWNER_CHECK_MS = 300;
/** A piece that never says it ended is given up after its words' time plus this (ms). */
export const PIECE_SPARE_MS = 4000;
const MS_PER_CHAR = 110;

interface Reading {
  gen: number;
  /** How it was asked for (to ask again after a refusal). */
  opts: SayOpts;
  pieces: string[];
  ids: (string | undefined)[];
  i: number;
  owner: Element | null;
  button: HTMLElement | null;
  auto: boolean;
  /** The utterance now speaking (kept so the browser does not drop its events). */
  utter: UtteranceLike | null;
  stopFile: (() => void) | null;
  pieceTimer: ReturnType<typeof setTimeout> | null;
  ownerTimer: ReturnType<typeof setInterval> | null;
}

let current: Reading | null = null;
let gen = 0;
/** A reading the browser refused before the first tap, kept to read on that tap. */
let refused: { pieces: string[]; opts: SayOpts } | null = null;

/**
 * The child's first tap: read again a line the browser refused to speak
 * before it (only while that line is still on screen, nothing else is
 * being read, and it may still be read). True when it was read.
 */
export function retryRefused(): boolean {
  const r = refused;
  refused = null;
  if (!r || current || ownerGone(r.opts.owner ?? null)) return false;
  if (r.opts.owner && !r.opts.owner.isConnected) return false;
  return say(r.pieces, r.opts);
}

export interface SayOpts {
  /** The line's id: a recording for "<id>.<piece>" can stand in for the voice (RECORDED_LINES). */
  id?: string;
  /** The reading stops when this leaves the page. */
  owner?: Element | null;
  /** The button that started it (shown as reading). */
  button?: HTMLElement | null;
  /** Read by itself as a lesson or tip shows: only with "auto", never while muted. */
  auto?: boolean;
  /** The grown-ups' sample: reads whatever the choice (still only with the tablet's own voice). */
  sample?: boolean;
}

/** True while something is being read (from `button`, when one is given). */
export function isReading(button?: HTMLElement | null): boolean {
  return current !== null && (button === undefined || current.button === button);
}

function pageHidden(): boolean {
  try {
    return typeof document !== "undefined" && document.hidden === true;
  } catch {
    return false;
  }
}

function volumeNow(): number {
  const p = getPrefs();
  const v = Math.min(1, Math.max(MIN_VOLUME, Number.isFinite(p.master) ? p.master : 1));
  return p.calmSound ? v * CALM_VOLUME : v;
}

/** May this reading start now? (No voice and no recording is checked by `say`.) */
export function mayRead(opts: Pick<SayOpts, "auto" | "sample">, mode: ReadAloudMode = readAloudMode()): boolean {
  if (blocked || pageHidden()) return false;
  if (opts.sample) return true;
  if (mode === "off") return false;
  if (opts.auto) return mode === "auto" && !getPrefs().muted;
  return true;
}

/** The line left the page, or its sheet is closing (it slides away before it is removed). */
export function ownerGone(owner: Element | null): boolean {
  if (!owner) return false;
  if (!owner.isConnected) return true;
  try {
    // Hidden (a battle's start card goes, the coach is put away), or its sheet sliding away.
    if (owner.closest?.("[hidden]")) return true;
    const sheet = owner.closest?.(".ui-sheet");
    return !!sheet && !sheet.classList.contains("is-open");
  } catch {
    return false;
  }
}

function pieceId(id: string | undefined, i: number, n: number): string | undefined {
  if (!id) return undefined;
  return n === 1 ? id : `${id}.${i + 1}`;
}

/** Every piece has a recording that says exactly its words. */
function allRecorded(pieces: readonly string[], id: string | undefined): boolean {
  return pieces.length > 0 && pieces.every((p, i) => recordingFor(pieceId(id, i, pieces.length), p) !== null);
}

/**
 * Read `pieces` (words on screen) now: stops any reading first, so two
 * never overlap. Returns false when nothing was read (off, a friend game's
 * battle, no voice on the tablet, nothing to say).
 */
export function say(pieces: readonly string[], opts: SayOpts = {}): boolean {
  const words = pieces.map(spokenText).filter(Boolean);
  if (words.length === 0 || !mayRead(opts)) return false;
  const voice = localVoice();
  if (!voice && !allRecorded(words, opts.id)) return false;
  stopReading();
  refused = null;
  const r: Reading = {
    gen: ++gen,
    opts,
    pieces: words,
    ids: words.map((_, i) => pieceId(opts.id, i, words.length)),
    i: 0,
    owner: opts.owner ?? null,
    button: opts.button ?? null,
    auto: opts.auto === true,
    utter: null,
    stopFile: null,
    pieceTimer: null,
    ownerTimer: null,
  };
  current = r;
  markButton(r.button, true);
  try {
    duck(true);
  } catch {
    // the music stays as it is
  }
  if (r.owner) {
    r.ownerTimer = setInterval(() => {
      if (current !== r) return;
      if (ownerGone(r.owner) || pageHidden()) stopReading();
    }, OWNER_CHECK_MS);
  }
  speakPiece(r, voice);
  return current === r;
}

function speakPiece(r: Reading, voice: VoiceLike | null): void {
  if (current !== r) return;
  if (r.i >= r.pieces.length) {
    finish(r);
    return;
  }
  const text = r.pieces[r.i];
  const next = (): void => {
    if (current !== r) return;
    if (r.pieceTimer) clearTimeout(r.pieceTimer);
    r.pieceTimer = null;
    r.utter = null;
    r.stopFile = null;
    r.i++;
    speakPiece(r, localVoice());
  };
  r.pieceTimer = setTimeout(next, text.length * MS_PER_CHAR + PIECE_SPARE_MS);
  const rec = recordingFor(r.ids[r.i], text);
  if (rec) {
    let ended = false;
    r.stopFile = playFile(rec.file, volumeNow(), () => {
      if (ended) return;
      ended = true;
      next();
    });
    return;
  }
  const s = synth();
  const U = utteranceCtor();
  // The voice went away (or never was): nothing is sent anywhere, the reading ends.
  if (!s || !U || !voice || voice.localService !== true) {
    finish(r);
    return;
  }
  const u = new U(text);
  u.voice = voice;
  u.lang = voice.lang;
  const calm = getPrefs().calmSound;
  u.rate = calm ? CALM_RATE : SPEECH_RATE;
  u.pitch = 1;
  u.volume = volumeNow();
  u.onend = () => next();
  u.onerror = (ev) => {
    // The browser will not speak before the child's first tap (a lesson read by itself as the page opened):
    // keep the line, and read it again on that tap (retryRefused).
    if ((ev as { error?: string } | null)?.error === "not-allowed" && current === r) {
      refused = { pieces: r.pieces.slice(r.i), opts: r.opts };
      finish(r);
      return;
    }
    next();
  };
  r.utter = u;
  try {
    s.speak(u);
  } catch {
    finish(r);
  }
}

function finish(r: Reading): void {
  if (current !== r) return;
  current = null;
  clearReading(r);
}

function clearReading(r: Reading): void {
  if (r.pieceTimer) clearTimeout(r.pieceTimer);
  if (r.ownerTimer) clearInterval(r.ownerTimer);
  r.pieceTimer = null;
  r.ownerTimer = null;
  r.utter = null;
  if (r.stopFile) {
    try {
      r.stopFile();
    } catch {
      // already stopped
    }
    r.stopFile = null;
  }
  markButton(r.button, false);
  try {
    duck(false);
  } catch {
    // the music stays as it is
  }
}

/** Stop the reading now (the step changed, the screen closed, a battle ended). Safe to call any time. */
export function stopReading(): void {
  const r = current;
  current = null;
  gen++;
  if (r) {
    try {
      synth()?.cancel();
    } catch {
      // nothing was speaking
    }
    clearReading(r);
  }
}

/** Stop only an automatic reading (a lesson moved on); a reading the child asked for goes on. */
export function stopAutoReading(): void {
  if (current?.auto) stopReading();
}

/**
 * Read a tutorial or coach line by itself as it shows (only with "auto"):
 * the words `sources` show now. A line already being read by itself is
 * replaced; one the child tapped is left to finish.
 */
export function autoRead(id: string, sources: readonly ReadSource[], owner?: Element | null): boolean {
  if (readAloudMode() !== "auto") return false;
  if (current && !current.auto) return false;
  return say(piecesOf(sources), { id, owner: owner ?? null, auto: true });
}

/**
 * A place whose line changes as the child plays (the coach's bubble): when
 * its words change, the old reading stops (a reading the child asked for
 * too: that line is gone) and, with Auto, the new words are read.
 */
export class LineVoice {
  private key = "";
  constructor(private readonly id: string) {}

  /** The line now shows words named `key` (read from `sources` if Auto reads them). */
  shown(key: string, sources: () => readonly ReadSource[], owner?: Element | null): boolean {
    if (key === this.key) return false;
    this.key = key;
    stopReading();
    return autoRead(this.id, sources(), owner);
  }

  /** Forget the last line (the place was taken down). */
  reset(): void {
    this.key = "";
  }
}

// ---- Speaker buttons -------------------------------------------------------------------

/** The class every speaker button has (CSS, and refreshButtons finds them by it). */
export const SPEAKER_CLASS = "ra-say";

/** The button's words for a screen reader: "Read aloud" / «اقرأ لي». */
export const SPEAKER_LABEL = ["Read aloud", "اقرأ لي"] as const;

/** Buttons show only when the choice is on and the tablet can read (or every piece is recorded). */
export function buttonsShown(mode: ReadAloudMode = readAloudMode()): boolean {
  return mode !== "off" && voiceReady();
}

function markButton(b: HTMLElement | null, on: boolean): void {
  if (!b) return;
  b.setAttribute("aria-pressed", String(on));
  if (on) b.dataset.reading = "1";
  else delete b.dataset.reading;
}

function buttonVisible(b: HTMLElement): boolean {
  if (b.dataset.raSample === "1") return voiceReady();
  return buttonsShown() || b.dataset.raRecorded === "1";
}

/** Show or hide every speaker button on the page (the choice or the voices changed). */
export function refreshButtons(): void {
  if (typeof document === "undefined") return;
  try {
    document.querySelectorAll<HTMLElement>(`.${SPEAKER_CLASS}`).forEach((b) => {
      b.hidden = !buttonVisible(b);
    });
  } catch {
    // no page
  }
}

export interface SpeakerOpts {
  /** The line's id (for recordings later), e.g. "tutorial.coach". */
  id: string;
  /** What to read, looked up at the tap: the line's elements (their words now). */
  read: () => readonly ReadSource[];
  /** Extra class for where it sits. */
  className?: string;
  /** The grown-ups' sample in the corner: shown whenever the tablet has a voice. */
  sample?: boolean;
  /** Recorded words for every piece (a later build): shown even with no voice. */
  recorded?: boolean;
}

/**
 * A speaker button for a line, or null while read-aloud is off for this
 * player (so screens look exactly as before). Hidden while the tablet has
 * no voice for the edition. A tap reads the line; a second tap stops it.
 */
export function speakerButton(o: SpeakerOpts): HTMLButtonElement | null {
  if (!o.sample && readAloudMode() === "off") return null;
  const b = document.createElement("button");
  b.type = "button";
  b.className = o.className ? `${SPEAKER_CLASS} ${o.className}` : SPEAKER_CLASS;
  b.dataset.raLine = o.id;
  if (o.sample) b.dataset.raSample = "1";
  if (o.recorded) b.dataset.raRecorded = "1";
  b.setAttribute("aria-label", tr(...SPEAKER_LABEL));
  b.setAttribute("aria-pressed", "false");
  b.innerHTML = icon("sound");
  b.hidden = !buttonVisible(b);
  // Its own tap only: never the screen's "tap to go on" behind it.
  const keep = (ev: Event): void => ev.stopPropagation();
  b.addEventListener("pointerdown", keep);
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (isReading(b)) {
      stopReading();
      return;
    }
    say(piecesOf(o.read()), { id: o.id, owner: b, button: b, sample: o.sample });
  });
  return b;
}
