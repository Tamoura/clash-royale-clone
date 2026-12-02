import { describe, expect, it, vi } from "vitest";
import { createBattle, type BattleState } from "../game/battle";
import { getCard, type CardId } from "../game/cards";
import { cardDisplayName } from "../render/cardNames";
import { fmtNum, fmtTime } from "../ui/i18n";
import {
  TowerDamageTracker,
  buildResultStats,
  hudModel,
  HELD_ON_CHEER_SECONDS,
  lossCheer,
  lossTip,
  mergeTimeline,
  quantiseElixirPct,
  resultModel,
  type ResultStats,
} from "./hudModel";
import { tick, BATTLE_DURATION, OVERTIME_DURATION } from "../game/sim";
import { tr } from "../ui/i18n";
import { phaseChip } from "../ui/phaseCalls";
import {
  MATCH_CLOCK,
  abilitySecondsLeft,
  clockParts,
  DROP_HINT_GUTTER,
  PIP_SIZE,
  badSpotReason,
  badSpotText,
  balancedLines,
  laneLabelText,
  lanePillBox,
  lanePillY,
  pipPlacement,
  previewBox,
  placeVerdict,
  challengeClock,
  dropHintCenterX,
  chargingText,
  goalText,
  overtimeHint,
  resultReason,
  tiebreakInfo,
  tiebreakText,
  weakestTowerHp,
} from "./hudModel";

function battleWithHand(cards: CardId[], elixir: number): BattleState {
  const b = createBattle();
  b.player.hand = { cards, queue: b.player.hand.queue };
  b.player.elixir = { ...b.player.elixir, amount: elixir };
  return b;
}

describe("hudModel", () => {
  it("quantises the elixir bar to half a percent", () => {
    expect(quantiseElixirPct(5)).toBe(50);
    expect(quantiseElixirPct(5.03)).toBe(50.5);
    expect(quantiseElixirPct(12)).toBe(100);
    expect(quantiseElixirPct(-1)).toBe(0);
    // Sub-step elixir growth leaves the model untouched (no DOM write).
    const a = hudModel(battleWithHand(["knight", "archers", "giant", "fireball"], 5.0), "player");
    const b = hudModel(battleWithHand(["knight", "archers", "giant", "fireball"], 5.02), "player");
    expect(a.elixirPct).toBe(b.elixirPct);
    expect(a.elixirInt).toBe(5);
  });

  it("checks affordability against elixir minus the pending spend", () => {
    const cost = getCard("giant").cost;
    const b = battleWithHand(["giant", "knight", "archers", "fireball"], cost);
    const free = hudModel(b, "player").hand[0];
    expect(free).toMatchObject({ id: "giant", cost, affordable: true, chargePct: 100, need: 0 });
    const held = hudModel(b, "player", 1).hand[0];
    expect(held.affordable).toBe(false);
    expect(held.need).toBe(1);
    expect(held.chargePct).toBe(Math.floor(((cost - 1) / cost) * 100));
  });

  it("marks a Mirror with nothing to copy as dead", () => {
    const slot = hudModel(battleWithHand(["mirror", "knight", "archers", "giant"], 10), "player").hand[0];
    expect(slot).toMatchObject({ cost: null, affordable: false, chargePct: 0 });
  });

  it("reports the King's ability charge and readiness", () => {
    const b = createBattle(undefined, undefined, {}, 1, {}, { player: "rally" });
    b.player.abilityCharge = 0.5;
    expect(hudModel(b, "player").ability).toEqual({ id: "rally", pct: 50, ready: false });
    b.player.abilityCharge = 1;
    expect(hudModel(b, "player").ability).toEqual({ id: "rally", pct: 100, ready: true });
    expect(hudModel(createBattle(), "player").ability.id).toBeNull();
  });

  it("maps the result to the local side's point of view", () => {
    const b = createBattle();
    expect(hudModel(b, "player").result).toBeNull();
    b.result = { winner: "enemy", playerCrowns: 1, enemyCrowns: 3 };
    expect(resultModel(b, "player")).toEqual({ outcome: "loss", myCrowns: 1, theirCrowns: 3 });
    expect(hudModel(b, "enemy").result).toEqual({ outcome: "win", myCrowns: 3, theirCrowns: 1 });
    b.result = { winner: "draw", playerCrowns: 1, enemyCrowns: 1 };
    expect(resultModel(b, "player")?.outcome).toBe("draw");
    // Double elixir stops reading once the match is over.
    expect(hudModel(b, "player").leak).toBe(false);
  });

  it("formats the clock and the overtime prefix", () => {
    const b = createBattle();
    b.time = 60.2;
    expect(hudModel(b, "player").clockText).toBe(fmtTime(120));
    b.overtime = true;
    b.time = 200;
    const m = hudModel(b, "player");
    expect(m.overtime).toBe(true);
    expect(m.clockText.endsWith(fmtTime(40))).toBe(true); // 60 s overtime (sim v3)
    expect(m.clockText.length).toBeGreaterThan(fmtTime(40).length);
  });

  it("splits the clock into its word and its time, so a phone keeps the word whole on its line", () => {
    const b = createBattle();
    b.time = 60.2;
    expect(clockParts(hudModel(b, "player").clockText)).toEqual({ word: "", time: fmtTime(120) });
    b.overtime = true;
    b.time = 200;
    expect(clockParts(hudModel(b, "player").clockText)).toEqual({ word: tr("OVERTIME", "وقت إضافي"), time: fmtTime(40) });
    // A two-word word stays together (the Golden Age's وقت إضافي).
    expect(clockParts("وقت إضافي ٠:٥٨")).toEqual({ word: "وقت إضافي", time: "٠:٥٨" });
    expect(clockParts(`SURVIVE ${fmtTime(45)}`)).toEqual({ word: "SURVIVE", time: fmtTime(45) });
  });
});

