/**
 * Read-aloud's wiring (S53): the Grown-ups corner row, and what stops a
 * reading or keeps one from starting. main.ts calls installReadAloud()
 * once; the speaker buttons themselves are built by each screen
 * (ui/readAloud.ts speakerButton).
 *
 * - The row "Read aloud" in the Grown-ups corner (behind the grown-up
 *   check): Off / Tap to hear / Auto for the player playing now, a sample
 *   button that reads the row's own line, and, when the tablet has no
 *   voice for the edition that runs on the tablet itself, a line saying so
 *   (and every speaker button stays hidden).
 * - A friend game's battle: nothing reads from its start to its end.
 * - A battle that ends, a screen that changes, a hidden tab or a page that
 *   goes away: the reading stops.
 * - While it reads the music is lowered (SoundEngine.speechDuck), unless
 *   the Music choice is Off (there is nothing to lower then).
 * - The tablet's voices often arrive a moment after the page opens: the
 *   buttons show once they do (voiceschanged, and a few looks after load).
 * - Some tablets let a page speak only after a tap: with Auto on, the
 *   first tap anywhere opens the voice with an empty line (no words), and
 *   a lesson the browser refused to read before it is read then.
 */
import { on } from "../app/hooks";
import { existingSoundEngine } from "../audio/sound";
import { playerCount, readRoster, type PlayerStore } from "../meta/players";
import { segmented } from "./components";
import { tr } from "./i18n";
import { icon } from "./icons";
import { getPrefs } from "./prefs";
import {
  changed,
  localVoice,
  onReadAloud,
  readAloudMode,
  retryRefused,
  setReadAloudBlocked,
  setReadAloudDuck,
  setReadAloudMode,
  speakerButton,
  stopReading,
  synth,
  voiceReady,
  type ReadAloudMode,
  type UtteranceLike,
} from "./readAloud";
import { badgeName } from "./screens/players";
import { registerGrownUpRows } from "./screens/grownUps";
import "./styles/readaloud.css";

// ---- Words ---------------------------------------------------------------------------

/** The row's words, [English, Arabic] (to the grown-ups: Arabic in the plural, as the corner's other lines). */
export const READ_ALOUD_WORDS = {
  title: ["Read aloud", "القراءة بصوت عالٍ"],
  how: [
    "The tablet's own voice reads the words. They never leave the tablet.",
    "يقرأ صوت الجهاز نفسه الكلمات، ولا تغادر الكلمات الجهاز.",
  ],
  off: ["Off", "إيقاف"],
  offBlurb: ["No speaker buttons.", "بلا أزرار سماعة."],
  tap: ["Tap to hear", "بالضغط"],
  tapBlurb: ["A speaker button beside lessons, tips and card words.", "زر سماعة بجانب الدروس والنصائح وكلمات البطاقات."],
  auto: ["Auto", "تلقائي"],
  autoBlurb: [
    "Speaker buttons, and each lesson and coach tip is read as it shows.",
    "أزرار السماعة، وتُقرأ الدروس ونصائح المدرب حين تظهر.",
  ],
  forPlayer: ["For the player playing now:", "للاعب الذي يلعب الآن:"],
  noVoice: [
    "This tablet has no English voice that works without the internet, so the speaker buttons stay hidden. You can add one in the tablet's own settings.",
    "لا يوجد على هذا الجهاز صوت عربي يعمل دون إنترنت، لذلك تبقى أزرار السماعة مخفية. يمكنكم إضافة صوت من إعدادات الجهاز.",
  ],
} as const satisfies Record<string, readonly [string, string]>;

const w = (k: keyof typeof READ_ALOUD_WORDS): string => tr(...(READ_ALOUD_WORDS[k] as readonly [string, string]));

/** The three choices, in order, with their words. */
export function modeOptions(): { value: ReadAloudMode; label: string; blurb: string }[] {
  return [
    { value: "off", label: w("off"), blurb: w("offBlurb") },
    { value: "tap", label: w("tap"), blurb: w("tapBlurb") },
    { value: "auto", label: w("auto"), blurb: w("autoBlurb") },
  ];
}

// ---- The Grown-ups corner row --------------------------------------------------------------

function pageStore(): PlayerStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The badge of the player playing now, with two players or more (null with one). */
export function activeBadge(store: PlayerStore | null = pageStore()): number | null {
  try {
    if (!store || playerCount(store) < 2) return null;
    const r = readRoster(store);
    return r?.players.find((p) => p.id === r.active)?.crest ?? null;
  } catch {
    return null;
  }
}

