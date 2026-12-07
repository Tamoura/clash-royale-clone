/**
 * Family turns on one tablet (S42), on screen. The model is
 * match/familyTurns.ts; main.ts plays each turn (ctx.startFamilyTurn) as a
 * battle that counts for nobody.
 *
 * 1. Who takes a turn: the tablet's players by their badges (round 8's
 *    players), and guests, who pick any badge nobody has. Each picks their
 *    own opponent level, from the gentle ones. Everyone plays the same
 *    deck, shown here. Below: Teach a grown-up, the guided battle with the
 *    child as the coach.
 * 2. Before each turn: whose turn it is (their badge, big), pass the
 *    tablet, and the family's crowns so far.
 * 3. After each turn the results screen says the crowns join the family
 *    total, and offers the next turn.
 * 4. At the end: one shared number, "Our crowns: 7", and one good moment
 *    for each player, in the order they played. No ranking, no winner.
 *
 * Nothing is saved: a reload ends the round, and no one's game changes.
 */
import type { AppCtx } from "../../app/ctx";
import { on, type MatchEndPayload, type MatchStartPayload } from "../../app/hooks";
import { registerResultExtra } from "../../app/slots";
import type { BattleState } from "../../game/battle";
import type { CardId } from "../../game/cards";
import { DIFF_NAMES, type Tier } from "../../match/difficulty";
import {
  FAMILY_DEFAULT_LEVEL,
  FAMILY_LEVELS,
  FAMILY_MAX,
  familyTotal,
  freeGuestCrests,
  goodMoment,
  newRound,
  noteTurn,
  roundOver,
  turnPlan,
  type FamilyMember,
  type FamilyRound,
  type Moment,
} from "../../match/familyTurns";
import { readRoster } from "../../meta/players";
import { cardDisplayName, cardNameIn } from "../../render/cardNames";
import { makeCardCanvas } from "../cardFrame";
import { button, confirm, segmented, sheet } from "../components";
import { fmtNum, tr } from "../i18n";
import { icon } from "../icons";
import { PLAYER_CRESTS, playerCrestArt } from "../playerCrests";
// The guided battle loads on first use (src/app/pieces.ts).
import { tutorialPiece } from "../../app/pieces";
import { openPiece } from "../pieceWait";
import { mountSubscreen } from "./frame";
import { markTileSeen } from "../../meta/tilesSeen";
import { TWIST_WORDS } from "../twistWords";
import "../styles/family.css";

// ---- Words -----------------------------------------------------------------------

/** A badge's name: [English, Arabic] (the badge is how a player is known). */
export function badgeName(crest: number): readonly [string, string] {
  return (PLAYER_CRESTS[crest] ?? PLAYER_CRESTS[0]).name;
}

/** "Kite's turn!": in Arabic the badge's name after a colon, so nothing agrees with it. */
export function turnTitle(crest: number): [string, string] {
  const [en, ar] = badgeName(crest);
  return [`${en}'s turn!`, `الدور الآن: ${ar}!`];
}

/** One good moment, kindly: [English, Arabic]. Card names come after a colon. */
export function momentWords(m: Moment): [string, string] {
  switch (m.kind) {
    case "rested":
      return ["Sat this one out", "استراحة هذه المرة"];
    case "held":
      return ["Every tower stayed standing!", "بقيت الأبراج كلها صامدة!"];
    case "top-card":
      return [`Top card: ${cardNameEn(m.card)}`, `أقوى بطاقة: ${cardNameAr(m.card)}`];
    default:
      return ["A brave try!", "محاولة شجاعة!"];
  }
}

/** The opponent level's own name (difficulty.ts DIFF_NAMES). */
export function levelName(t: Tier): readonly [string, string] {
  return DIFF_NAMES[t] ?? DIFF_NAMES.rookie;
}

/** "Our crowns: 7" in the edition's digits. */
export function totalWords(n: number): [string, string] {
  return [`Our crowns: ${fmtNum(n)}`, `تيجاننا: ${fmtNum(n)}`];
}

const cardNameEn = (id: CardId): string => cardNameIn(id, false);
const cardNameAr = (id: CardId): string => cardNameIn(id, true);

// ---- State -----------------------------------------------------------------------

/** The round being played (in memory only), and the members being picked. */
let round: FamilyRound | null = null;
let picks: FamilyMember[] | null = null;
/** The turn being played: its index, and its battle once it started. */
let playing: { index: number; battle: BattleState | null } | null = null;
/** Play was tapped: the next battle to start is this turn's. */
let starting = false;
/** The battle of the turn that just ended (its results screen's card). */
let ended: { battle: BattleState; index: number } | null = null;