describe("mergeTimeline", () => {
  it("merges three identical lines into one counted line", () => {
    const e = { t: 6, mine: false, tower: "princess" as const };
    const lines = mergeTimeline([e, e, e]);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toContain(fmtNum(3));
    expect(lines[0].text).toContain(` · ${fmtTime(6)}`);
    expect(lines[0].mine).toBe(false);
  });

  it("keeps different towers, sides and distant falls apart", () => {
    const lines = mergeTimeline([
      { t: 90, mine: true, tower: "princess" },
      { t: 40, mine: false, tower: "princess" },
      { t: 41, mine: false, tower: "king" },
      { t: 150, mine: true, tower: "princess" },
    ]);
    expect(lines.map((l) => l.mine)).toEqual([false, false, true, true]);
    expect(lines[0].text).toContain(fmtTime(40));
    expect(lines[0].text).not.toContain(fmtNum(2));
  });
});

describe("the Sparks bar's multiplier tag", () => {
  // Node tests run the Golden Age edition: Arabic-Indic digits, never "x2".
  it("counts in the edition's digits", () => {
    const b = createBattle();
    expect(hudModel(b, "player").mult).toBe("");
    b.time = BATTLE_DURATION - 30;
    expect(hudModel(b, "player").mult).toBe(`×${fmtNum(2)}`);
    b.overtime = true;
    expect(hudModel(b, "player").mult).toBe(`×${fmtNum(3)}`);
    expect(hudModel(b, "player").mult).not.toMatch(/[0-9x]/);
  });
});

