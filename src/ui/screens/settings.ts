/**
 * Settings sheet: sound, haptics, motion, graphics, team colours, text
 * size, the Golden Age's Numbers (١٢٣ or 123) and Seasonal decorations,
 * edition, backup (copy the code, save a file), the tutorial, the
 * Grown-ups corner and credits. Every control writes through setPrefs (key
 * 'cr-clone-settings'), so the change is saved at once and subscribers
 * (audio, renderer, CSS --text-scale) apply it live. Loading a save, its
 * Undo, the Problem report and the grown-ups' switches sit in the Grown-ups
 * corner, behind the grown-up gate (S51, screens/grownUps.ts).
 * Every control is at least 44px tall.
 */
import { STUDIO_NAME, STUDIO_NAME_AR } from "../../app/brand";
import { resetTutorial } from "../../game/tutorial";
import { loadMode, otherMode, type GameMode as GameVariant } from "../../launcher/mode";
import { segmented, toast } from "../components";
import { fmtNum, tr } from "../i18n";
import { icon, type IconName } from "../icons";
import {
  getPrefs,
  onPrefs,
  setPrefs,
  type DigitChoice,
  type MusicStyle,
  type Prefs,
  type QualityPref,
  type ReduceMotion,
  type TeamPalette,
  type TextScale,
} from "../prefs";
import { levelName, liveQuality } from "../../render3d/quality";
import { ARABIC } from "../../render3d/theme";
import { EDITION_COPY, editionArt, switchEdition } from "./editionGate";
import { grownUpsGroup } from "./grownUps";
import { ask, openSheet } from "./frame";
import { backupGroup } from "./saveSheet";

export interface SettingsOpts {
  onClose?: () => void;
  /** Start the guided first battle (the row is hidden when not provided). */
  onReplayTutorial?: () => void;
}

function group(title: string): HTMLElement {
  const g = document.createElement("section");
  g.className = "v2-set-group";
  const h = document.createElement("h3");
  h.className = "v2-set-title";
  h.textContent = title;
  g.appendChild(h);
  return g;
}

/** A row's icon and label; `how` is a short line under the label, with its own id. */
function rowHead(ic: IconName, label: string, how?: { text: string; id: string }): HTMLElement {
  const l = document.createElement("span");
  l.className = "v2-set-label";
  l.innerHTML = icon(ic);
  const t = document.createElement("span");
  t.textContent = label;
  l.appendChild(t);
  if (how) {
    t.className = "v2-set-words";
    const line = document.createElement("small");
    line.className = "v2-set-how";
    line.id = how.id;
    line.textContent = how.text;
    t.appendChild(line);
  }
  return l;
}

/** A 0..100% volume slider bound to a 0..1 pref. */
function volumeRow(ic: IconName, label: string, key: "master" | "music" | "sfx"): HTMLElement {
  const row = document.createElement("label");
  row.className = "v2-set-row v2-set-row--slider";
  row.appendChild(rowHead(ic, label));
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = "100";
  input.step = "5";
  input.className = "v2-range";
  input.value = String(Math.round(getPrefs()[key] * 100));
  const out = document.createElement("output");
  out.className = "v2-set-value";
  const show = (): void => {
    out.textContent = `${fmtNum(Number(input.value))}%`;
    input.style.setProperty("--fill", `${input.value}%`);
  };
  input.addEventListener("input", () => {
    show();
    setPrefs({ [key]: Number(input.value) / 100 } as Partial<Prefs>);
  });
  show();
  row.append(input, out);
  return row;
}

/** The settings an on/off switch can hold. */
type SwitchPref = "muted" | "calmSound" | "haptics" | "sparksHint" | "cardTips" | "leftHanded" | "seasonal";

/**
 * An on/off switch row (role=switch) bound to a boolean pref. `how`, when
 * given, is a short line under the label (read out with the switch).
 */
function switchRow(ic: IconName, label: string, key: SwitchPref, how?: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "v2-set-row";
  const howId = `v2-set-how-${key}`;
  row.appendChild(rowHead(ic, label, how ? { text: how, id: howId } : undefined));
  const sw = document.createElement("button");
  sw.type = "button";
  sw.className = "v2-switch";
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-label", label);
  if (how) sw.setAttribute("aria-describedby", howId);
  sw.dataset.pref = key;
  const show = (): void => sw.setAttribute("aria-checked", String(getPrefs()[key]));
  sw.addEventListener("click", () => {
    setPrefs({ [key]: !getPrefs()[key] } as Partial<Prefs>);
    show();
  });
  show();
  row.appendChild(sw);
  return row;
}