/** A round is on (a turn is being played or waits): the battle's Home and Play again come back here. */
export function familyActive(): boolean {
  return round !== null && playing !== null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function badge(crest: number, cls = "fam-badge"): HTMLElement {
  const b = el("span", cls);
  b.innerHTML = playerCrestArt(crest, "fam-badge__art");
  b.setAttribute("role", "img");
  b.setAttribute("aria-label", tr(...badgeName(crest)));
  return b;
}

/** The tablet's players, by badge (one player without a roster: the kite). */
function tabletBadges(): number[] {
  try {
    const roster = readRoster(localStorage);
    if (roster) return roster.players.map((p) => p.crest);
  } catch {
    // storage blocked: one player
  }
  return [0];
}

// ---- 1. Who takes a turn ---------------------------------------------------------

/** The Family turns screen: the round's next step, or a new round's setup. */
export function openFamily(ctx: AppCtx): void {
  markTileSeen("family");
  if (round && !roundOver(round)) {
    openHandOff(ctx);
    return;
  }
  if (round && roundOver(round)) {
    openTotal(ctx);
    return;
  }
  openSetup(ctx);
}

function openSetup(ctx: AppCtx): void {
  if (!picks) picks = tabletBadges().map((crest) => ({ crest, guest: false, tier: FAMILY_DEFAULT_LEVEL }));
  const members = picks;
  const redraw = (): void => openSetup(ctx);
  mountSubscreen(ctx, {
    id: "family",
    title: tr("Family turns", "أدوار العائلة"),
    build: (body) => {
      body.appendChild(el("p", "v2-hint", tr("Everyone takes a turn. Then see your family total.", "كل واحد يلعب دوره، ثم شاهدوا مجموع العائلة.")));
      const list = el("div", "fam-list");
      const tablet = tabletBadges();
      // The tablet's players first (in or out), then the guests.
      for (const crest of tablet) {
        const m = members.find((x) => x.crest === crest && !x.guest) ?? null;
        list.appendChild(memberRow(m ?? { crest, guest: false, tier: FAMILY_DEFAULT_LEVEL }, m !== null, (on) => {
          if (on && members.length < FAMILY_MAX) members.push({ crest, guest: false, tier: FAMILY_DEFAULT_LEVEL });
          if (!on) members.splice(members.findIndex((x) => x.crest === crest && !x.guest), 1);
          redraw();
        }));
      }
      for (const m of members.filter((x) => x.guest)) {
        list.appendChild(memberRow(m, true, () => {
          members.splice(members.indexOf(m), 1);
          redraw();
        }));
      }
      body.appendChild(list);
      const taken = [...tablet, ...members.filter((x) => x.guest).map((x) => x.crest)];
      const free = freeGuestCrests(taken);
      if (members.length < FAMILY_MAX && free.length > 0) {
        const add = button({
          variant: "secondary",
          icon: "users",
          label: tr("Add a guest", "أضف ضيفًا"),
          onClick: () =>
            pickGuest(free, (crest) => {
              members.push({ crest, guest: true, tier: FAMILY_DEFAULT_LEVEL });
              redraw();
            }),
        });
        add.classList.add("fam-add");
        body.appendChild(add);
      }
      // Everyone's deck.
      const deckBox = el("div", "fam-deck");
      deckBox.appendChild(el("h3", "v2-challenge-section", tr("Everyone plays this deck", "الكل يلعب بهذه التشكيلة")));
      const grid = el("div", "fam-deck__cards");
      for (const id of ctx.meta.playerDeck.slice(0, 8)) {
        const c = makeCardCanvas(id, { size: 56, pips: true });
        c.classList.add("fam-deck__card");
        c.setAttribute("aria-label", cardDisplayName(id));
        grid.appendChild(c);
      }
      deckBox.appendChild(grid);
      deckBox.appendChild(el("p", "v2-hint fam-note", tr("Nobody's trophies or gifts change.", "لا تتغيّر كؤوس أحد ولا هداياه.")));
      body.appendChild(deckBox);
      // Teach a grown-up.
      const teach = el("div", "fam-teach");
      teach.innerHTML = icon("book");
      const words = el("div", "fam-teach__text");
      words.appendChild(el("b", "", tr("Teach a grown-up", "علِّم أحد الكبار")));
      words.appendChild(el("span", "", tr("Play the first battle again. You are the coach!", "العب المعركة الأولى مجددًا. أنت المعلّم!")));
      teach.appendChild(words);
      const go = button({
        variant: "secondary",
        icon: "play",
        label: tr("Teach", "علِّم"),
        onClick: () => openPiece(tutorialPiece, (t) => t.startTeachGrownUp(ctx, () => openFamily(ctx))),
      });
      go.classList.add("fam-teach__go");
      teach.appendChild(go);
      body.appendChild(teach);
    },
    footer: startFooter(ctx, members),
  });
}

function startFooter(ctx: AppCtx, members: FamilyMember[]): HTMLElement {
  const foot = el("div", "fam-footer");
  const start = button({
    variant: "cta",
    size: "lg",
    icon: "play",
    label: tr("Start the turns", "ابدأ الأدوار"),
    onClick: () => {
      if (members.length === 0) return;
      // The same deck, opponent deck and seed for every turn; plain towers
      // and no King's ability on either side, so a guest needs no setup.
      round = newRound(members, ctx.meta.playerDeck.slice(0, 8), ctx.botDeck(), Date.now() & 0xffff, ["princess", "princess"], [null, null]);
      openHandOff(ctx);
    },
  });
  if (members.length === 0) start.disabled = true;
  foot.appendChild(start);
  return foot;
}

function memberRow(m: FamilyMember, inRound: boolean, toggle: (on: boolean) => void): HTMLElement {
  const row = el("div", `fam-member${inRound ? "" : " is-out"}`);
  row.dataset.crest = String(m.crest);
  row.dataset.guest = m.guest ? "1" : "0";
  row.appendChild(badge(m.crest));
  const info = el("div", "fam-member__info");
  info.appendChild(el("b", "fam-member__name", tr(...badgeName(m.crest))));
  info.appendChild(el("small", "fam-member__who", m.guest ? tr("Guest", "ضيف") : tr("Player on this tablet", "لاعب على هذا الجهاز")));
  row.appendChild(info);
  const x = m.guest
    ? button({ variant: "icon", icon: "close", ariaLabel: tr("Remove this guest", "أزل هذا الضيف"), onClick: () => toggle(false) })
    : button({
        variant: inRound ? "secondary" : "cta",
        label: inRound ? tr("Sit out", "استرح") : tr("Join", "انضم"),
        onClick: () => toggle(!inRound),
      });
  x.classList.add("fam-member__toggle");
  row.appendChild(x);
  // Badge, name and the button on the first row; the level choice under them, full width.
  if (inRound) {
    const level = segmented<Tier>({
      options: FAMILY_LEVELS.map((t) => ({ value: t, label: tr(...levelName(t)) })),
      value: m.tier,
      ariaLabel: tr(`Opponent for ${badgeName(m.crest)[0]}`, `خصم ${badgeName(m.crest)[1]}`),
      onChange: (t) => {
        m.tier = t;
      },
    });
    level.classList.add("fam-level");
    row.appendChild(level);
    // A head start for this member's turn (S44): chosen here, never given
    // by the game on its own, and shown on the hand-off card and in battle.
    const head = el("button", "fam-head");
    head.type = "button";
    head.innerHTML = icon("rabbit");
    head.appendChild(el("span", "", tr(...TWIST_WORDS.familyToggle)));
    head.setAttribute("aria-label", `${tr(...TWIST_WORDS.familyToggleSaid)}: ${tr(...badgeName(m.crest))}`);
    const paint = (): void => {
      head.setAttribute("aria-pressed", m.headStart ? "true" : "false");
      head.classList.toggle("is-on", !!m.headStart);
    };
    paint();
    head.addEventListener("click", () => {
      m.headStart = m.headStart ? 0 : 1;
      paint();
    });
    row.appendChild(head);
  }
  return row;
}

/** A guest picks a badge nobody has. */
function pickGuest(free: readonly number[], done: (crest: number) => void): void {
  const content = el("div", "fam-guest");
  content.appendChild(el("p", "v2-hint", tr("Pick a badge for this turn.", "اختر شارة لهذا الدور.")));
  const grid = el("div", "fam-guest__grid");
  let s: { close: () => void } | null = null;
  for (const crest of free) {
    const b = el("button", "fam-guest__pick");
    b.type = "button";
    b.dataset.crest = String(crest);
    b.innerHTML = playerCrestArt(crest, "fam-badge__art");
    b.appendChild(el("span", "", tr(...badgeName(crest))));
    b.addEventListener("click", () => {
      s?.close();
      done(crest);
    });
    grid.appendChild(b);
  }
  content.appendChild(grid);
  s = sheet({ title: tr("A guest's badge", "شارة الضيف"), content });
}

// ---- 2. Before each turn ---------------------------------------------------------

function crownsLine(n: number, cls: string): HTMLElement {
  const line = el("div", cls);
  line.innerHTML = icon("crown-filled");
  line.appendChild(el("span", "", tr(...totalWords(n))));
  return line;
}

function strip(r: FamilyRound): HTMLElement {
  const row = el("div", "fam-strip");
  r.members.forEach((m, i) => {
    const b = badge(m.crest, `fam-badge fam-badge--small${r.results[i] ? " is-done" : i === r.turn ? " is-next" : ""}`);
    if (r.results[i]) b.insertAdjacentHTML("beforeend", icon("check", "fam-badge__tick"));
    row.appendChild(b);
  });
  return row;
}

function openHandOff(ctx: AppCtx): void {
  const r = round;
  if (!r) return openSetup(ctx);
  if (roundOver(r)) return openTotal(ctx);
  const i = r.turn;
  const m = r.members[i];
  playing = null;
  mountSubscreen(ctx, {
    id: "family-turn",
    title: tr("Family turns", "أدوار العائلة"),
    onBack: () => void askEnd(ctx),
    build: (body) => {
      body.appendChild(strip(r));
      const card = el("div", "fam-turn");
      card.appendChild(badge(m.crest, "fam-badge fam-badge--big"));
      const title = el("h2", "fam-turn__title", tr(...turnTitle(m.crest)));
      title.dir = "auto";
      card.appendChild(title);
      card.appendChild(el("p", "fam-turn__pass", tr("Pass the tablet, then tap Play.", "مرّروا الجهاز، ثم اضغطوا «العب».")));
      const lvl = el("p", "fam-turn__level", tr(`Opponent: ${levelName(m.tier)[0]}`, `الخصم: ${levelName(m.tier)[1]}`));
      card.appendChild(lvl);
      if (m.headStart) {
        // The head start chosen for this turn, said before the battle (S44).
        const head = el("p", "fam-turn__head");
        head.innerHTML = icon("rabbit");
        head.appendChild(el("span", "", tr(...TWIST_WORDS.familyHandOff)));
        card.appendChild(head);
      }
      body.appendChild(card);
      body.appendChild(crownsLine(familyTotal(r), "fam-sofar"));
      const skip = button({
        variant: "ghost",
        label: tr("Skip this turn", "تخطَّ هذا الدور"),
        onClick: () => {
          round = noteTurn(r, i, { crowns: 0, moment: { kind: "rested" } });
          openFamily(ctx);
        },
      });
      skip.classList.add("fam-skip");
      body.appendChild(skip);
    },
    footer: (() => {
      const foot = el("div", "fam-footer");
      foot.appendChild(
        button({
          variant: "cta",
          size: "lg",
          icon: "play",
          label: tr("Play", "العب"),
          onClick: () => {
            const plan = turnPlan(r, i);
            playing = { index: i, battle: null };
            starting = true;
            ctx.startFamilyTurn(plan, tr("Family Bot", "روبوت العائلة"));
          },
        }),
      );
      return foot;
    })(),
  });
}

/** Back during a round: ask first once someone has played (the total so far goes). */
async function askEnd(ctx: AppCtx): Promise<void> {
  const r = round;
  if (r && r.results.some((t) => t !== null)) {
    const ok = await confirm({
      title: tr("End family turns?", "أتنهي أدوار العائلة؟"),
      body: tr("Your family total so far will go.", "سيُمحى مجموع العائلة حتى الآن."),
      okLabel: tr("End", "أنهِ"),
      cancelLabel: tr("Keep playing", "واصلوا اللعب"),
      emphasis: "cancel",
    });
    if (!ok) return;
  }
  endRound(ctx);
}

/** The round ends (Back, or Done): Home, nothing kept. */
function endRound(ctx: AppCtx): void {
  round = null;
  playing = null;
  ended = null;
  ctx.openHome();
}

// ---- 4. The family total ----------------------------------------------------------

function openTotal(ctx: AppCtx): void {
  const r = round;
  if (!r) return openSetup(ctx);
  playing = null;
  mountSubscreen(ctx, {
    id: "family-total",
    // The screen keeps its name (a longer title is cut on a small phone); the big line says the total.
    title: tr("Family turns", "أدوار العائلة"),
    onBack: () => endRound(ctx),
    build: (body) => {
      const n = familyTotal(r);
      const big = el("div", "fam-total");
      big.appendChild(crownsLine(n, "fam-total__number"));
      const crowns = el("div", "fam-total__crowns");
      crowns.setAttribute("aria-hidden", "true");
      for (let k = 0; k < Math.min(n, 15); k++) crowns.insertAdjacentHTML("beforeend", icon("crown-filled"));
      big.appendChild(crowns);
      big.appendChild(el("p", "fam-total__line", tr("Every crown counts for the whole family.", "كل تاج للعائلة كلها.")));
      body.appendChild(big);
      const list = el("div", "fam-moments");
      r.members.forEach((m, i) => {
        const row = el("div", "fam-moment");
        row.appendChild(badge(m.crest));
        const t = r.results[i];
        const words = el("span", "fam-moment__text", tr(...momentWords(t?.moment ?? { kind: "rested" })));
        words.dir = "auto";
        row.appendChild(words);
        list.appendChild(row);
      });
      body.appendChild(list);
    },
    footer: (() => {
      const foot = el("div", "fam-footer fam-footer--two");
      foot.append(
        button({
          variant: "cta",
          size: "lg",
          label: tr("Another round", "جولة أخرى"),
          onClick: () => {
            round = newRound(r.members, ctx.meta.playerDeck.slice(0, 8), ctx.botDeck(), Date.now() & 0xffff, ["princess", "princess"], [null, null]);
            openHandOff(ctx);
          },
        }),
        button({ variant: "secondary", size: "lg", label: tr("Done", "تمّ"), onClick: () => endRound(ctx) }),
      );
      return foot;
    })(),
  });
}

// ---- 3. After each turn ---------------------------------------------------------------

/** The results screen's card for a family turn: the crowns join the total; the next turn. */
function resultCard(index: number): HTMLElement | null {
  const r = round;
  if (!r) return null;
  const card = el("div", "fam-result");
  card.appendChild(badge(r.members[index].crest));
  const text = el("div", "fam-result__text");
  text.appendChild(el("b", "", tr("Your crowns join the family total.", "تيجانك تنضمّ إلى مجموع العائلة.")));
  text.appendChild(el("span", "", tr(...totalWords(familyTotal(r)))));
  card.appendChild(text);
  return card;
}

/**
 * What comes after this turn, short enough for the pinned button on a
 * 320 px phone at the biggest text: the next turn (its screen names who),
 * or the family total.
 */
function nextWords(r: FamilyRound): [string, string] {
  return roundOver(r) ? ["Family total", "مجموع العائلة"] : ["Next turn", "الدور التالي"];
}

/**
 * The results screen's Play again during a round says where it goes (the
 * next player, or the total), as the round's own words: it never replays
 * the turn. Null when this battle is not a family turn.
 */
export function familyAgainLabel(battle: BattleState): string | null {
  if (!familyActive() || !round || !ended || ended.battle !== battle) return null;
  return tr(...nextWords(round));
}

function afterTurn(ctx: AppCtx): void {
  ctx.hud.dismiss();
  openFamily(ctx);
}

/**
 * The battle's own ways out (Play again, OK, Leave) during a round come
 * back here: the next turn, the same turn again (a turn left half way), or
 * the total. True when it took over.
 */
export function familyTakesOver(ctx: AppCtx): boolean {
  if (!familyActive()) return false;
  afterTurn(ctx);
  return true;
}

/** A battle started: the turn being played takes it, or another battle took over. */
export function familyMatchStart(m: MatchStartPayload): void {
  if (starting && playing && !m.online && !m.replay) {
    starting = false;
    playing.battle = m.battle;
    return;
  }
  starting = false;
  // Another battle took over (a friend's invite): the round waits on its Trail tile.
  if (playing && m.battle !== playing.battle) playing = null;
}

/** A battle ended: a turn's crowns and best moment go to the round. */
export function familyMatchEnd(m: MatchEndPayload): void {
  const p = playing;
  if (!p || !round || m.battle !== p.battle) return;
  round = noteTurn(round, p.index, { crowns: m.myCrowns, moment: goodMoment(m.battle, m.mySide) });
  ended = { battle: m.battle, index: p.index };
}

/** The results screen's card for the turn that just ended, else null. */
export function familyResultCard(s: { battle: BattleState }): HTMLElement | null {
  return ended && s.battle === ended.battle ? resultCard(ended.index) : null;
}

/**
 * Wire the round to the battles main.ts plays for it. Call once. The game
 * itself wires it through ../familyWire.ts (this screen loads on first use);
 * the tests call this.
 */
export function registerFamily(): void {
  on("matchStart", familyMatchStart);
  on("matchEnd", familyMatchEnd);
  registerResultExtra(familyResultCard, { battle: true });
}

/** Tests: forget the round. */
export function resetFamily(): void {
  round = null;
  picks = null;
  playing = null;
  ended = null;
  starting = false;
}