describe("lossTip", () => {
  const stats = (enemy: Partial<Record<CardId, number>>): ResultStats => ({
    ...buildResultStats(createBattle(), "player"),
    towerDamage: { player: {}, enemy },
  });

  it("names the enemy card that hurt the towers most", () => {
    const tip = lossTip(stats({ giant: 1800, arrows: 200 }), "player");
    expect(tip).not.toBeNull();
    expect(tip).toContain(cardDisplayName("giant"));
    expect(tip).not.toContain(cardDisplayName("arrows"));
    // The guest reads the other table.
    expect(lossTip(stats({ giant: 1800 }), "enemy")).toBeNull();
  });

  it("suggests a counter that fits the card's targeting", () => {
    const building = lossTip(stats({ giant: 10 }), "player");
    const air = lossTip(stats({ minions: 10 }), "player");
    const spell = lossTip(stats({ fireball: 10 }), "player");
    expect(new Set([building, air, spell]).size).toBe(3);
  });

  it("is silent when no enemy card touched a tower", () => {
    expect(lossTip(stats({}), "player")).toBeNull();
  });

  // Node tests run the Golden Age edition, so these are the Arabic tips.
  it("speaks of the enemy's card in Arabic, so verbs agree with any name", () => {
    // Plural (المشاة), feminine (صاحبة القوس), a phrase (حشد المشاة), a
    // building (المعسكر), a flyer (سرب الصقور) and a spell: one per template.
    const ids: CardId[] = ["skeletons", "princess", "skeleton-army", "tombstone", "minions", "fireball", "hog-rider", "skeleton-barrel"];
    const tips = ids.map((id) => lossTip(stats({ [id]: 100 }), "player") ?? "");
    expect(new Set(tips.map((t) => t.replace(/^بطاقة .+? لدى الخصم /, ""))).size).toBe(6);
    ids.forEach((id, i) => {
      const tip = tips[i];
      expect(tip.startsWith(`بطاقة ${cardDisplayName(id)} لدى الخصم `), tip).toBe(true);
      // The verb right after the card is feminine past (…ت), the pronouns ‑ها.
      expect(tip.replace(`بطاقة ${cardDisplayName(id)} لدى الخصم `, "").split(" ")[0], tip).toMatch(/ت$/);
      // Never the old "X الخصم" head, nor a masculine pronoun on the card.
      expect(tip, tip).not.toMatch(/[^ى] الخصم|(عليه|حاصره|هاجمه|اسحبه)(?![؀-ۿ])|يصل/);
    });
  });
});

describe("TowerDamageTracker", () => {
  it("credits a tower's HP drop to the card that attacked it", () => {
    const b = createBattle();
    const tracker = new TowerDamageTracker();
    tracker.observe(b);
    const tower = b.entities.find((e) => e.side === "player" && e.kind === "princess-tower")!;
    tracker.noteEvent(
      { type: "attack", kind: "troop", cardId: "giant", ranged: false, x: tower.x, y: tower.y - 1, targetX: tower.x, targetY: tower.y },
      b.time,
    );
    tower.hp -= 300;
    b.time += 0.5;
    tracker.observe(b);
    expect(tracker.bySide.enemy.giant).toBeCloseTo(300);
    expect(tracker.bySide.player).toEqual({});
    // A destroyed tower's remaining HP is credited too.
    tracker.noteEvent({ type: "spell", side: "enemy", cardId: "fireball", x: tower.x, y: tower.y }, b.time);
    const left = tower.hp;
    b.entities = b.entities.filter((e) => e !== tower);
    tracker.observe(b);
    expect((tracker.bySide.enemy.giant ?? 0) + (tracker.bySide.enemy.fireball ?? 0)).toBeCloseTo(300 + left);
    // The stats snapshot copies the table.
    const s = buildResultStats(b, "player", tracker.bySide);
    tracker.reset();
    expect(s.towerDamage.enemy.giant).toBeGreaterThan(300);
    expect(tracker.bySide.enemy).toEqual({});
  });
});

// ---- battle-clarity: the HUD explains goals, tiebreaks and refusals ------------

const towers = (b: BattleState, side: "player" | "enemy") =>
  b.entities.filter((e) => e.side === side && (e.kind === "princess-tower" || e.kind === "king-tower"));