/**
 * The Auto graphics choice, saying what it picked while Auto is in charge
 * ("Auto (now: Low)"), read fresh each time Settings opens. Under a pin it
 * is plain "Auto".
 */
export function autoGraphicsLabel(q: { index: number; mode: string } = liveQuality()): string {
  if (q.mode !== "auto") return tr("Auto", "تلقائي");
  const name = levelName(q.index);
  if (name === "low") return tr("Auto (now: Low)", "تلقائي (الآن: منخفض)");
  if (name === "medium") return tr("Auto (now: Medium)", "تلقائي (الآن: متوسط)");
  return tr("Auto (now: High)", "تلقائي (الآن: عالٍ)");
}

/**
 * Lay "Auto (now: Low)" out as "Auto" over a smaller "(now: Low)" in a
 * slightly wider segment, so a phone shows two tidy lines instead of three
 * broken ones. The words (and so the button's name) stay the same. The
 * small line is 0.88em (about 12 px: young readers, Arabic script) and may
 * wrap only when the row has no room for it (a 320 px phone with large
 * text), so the four choices always stay inside the row.
 */
function stackAutoLabel(row: HTMLElement): void {
  const opt = row.querySelector<HTMLElement>(".ui-seg__opt");
  const span = opt?.querySelector<HTMLElement>("span:last-child");
  const text = span?.textContent ?? "";
  const cut = text.indexOf(" (");
  if (!opt || !span || cut < 0) return;
  span.textContent = `${text.slice(0, cut)} `;
  const now = document.createElement("small");
  now.textContent = text.slice(cut + 1);
  now.style.cssText = "display:block;font-size:0.88em;line-height:1.15;text-align:center;opacity:0.9";
  span.appendChild(now);
  span.style.cssText = "display:flex;flex-direction:column;align-items:center;line-height:1.15";
  opt.style.flexGrow = "1.5";
  // Last resort on the narrowest phones with the largest text: a choice that
  // still has no room moves to a second line rather than out of the row.
  const group = opt.parentElement;
  if (group) group.style.flexWrap = "wrap";
}

/** A labelled segmented control bound to a pref. */
function segRow<T>(ic: IconName, label: string, options: { value: T; label: string; blurb?: string }[], value: T, set: (v: T) => void): HTMLElement {
  const row = document.createElement("div");
  row.className = "v2-set-row v2-set-row--stack";
  row.appendChild(rowHead(ic, label));
  row.appendChild(segmented({ options, value, onChange: set, ariaLabel: label }));
  return row;
}

/**
 * The Golden Age's Numbers choice (S65): every number it shows in ١٢٣ or
 * in 123. Each choice is the digits themselves, and its line under the
 * row shows the clock and gold as they will look. These words never go
 * through tr(), which writes numbers in the chosen digits: they must show
 * both kinds whatever is picked.
 */
export const DIGIT_OPTIONS: readonly { value: DigitChoice; label: string; blurb: string }[] = [
  { value: "arabic", label: "١٢٣", blurb: "الساعة ٢:٣٠ والذهب ١٬٢٥٠" },
  { value: "western", label: "123", blurb: "الساعة 2:30 والذهب 1,250" },
];

/** The Numbers row (Golden Age only; Classic always shows 123). */
export function numbersRow(): HTMLElement {
  const row = segRow<DigitChoice>("abacus", tr("Numbers", "الأرقام"), [...DIGIT_OPTIONS], getPrefs().digits, (v) => setPrefs({ digits: v }));
  row.dataset.pref = "digits";
  return row;
}

/**
 * The Music choice (S59), in both editions: the full music, its drum parts
 * only, or none. Sound effects stay on whatever is picked; the volume
 * sliders and Mute everything work as before.
 */
export function musicOptions(): { value: MusicStyle; label: string; blurb: string }[] {
  return [
    { value: "full", label: tr("Full", "كاملة"), blurb: tr("The tune and its drums", "اللحن مع الطبول") },
    { value: "rhythm", label: tr("Rhythm only", "الإيقاع فقط"), blurb: tr("Just the drums, no tune", "الطبول وحدها بلا لحن") },
    { value: "off", label: tr("Off", "إيقاف"), blurb: tr("No music. Sound effects stay on.", "بلا موسيقى. تبقى المؤثرات.") },
  ];
}