/** The "Read aloud" group for the Grown-ups corner. */
export function buildReadAloudGroup(store: PlayerStore | null = pageStore()): HTMLElement {
  const g = document.createElement("section");
  g.className = "v2-set-group ra-group";
  const h = document.createElement("h3");
  h.className = "v2-set-title";
  h.textContent = w("title");
  g.appendChild(h);

  const row = document.createElement("div");
  row.className = "v2-set-row v2-set-row--stack";
  row.dataset.grownUp = "readAloud";
  const label = document.createElement("span");
  label.className = "v2-set-label";
  label.innerHTML = icon("sound");
  const words = document.createElement("span");
  words.className = "v2-set-words";
  const name = document.createElement("span");
  name.textContent = w("title");
  const how = document.createElement("small");
  how.className = "v2-set-how ra-how";
  how.id = "gu-how-read-aloud";
  how.textContent = w("how");
  words.append(name, how);
  label.appendChild(words);
  // The grown-up's sample: the row's own line, in the tablet's voice (only when there is one).
  const sample = speakerButton({ id: "grownups.readAloud", read: () => [how], sample: true, className: "ra-say--sample" });
  const head = document.createElement("div");
  head.className = "ra-head";
  head.appendChild(label);
  if (sample) head.appendChild(sample);
  row.appendChild(head);

  const badge = activeBadge(store);
  if (badge !== null) {
    const who = document.createElement("p");
    who.className = "v2-set-how ra-who";
    who.textContent = `${w("forPlayer")} ${badgeName(badge)}`;
    row.appendChild(who);
  }

  row.appendChild(
    segmented<ReadAloudMode>({
      options: modeOptions(),
      value: readAloudMode(),
      ariaLabel: w("title"),
      onChange: (v) => setReadAloudMode(v),
    }),
  );

  const none = document.createElement("p");
  none.className = "ra-none";
  none.setAttribute("role", "note");
  none.textContent = w("noVoice");
  row.appendChild(none);
  const show = (): void => {
    none.hidden = voiceReady();
  };
  show();
  const off = onReadAloud(() => {
    if (!g.isConnected) {
      off();
      return;
    }
    show();
  });
  g.appendChild(row);
  return g;
}

// ---- Install ---------------------------------------------------------------------------------

/** When the tablet's voices may still be arriving after load, look again (ms). */
export const VOICE_LOOKS_MS = [250, 1000, 3000] as const;

let installed: (() => void) | null = null;

/** Wire read-aloud into the app once (main.ts). Returns the uninstall (tests). */
export function installReadAloud(): () => void {
  if (installed) return installed;
  const offs: (() => void)[] = [];

  // The music rests lower while the voice reads (never under Music Off: nothing plays).
  offs.push(
    setReadAloudDuck((on) => {
      const engine = existingSoundEngine();
      if (!engine) return;
      if (on && getPrefs().musicStyle === "off") return;
      engine.speechDuck(on, getPrefs().calmSound);
    }),
  );

  // A friend game's battle: no reading from its start until it ends (or Home, which leaves it).
  offs.push(
    on("matchStart", (m) => {
      stopReading();
      setReadAloudBlocked(m.online);
    }),
    on("matchEnd", () => {
      stopReading();
      setReadAloudBlocked(false);
    }),
    on("screen", (m) => {
      stopReading();
      if (m.id === "home") setReadAloudBlocked(false);
    }),
  );

  // The tab hidden or the page leaving: stop at once.
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    const vis = (): void => {
      if (document.hidden) stopReading();
    };
    document.addEventListener("visibilitychange", vis);
    offs.push(() => document.removeEventListener("visibilitychange", vis));
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    const gone = (): void => stopReading();
    window.addEventListener("pagehide", gone);
    offs.push(() => window.removeEventListener("pagehide", gone));
  }

  // The voices: buttons show as soon as the tablet has one.
  const s = synth();
  if (s?.addEventListener) {
    const voices = (): void => changed();
    s.addEventListener("voiceschanged", voices);
    offs.push(() => s.removeEventListener?.("voiceschanged", voices));
  }
  const timers = VOICE_LOOKS_MS.map((ms) =>
    setTimeout(() => {
      if (typeof document !== "undefined") changed();
    }, ms),
  );
  offs.push(() => timers.forEach((t) => clearTimeout(t)));

  // Auto on a tablet that speaks only after a tap: the first tap opens the voice with an empty line.
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    const prime = (): void => {
      if (readAloudMode() !== "auto") return;
      window.removeEventListener("pointerdown", prime, true);
      openVoice();
      // A lesson the browser would not read before this tap is read now (if it is still on screen).
      retryRefused();
    };
    window.addEventListener("pointerdown", prime, true);
    offs.push(() => window.removeEventListener("pointerdown", prime, true));
  }

  offs.push(registerGrownUpRows((host) => host.appendChild(buildReadAloudGroup())));

  const uninstall = (): void => {
    for (const off of offs.splice(0)) off();
    stopReading();
    setReadAloudBlocked(false);
    if (installed === uninstall) installed = null;
  };
  installed = uninstall;
  return uninstall;
}

/** Speak an empty line with the tablet's own voice (no words), inside a tap. */
export function openVoice(): boolean {
  const s = synth();
  const voice = localVoice();
  const U = (globalThis as { SpeechSynthesisUtterance?: new (t?: string) => UtteranceLike }).SpeechSynthesisUtterance;
  if (!s || !voice || typeof U !== "function") return false;
  try {
    const u = new U("");
    u.voice = voice;
    u.lang = voice.lang;
    u.volume = 0;
    s.speak(u);
    return true;
  } catch {
    return false;
  }
}