describe("challenge goal clock", () => {
  it("counts down a survive goal; the tutorial and other modes keep the match clock", () => {
    expect(challengeClock(45)).toEqual({ kind: "survive", seconds: 45 });
    expect(challengeClock(1e9)).toBe(MATCH_CLOCK); // the guided first battle
    expect(challengeClock(Number.NaN)).toBe(MATCH_CLOCK);
    expect(challengeClock(undefined)).toBe(MATCH_CLOCK);
    expect(challengeClock(0)).toBe(MATCH_CLOCK);
  });

  it("shows SURVIVE 0:45 counting down to the win", () => {
    const b = createBattle();
    const clock = challengeClock(45);
    const start = hudModel(b, "player", 0, clock);
    expect(start.survive).toBe(true);
    expect(start.clockText).toBe(`${tr("SURVIVE", "اصمد")} ${fmtTime(45)}`);
    b.time = 10.2;
    expect(hudModel(b, "player", 0, clock).clockText.endsWith(fmtTime(35))).toBe(true);
    b.time = 50;
    expect(hudModel(b, "player", 0, clock).clockText.endsWith(fmtTime(0))).toBe(true);
    // The match clock is untouched by default.
    b.time = 10;
    const normal = hudModel(b, "player");
    expect(normal.survive).toBe(false);
    expect(normal.clockText).toBe(fmtTime(BATTLE_DURATION - 10));
  });

  it("states the goal and explains the ending", () => {
    expect(goalText(45)).toContain(fmtTime(45));
    const clock = challengeClock(45);
    const won = createBattle();
    won.time = 45;
    won.result = { winner: "player", playerCrowns: 0, enemyCrowns: 0 };
    expect(resultReason(won, "player", clock)).toBe(tr("You held on!", "صمدت حتى النهاية!"));

    const lost = createBattle();
    const fallen = towers(lost, "player").find((t) => t.kind === "princess-tower")!;
    lost.entities = lost.entities.filter((e) => e !== fallen);
    lost.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 1 };
    expect(resultReason(lost, "player", clock)).toBe(
      tr("A tower fell! Keep every tower standing", "سقط برج! أبقِ كل أبراجك قائمة"),
    );

    // A forfeit with every tower standing is not blamed on a tower.
    const quit = createBattle();
    quit.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 0 };
    expect(resultReason(quit, "player", clock)).toBeNull();
    expect(resultReason(createBattle(), "player", clock)).toBeNull(); // still playing
  });
});

describe("tiebreak", () => {
  /** A 0-0 match about to run out of overtime, with the given weakest-tower HP. */
  function tiedAtTheWire(playerHp: number, enemyHp: number): BattleState {
    const b = createBattle();
    b.overtime = true;
    b.time = BATTLE_DURATION + OVERTIME_DURATION - 0.01;
    towers(b, "player").find((t) => t.kind === "princess-tower")!.hp = playerHp;
    towers(b, "enemy").find((t) => t.kind === "princess-tower")!.hp = enemyHp;
    return b;
  }

  it("keeps a chip under the clock for the whole phase: x2 Sparks, then x3 Sparks and the rule that wins", () => {
    const b = createBattle();
    expect(hudModel(b, "player").chip).toBeNull();
    b.time = 120;
    const last = hudModel(b, "player").chip!;
    expect(last).toEqual(phaseChip("double", b));
    expect(last.head).toBe(tr("x2 Sparks", `الشرارات ×${fmtNum(2)}`));
    // The same object frame to frame, so the HUD only redraws on a change.
    b.time = 150;
    expect(hudModel(b, "player").chip).toBe(last);
    b.overtime = true;
    b.time = BATTLE_DURATION + 5;
    const ot = hudModel(b, "enemy").chip!;
    expect(ot.kind).toBe("overtime");
    expect(ot.head).toBe(tr("x3 Sparks", `الشرارات ×${fmtNum(3)}`));
    expect(ot.sub).toBe(tr("Next tower wins!", "أسقط برجًا لتفوز!"));
    b.result = { winner: "draw", playerCrowns: 0, enemyCrowns: 0 };
    expect(hudModel(b, "player").chip).toBeNull();
  });

  it("shows no phase chip over a challenge's survive goal", () => {
    const b = createBattle();
    b.time = 130;
    expect(hudModel(b, "player", 0, { kind: "survive", seconds: 45 }).chip).toBeNull();
  });

  it("hints at the rule under the clock during overtime only", () => {
    const b = createBattle();
    expect(hudModel(b, "player").hint).toBeNull();
    b.overtime = true;
    b.time = BATTLE_DURATION + 5;
    expect(hudModel(b, "player").hint).toBe(overtimeHint());
    expect(overtimeHint()).toBe(tr("Tie? Weakest tower loses", "تعادل؟ يخسر صاحب أضعف برج"));
    b.result = { winner: "draw", playerCrowns: 0, enemyCrowns: 0 };
    expect(hudModel(b, "player").hint).toBeNull();
  });

  it("explains a result decided on tower HP with both numbers, from either seat", () => {
    const b = tiedAtTheWire(404, 1200);
    tick(b, 1 / 30);
    expect(b.result?.winner).toBe("enemy"); // the sim's own tiebreak
    expect(weakestTowerHp(b, "player")).toBe(404);
    expect(tiebreakInfo(b, "player")).toEqual({ mine: 404, theirs: 1200 });
    expect(tiebreakInfo(b, "enemy")).toEqual({ mine: 1200, theirs: 404 });
    const text = resultReason(b, "player")!;
    expect(text).toBe(tiebreakText({ mine: 404, theirs: 1200 }));
    expect(text).toContain(fmtNum(404));
    expect(text).toContain(fmtNum(1200));
  });

  it("explains a draw the same way", () => {
    const b = tiedAtTheWire(900, 900);
    tick(b, 1 / 30);
    expect(b.result?.winner).toBe("draw");
    expect(resultReason(b, "player")).toBe(tiebreakText({ mine: 900, theirs: 900 }));
  });

  it("stays quiet for crowns, forfeits and running matches", () => {
    const crowns = createBattle();
    crowns.overtime = true;
    crowns.time = BATTLE_DURATION + OVERTIME_DURATION;
    crowns.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(tiebreakInfo(crowns, "player")).toBeNull();
    const forfeit = createBattle();
    forfeit.time = 100;
    forfeit.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 0 };
    expect(tiebreakInfo(forfeit, "player")).toBeNull();
    expect(resultReason(forfeit, "player")).toBeNull();
    expect(tiebreakInfo(tiedAtTheWire(5, 9), "player")).toBeNull();
  });

  it("never shows a standing tower as 0 HP", () => {
    expect(tiebreakText({ mine: 0.3, theirs: 1999.2 })).toContain(fmtNum(1));
    expect(tiebreakText({ mine: 0.3, theirs: 1999.2 })).toContain(fmtNum(2000));
  });
});