/** The Music row: Full, Rhythm only or Off. */
export function musicRow(): HTMLElement {
  const row = segRow<MusicStyle>("drum", tr("Music", "نوع الموسيقى"), musicOptions(), getPrefs().musicStyle, (v) => setPrefs({ musicStyle: v }));
  row.dataset.pref = "musicStyle";
  return row;
}

/** Two team discs previewing the chosen palette. */
function paletteSwatch(p: TeamPalette): string {
  const [a, b] = p === "cb" ? ["var(--team-player-cb)", "var(--team-enemy-cb)"] : ["var(--team-player)", "var(--team-enemy)"];
  return `<span class="v2-team-swatch" aria-hidden="true"><i style="background:${a}"></i><i style="background:${b}"></i></span>`;
}

function editionGroup(): HTMLElement {
  const g = group(tr("Edition", "النسخة"));
  const current: GameVariant = loadMode(localStorage) ?? "clash";
  const tiles = document.createElement("div");
  tiles.className = "v2-set-editions";
  for (const v of ["clash", "islamic"] as GameVariant[]) {
    const c = EDITION_COPY[v];
    const t = document.createElement("button");
    t.type = "button";
    t.className = "v2-set-edition" + (v === current ? " is-current" : "");
    t.setAttribute("aria-pressed", String(v === current));
    t.appendChild(editionArt(v));
    const name = document.createElement("span");
    name.className = "v2-set-edition-name";
    name.textContent = tr(c.en, c.ar);
    t.appendChild(name);
    if (v === current) {
      const now = document.createElement("span");
      now.className = "v2-set-edition-now";
      now.innerHTML = `${icon("check")}<span>${tr("Playing", "الحالية")}</span>`;
      t.appendChild(now);
    }
    t.addEventListener("click", async () => {
      if (v === current) return;
      const ok = await ask({
        title: tr(`Switch to ${c.en}?`, `التبديل إلى ${c.ar}؟`),
        body: tr(
          "The game reloads in the other edition. Your cards, trophies and gold stay the same.",
          "ستُعاد تهيئة اللعبة بالنسخة الأخرى. تبقى بطاقاتك وكؤوسك وذهبك كما هي.",
        ),
        okLabel: tr("Switch", "بدّل"),
        cancelLabel: tr("Cancel", "إلغاء"),
      });
      if (ok) switchEdition(otherMode(current));
    });
    tiles.appendChild(t);
  }
  g.appendChild(tiles);
  return g;
}

function creditsGroup(): HTMLElement {
  const g = group(tr("Credits and licences", "الشكر والتراخيص"));
  const d = document.createElement("details");
  d.className = "v2-set-credits";
  const s = document.createElement("summary");
  s.innerHTML = `${icon("info")}<span>${tr("Show credits", "عرض الشكر")}</span>`;
  d.appendChild(s);
  const list = document.createElement("ul");
  const items: [string, string][] = [
    ["Lilita One font: SIL Open Font License 1.1", "خط Lilita One: رخصة SIL للخطوط المفتوحة 1.1"],
    ["Baloo Bhaijaan 2 font: SIL Open Font License 1.1", "خط Baloo Bhaijaan 2: رخصة SIL للخطوط المفتوحة 1.1"],
    ["Atkinson Hyperlegible font: SIL Open Font License 1.1", "خط Atkinson Hyperlegible: رخصة SIL للخطوط المفتوحة 1.1"],
    ["three.js 3D engine: MIT License", "محرك three.js ثلاثي الأبعاد: رخصة MIT"],
    [
      "All art, characters, icons, music and sounds are original or procedural.",
      "كل الرسوم والشخصيات والأيقونات والموسيقى والأصوات أصلية أو مولّدة برمجيًا.",
    ],
    [`An original game by ${STUDIO_NAME}.`, `لعبة أصلية من «${STUDIO_NAME_AR}».`],
  ];
  for (const [en, ar] of items) {
    const li = document.createElement("li");
    li.textContent = tr(en, ar);
    list.appendChild(li);
  }
  d.appendChild(list);
  g.appendChild(d);
  return g;
}