describe("KING not ready", () => {
  it("counts the seconds until the ability is charged", () => {
    const b = createBattle(undefined, undefined, {}, 1, {}, { player: "rally" });
    b.player.abilityCharge = 0.5;
    expect(abilitySecondsLeft(b, "player")).toBe(28); // 27.5 s of a 55 s meter, rounded up
    b.player.abilityCharge = 1;
    expect(abilitySecondsLeft(b, "player")).toBe(0);
    expect(abilitySecondsLeft(createBattle(), "player")).toBeNull();
    expect(chargingText(28)).toContain(fmtNum(28));
  });
});

describe("refused drops", () => {
  it("says 'your side only' for the shut enemy half and the river", () => {
    const b = createBattle();
    expect(badSpotReason(b, "player", b.player.hand.cards[0], 9, 8)).toBe("side");
    expect(badSpotReason(b, "player", "knight", 9, 8)).toBe("side");
    expect(badSpotReason(b, "player", "knight", 9, 16)).toBe("side"); // the river
    expect(badSpotText("side")).toBe(tr("Your side only!", "في جهتك فقط!"));
    // The guest's own half is the top one.
    expect(badSpotReason(b, "enemy", b.enemy.hand.cards[0], 9, 24)).toBe("side");
  });

  it("says 'too close to the King' inside the King's keep-clear of an opened lane", () => {
    const b = createBattle();
    const left = towers(b, "enemy").find((t) => t.kind === "princess-tower" && t.x < 9)!;
    b.entities = b.entities.filter((e) => e !== left); // the left lane opens
    expect(badSpotReason(b, "player", "knight", 3.5, 5)).toBeNull(); // clear of the king
    expect(badSpotReason(b, "player", "knight", 8, 4)).toBe("king"); // inside the king's buffer
    expect(badSpotText("king")).toBe(tr("Too close to the King!", "قريب جدًا من الملك!"));
    expect(badSpotText("tower")).toBe(tr("Too close to a tower!", "قريب جدًا من البرج!"));
  });

  it("once a lane is open, names the closed lane and the water", () => {
    const b = createBattle();
    b.entities = b.entities.filter((e) => !(e.side === "enemy" && e.kind === "princess-tower" && e.x < 9));
    expect(badSpotReason(b, "player", "knight", 13, 10)).toBe("lane");
    expect(badSpotReason(b, "player", "knight", 9, 16)).toBe("river");
    expect(badSpotReason(b, "player", "knight", 3.5, 16)).toBe("river"); // a bridge is still the river for troops
    expect(badSpotText("lane")).toBe(tr("Knock down this tower first!", "أسقط هذا البرج أولًا!"));
    expect(badSpotText("river")).toBe(tr("Not in the water!", "ليس في الماء!"));
  });

  it("mirrors the reasons for the online guest", () => {
    const b = createBattle();
    // The guest's left lane opens when the player's right princess falls (x > 9 on the board).
    b.entities = b.entities.filter((e) => !(e.side === "player" && e.kind === "princess-tower" && e.x > 9));
    b.enemy.hand = { cards: ["knight", "archers", "giant", "fireball"], queue: [] };
    const card: CardId = "knight";
    expect(badSpotReason(b, "enemy", card, 5, 22)).toBe("lane");
    expect(badSpotReason(b, "enemy", card, 10, 28)).toBe("king");
    expect(badSpotReason(b, "enemy", card, 13, 22)).toBeNull();
  });

  it("speaks the Digger's own rule: water off the bridges, tower and building bodies", () => {
    const b = createBattle();
    b.player.hand = { cards: ["digger", "knight", "cannon", "fireball"], queue: [] };
    expect(badSpotReason(b, "player", "digger", 8, 16)).toBe("river");
    expect(badSpotReason(b, "player", "digger", 3.5, 16)).toBeNull(); // on a bridge
    expect(badSpotReason(b, "player", "digger", 3.5, 6.5)).toBe("dig"); // an enemy princess
    expect(badSpotReason(b, "player", "digger", 3.5, 25.5)).toBe("dig"); // your own princess
    expect(badSpotText("dig")).toBe(tr("Can't dig here!", "لا يمكن الحفر هنا!"));
  });

  it("centres the label on the finger whenever it fits", () => {
    // A 90px label on a 390px phone: over the finger, even near the left lane.
    expect(dropHintCenterX(89.6, 90, 390)).toBe(89.6);
    expect(dropHintCenterX(86.5, 84, 360)).toBe(86.5);
    expect(dropHintCenterX(300, 90, 390)).toBe(300);
    // At an edge it slides in just enough to keep the gutter.
    expect(dropHintCenterX(10, 90, 390)).toBe(DROP_HINT_GUTTER + 45);
    expect(dropHintCenterX(385, 90, 390)).toBe(390 - DROP_HINT_GUTTER - 45);
    // A label wider than the screen less its gutters sits in the middle.
    expect(dropHintCenterX(20, 500, 360)).toBe(180);
    expect(dropHintCenterX(4, 0, 360)).toBe(DROP_HINT_GUTTER); // unmeasured: just the gutter
  });

  it("splits the spot from the elixir: too little elixir is 'wait', never 'no'", () => {
    expect(placeVerdict("ok")).toBe("yes");
    expect(placeVerdict("no-elixir")).toBe("wait");
    expect(placeVerdict("bad-spot")).toBe("no");
    expect(placeVerdict("finished")).toBeNull();
    expect(placeVerdict("not-in-hand")).toBeNull();
    expect(placeVerdict(null)).toBeNull();
    expect(PIP_SIZE).toEqual({ yes: 26, no: 34, wait: 30 });
  });

  it("lifts the pip above the pointer and keeps it on the field", () => {
    const field = { x: 5, y: 177, w: 379, h: 510 };
    expect(pipPlacement(200, 500, "touch", field, 26)).toEqual({ x: 200, y: 438 });
    expect(pipPlacement(200, 500, "pen", field, 26)).toEqual({ x: 200, y: 438 });
    expect(pipPlacement(200, 500, "mouse", field, 26)).toEqual({ x: 200, y: 460 });
    // Clamped inside the field's sides.
    expect(pipPlacement(6, 500, "touch", field, 34).x).toBe(5 + 17 + 2);
    expect(pipPlacement(383, 500, "touch", field, 34).x).toBe(5 + 379 - 17 - 2);
    // Near the top a finger's pip moves beside it, toward the middle.
    const near = pipPlacement(60, 200, "touch", field, 34);
    expect(near.x).toBe(60 + 17 + 30);
    expect(near.y).toBe(177 + 17 + 2); // max(field top, finger - 10)
    expect(pipPlacement(330, 190, "touch", field, 34)).toEqual({ x: 330 - 47, y: 177 + 17 + 2 });
    expect(pipPlacement(200, 240, "touch", field, 26)).toEqual({ x: 200 - 43, y: 230 });
    // A mouse's pip just stops at the top.
    expect(pipPlacement(60, 200, "mouse", field, 34)).toEqual({ x: 60, y: 177 + 17 + 2 });
  });

  it("sizes the lane label to its pocket and keeps it on the field", () => {
    const field = { x: 304, y: 59, w: 236, h: 317 };
    const box = lanePillBox({ x: 363, y: 200 }, { x: 304, y: 200 }, { x: 422, y: 200 }, field);
    expect(box).toEqual({ x: 363, y: 200, maxW: 110 });
    expect(lanePillBox({ x: 363, y: 40 }, { x: 304, y: 40 }, { x: 422, y: 40 }, field).y).toBe(59 + 24);
    expect(lanePillBox({ x: 363, y: 400 }, { x: 304, y: 400 }, { x: 422, y: 400 }, field).y).toBe(59 + 317 - 24);
    expect(laneLabelText()).toBe(tr("Drop troops here now!", "ضع جنودك هنا الآن!"));
  });

  it("breaks the label's words at the most even gap, in both editions", () => {
    expect(balancedLines("Drop troops here now!")).toEqual(["Drop troops", "here now!"]);
    expect(balancedLines("ضع جنودك هنا الآن!")).toEqual(["ضع جنودك", "هنا الآن!"]);
    expect(balancedLines("Go!")).toEqual(["Go!", ""]);
    expect(balancedLines("a  b")).toEqual(["a", "b"]);
  });

  it("measures the held card's preview around the pointer", () => {
    // A phone field: 18 tiles across 378 px (21 px a tile), 32 tiles down 512 px (16 px a tile).
    const field = { x: 6, y: 170, w: 378, h: 512 };
    // A troop: its ghost stands 1.5 tiles above the disc; the disc reaches half a tile below.
    expect(previewBox(100, 300, 0.55, true, field)).toEqual({ x: 100 - 16.8, y: 300 - 31.5, w: 33.6, h: 31.5 + 10.5 });
    // A Fireball's aim ring (2.5 tiles): wide, and shortened down the field by the camera's tilt.
    const ring = previewBox(100, 300, 2.5, false, field);
    expect(ring).toEqual({ x: 100 - 52.5, y: 300 - 40, w: 105, h: 80 });
  });

  it("steps the lane label off the held card's preview, to the top or bottom of its band", () => {
    // The phone's left pocket: label 150 x 51 centred at (100, 350); its band from 270 to 390.
    const box = { x: 100, y: 350 };
    const room = { top: 270, bottom: 390 };
    const W = 150;
    const H = 51;
    // Nothing held, or the preview elsewhere: the label stays put.
    expect(lanePillY(box, W, H, room, null)).toBe(350);
    expect(lanePillY(box, W, H, room, { x: 250, y: 330, w: 34, h: 42 })).toBe(350); // the other lane
    expect(lanePillY(box, W, H, room, { x: 80, y: 200, w: 34, h: 42 })).toBe(350); // above it, clear
    // A Knight's ghost right under it, low in the band: the label goes to the top.
    expect(lanePillY(box, W, H, room, { x: 83, y: 335, w: 34, h: 42 })).toBe(270 + H / 2);
    // High in the band: it goes to the bottom.
    expect(lanePillY(box, W, H, room, { x: 83, y: 300, w: 34, h: 42 })).toBe(390 - H / 2);
    // Too big to clear (a Fireball ring): whichever end hides less of it.
    expect(lanePillY(box, W, H, room, { x: 48, y: 280, w: 105, h: 80 })).toBe(390 - H / 2);
    expect(lanePillY(box, W, H, room, { x: 48, y: 300, w: 105, h: 80 })).toBe(270 + H / 2);
    // A band no taller than the label (landscape, before the fit): nowhere to go.
    expect(lanePillY(box, W, 130, room, { x: 83, y: 335, w: 34, h: 42 })).toBe(350);
    // Unmeasured (w or h 0): stays put.
    expect(lanePillY(box, 0, 0, room, { x: 83, y: 335, w: 34, h: 42 })).toBe(350);
    // Always inside the band.
    for (let py = 250; py <= 420; py += 5) {
      const y = lanePillY(box, W, H, room, { x: 83, y: py, w: 34, h: 42 });
      expect(y === 350 || (y - H / 2 >= room.top && y + H / 2 <= room.bottom)).toBe(true);
    }
  });

  it("has nothing to say for good spots, spells and cards not in hand", () => {
    const b = createBattle();
    expect(badSpotReason(b, "player", "knight", 9, 24)).toBeNull();
    expect(badSpotReason(b, "player", "fireball", -3, 8)).toBeNull();
    expect(badSpotReason(b, "player", "pekka", 9, 8)).toBeNull();
  });
});

describe("lossCheer: one thing that went well, after a loss", () => {
  const base = (): ResultStats => buildResultStats(createBattle(), "player");

  it("names the crowns taken first", () => {
    const s = { ...base(), towerDamage: { player: { knight: 900 }, enemy: {} } };
    expect(lossCheer(s, "player", 1, 2)).toBe(tr("You took 1 crown!", "أخذت تاجًا واحدًا!"));
    expect(lossCheer(s, "player", 2, 3)).toBe(tr("You took 2 crowns!", "أخذت تاجين!"));
  });

  it("with no crown: the damage done to their towers, in the edition's digits", () => {
    const s = { ...base(), towerDamage: { player: { knight: 300.4, archers: 120 }, enemy: { giant: 2000 } } };
    expect(lossCheer(s, "player", 0, 1)).toBe(
      tr(`You hit their towers for ${fmtNum(420)} damage!`, `ألحقتَ بأبراجهم ضررًا قدره ${fmtNum(420)}!`),
    );
    // The guest's own towers' damage is keyed by its own side.
    expect(lossCheer(s, "enemy", 0, 1)).toContain(fmtNum(2000));
  });

  it("groups a four-digit number in Classic too (1,520, as card info does)", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k === "cr-clone-arena-theme" ? "normal" : null),
      setItem: () => {},
      removeItem: () => {},
    });
    try {
      const classic = await import("./hudModel");
      const s = { ...classic.buildResultStats(createBattle(), "player"), towerDamage: { player: { knight: 1520 }, enemy: {} } };
      expect(classic.lossCheer(s, "player", 0, 1)).toBe("You hit their towers for 1,520 damage!");
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it("no tower touched: the card that fought hardest", () => {
    const s = { ...base(), leaders: [{ id: "knight" as CardId, damage: 640 }] };
    expect(lossCheer(s, "player", 0, 2)).toBe(
      tr(`Your ${cardDisplayName("knight")} fought bravely!`, `بطاقة ${cardDisplayName("knight")} قاتلت بشجاعة!`),
    );
  });

  it("a survive challenge says how long the towers held", () => {
    expect(lossCheer(base(), "player", 0, 1, 38.6)).toBe(tr(`You held on for ${fmtTime(38)}!`, `صمدت مدة ${fmtTime(38)}!`));
    // A quick exit (under ten seconds) gets the usual line instead.
    expect(HELD_ON_CHEER_SECONDS).toBe(10);
    expect(lossCheer(base(), "player", 0, 1, 5)).toBe(tr("Your King tower stood strong!", "صمد برج ملكك!"));
  });

  it("nothing played: a King tower still standing, else a kind word", () => {
    expect(lossCheer(base(), "player", 0, 1)).toBe(tr("Your King tower stood strong!", "صمد برج ملكك!"));
    expect(lossCheer(base(), "player", 0, 3)).toBe(tr("Every battle makes you stronger!", "كل معركة تجعلك أقوى!"));
  });

  it("never mocks, never counts down, and the Arabic has no Latin letters or digits", () => {
    const lines = [
      lossCheer(base(), "player", 1, 2),
      lossCheer(base(), "player", 2, 3),
      lossCheer({ ...base(), towerDamage: { player: { knight: 75 }, enemy: {} } }, "player", 0, 1),
      lossCheer(base(), "player", 0, 1),
      lossCheer(base(), "player", 0, 3),
    ];
    for (const l of lines) {
      expect(l).not.toMatch(/[A-Za-z0-9]/); // Node runs the Golden Age edition
      expect(l.endsWith("!")).toBe(true);
    }
  });
});