/** Build the settings content (exported for tests and embedding). */
export function buildSettings(opts: SettingsOpts = {}, close?: () => void): HTMLElement {
  const p = getPrefs();
  const root = document.createElement("div");
  root.className = "v2-settings";

  // ---- Sound
  const sound = group(tr("Sound", "الصوت"));
  sound.append(
    volumeRow("sound", tr("Master volume", "الصوت العام"), "master"),
    volumeRow("music", tr("Music volume", "الموسيقى"), "music"),
    volumeRow("sfx", tr("Effects", "المؤثرات"), "sfx"),
    musicRow(),
    // Calm sound (S59, off by default): for bedtime and younger children.
    switchRow(
      "cloud",
      tr("Calm sound", "صوت هادئ"),
      "calmSound",
      tr("Softer sounds, gentle drums, no crowd cheers.", "أصوات أنعم وطبول هادئة بلا هتاف."),
    ),
    switchRow("mute", tr("Mute everything", "كتم كل الأصوات"), "muted"),
  );
  root.appendChild(sound);

  // ---- Feel
  const feel = group(tr("Feel", "الإحساس"));
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    feel.appendChild(switchRow("vibrate", tr("Vibration", "الاهتزاز"), "haptics"));
  }
  // The "Sparks full! Play a card!" hint in the first battles (on by default).
  feel.appendChild(switchRow("elixir", tr("Sparks full hint", "تلميح امتلاء الشرارات"), "sparksHint"));
  // Card info in battle (on by default): a hand card's when a mouse rests on it or a finger
  // holds it, an enemy's when it is held (a solo battle pauses for it), and a new enemy's
  // picture card (ui/foeCard.ts). Under it, how to get one: the hold is on purpose (0.8 s),
  // so a child may not find it alone.
  feel.appendChild(
    switchRow(
      "info",
      tr("Card tips", "تلميحات البطاقات"),
      "cardTips",
      tr("Hold a card or an enemy. Or rest the mouse on a card.", "اضغط مطولًا على بطاقة أو عدو. أو أبقِ الفأرة فوق بطاقة."),
    ),
  );
  // Left-handed (S66, off by default): the battle tray's mirror. Its line
  // holds for both battle layouts (styles/hud.css): a phone or an upright
  // tablet puts KING at the left end and Next at the right; a screen on its
  // side puts the hand panel with Next on the left and KING on the right. A
  // menu cannot know which one the next battle uses (the tablet may turn),
  // so the line names what is true in both: KING and Next trade sides.
  feel.appendChild(
    switchRow(
      "hand",
      tr("Left-handed", "اللعب باليد اليسرى"),
      "leftHanded",
      tr("KING and Next swap sides.", "يتبادل زر الملك والتالية مكانيهما."),
    ),
  );
  feel.appendChild(
    segRow<ReduceMotion>(
      "motion",
      tr("Reduce motion", "تقليل الحركة"),
      [
        { value: "auto", label: tr("Auto", "تلقائي"), blurb: tr("Follows your device setting", "يتبع إعداد جهازك") },
        { value: "on", label: tr("On", "تشغيل"), blurb: tr("Fewer shakes, flashes and slides", "اهتزاز ووميض وانزلاق أقل") },
        { value: "off", label: tr("Off", "إيقاف"), blurb: tr("Full animation", "حركة كاملة") },
      ],
      p.reduceMotion,
      (v) => setPrefs({ reduceMotion: v }),
    ),
  );
  root.appendChild(feel);

  // ---- Display
  const display = group(tr("Display", "العرض"));
  const graphicsRow = display.appendChild(
    segRow<QualityPref>(
      "sparkle",
      tr("Graphics", "الرسوميات"),
      [
        { value: "auto", label: autoGraphicsLabel(), blurb: tr("Adapts to keep the game smooth", "يتكيّف لتبقى اللعبة سلسة") },
        { value: "low", label: tr("Low", "منخفض"), blurb: tr("Saves battery on older phones", "يوفّر البطارية في الهواتف القديمة") },
        { value: "medium", label: tr("Medium", "متوسط"), blurb: tr("Balanced detail and speed", "توازن بين التفاصيل والسرعة") },
        { value: "high", label: tr("High", "عالٍ"), blurb: tr("Every shadow and glow", "كل الظلال والتوهج") },
      ],
      p.quality,
      (v) => setPrefs({ quality: v }),
    ),
  );
  stackAutoLabel(graphicsRow);
  const teamRow = segRow<TeamPalette>(
    "palette",
    tr("Team colours", "ألوان الفريقين"),
    [
      { value: "default", label: tr("Blue / red", "أزرق / أحمر"), blurb: tr("You are blue, the opponent is red", "أنت بالأزرق والخصم بالأحمر") },
      { value: "cb", label: tr("Colour-blind", "لعمى الألوان"), blurb: tr("Blue against orange, easier to tell apart", "أزرق مقابل برتقالي، أسهل في التمييز") },
    ],
    p.teamPalette,
    (v) => {
      setPrefs({ teamPalette: v });
      preview.innerHTML = paletteSwatch(v);
    },
  );
  const preview = document.createElement("span");
  preview.className = "v2-set-preview";
  preview.innerHTML = paletteSwatch(p.teamPalette);
  teamRow.querySelector(".v2-set-label")?.appendChild(preview);
  display.appendChild(teamRow);
  display.appendChild(
    segRow<TextScale>(
      "text",
      tr("Text size", "حجم النص"),
      ([1, 1.15, 1.3] as TextScale[]).map((v) => ({ value: v, label: `${fmtNum(Math.round(v * 100))}%` })),
      p.textScale,
      (v) => setPrefs({ textScale: v }),
    ),
  );
  if (ARABIC) display.appendChild(numbersRow());
  // Seasonal decorations (S50), the Golden Age only, on by default: Ramadan's
  // lanterns and dusk sky, its greeting, and the Eid keepsake, from this
  // tablet's own calendar. Off takes them down at once; a crest already
  // given stays.
  if (ARABIC) {
    display.appendChild(
      switchRow(
        "lantern",
        tr("Seasonal decorations", "زينة رمضان والعيد"),
        "seasonal",
        tr("Lanterns in Ramadan, a greeting at Eid.", "فوانيس في رمضان وتهنئة في العيد."),
      ),
    );
  }
  root.appendChild(display);

  root.appendChild(editionGroup());

  // ---- Backup & move (saveSheet.ts)
  root.appendChild(backupGroup(close));

  // ---- Help
  const help = group(tr("Help", "المساعدة"));
  help.appendChild(tutorialRow(opts, close));
  root.appendChild(help);

  // ---- Grown-ups (S51): Settings closes, the gate opens; closed unpassed, Settings comes back.
  root.appendChild(grownUpsGroup(() => close?.(), () => void openSettings(opts)));

  root.appendChild(creditsGroup());
  return root;
}

/** The "Replay the tutorial" row: clears the saved lesson and starts it. */
export function tutorialRow(opts: SettingsOpts, close?: () => void): HTMLButtonElement {
  const tut = document.createElement("button");
  tut.type = "button";
  tut.className = "v2-set-action";
  tut.dataset.act = "replay-tutorial";
  tut.innerHTML = `${icon("book")}<span>${tr("Replay the tutorial", "أعد الدرس التعليمي")}</span>`;
  tut.addEventListener("click", () => {
    resetTutorial();
    if (opts.onReplayTutorial) {
      close?.();
      opts.onReplayTutorial();
    } else {
      toast(tr("The tutorial will play in your next battle.", "سيبدأ الدرس التعليمي في معركتك القادمة."), "success");
    }
  });
  return tut;
}

/**
 * Build the sheet's rows again in place (the Numbers choice changed): the
 * scroll position stays, and focus goes back to the chosen Numbers button.
 */
export function redrawForDigits(content: HTMLElement, opts: SettingsOpts, close: () => void): void {
  const scroller = content.parentElement;
  const top = scroller?.scrollTop ?? 0;
  const hadFocus = content.querySelector('[data-pref="digits"]')?.contains(document.activeElement) ?? false;
  content.replaceChildren(...Array.from(buildSettings(opts, close).children));
  if (scroller) scroller.scrollTop = top;
  if (hadFocus) content.querySelector<HTMLElement>('[data-pref="digits"] [aria-checked="true"]')?.focus({ preventScroll: true });
}

/** Open the Settings sheet. Safe to call from any screen. */
export function openSettings(opts: SettingsOpts = {}): { close: () => void } {
  let closeSheet: (() => void) | undefined;
  const content = buildSettings(opts, () => closeSheet?.());
  let digits = getPrefs().digits;
  // Keep the switches honest if another screen changes a pref meanwhile.
  const off = onPrefs((p) => {
    content.querySelectorAll<HTMLElement>(".v2-switch[data-pref]").forEach((sw) => {
      const key = sw.dataset.pref as SwitchPref;
      sw.setAttribute("aria-checked", String(p[key]));
    });
    // A new Numbers choice shows at once: the sheet's own numbers (volumes, text sizes) are written again.
    if (p.digits !== digits) {
      digits = p.digits;
      redrawForDigits(content, opts, () => closeSheet?.());
    }
  });
  const s = openSheet({
    title: tr("Settings", "الإعدادات"),
    content,
    className: "v2-settings-sheet",
    onClose: () => {
      off();
      opts.onClose?.();
    },
  });
  closeSheet = s.close;
  return { close: s.close };
}
