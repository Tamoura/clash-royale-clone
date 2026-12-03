/**
 * Character Studio: design your one champion card (how strong it is, its
 * powers and its look) with a live 3D preview and a computed Sparks price.
 * Round 5 (S29): presets are picture cards, the number sliders are three
 * picture steps (small, medium, big) that store exact values, the
 * drop-downs are big chips, and the preview is the champion as the battle
 * builds it. A champion saved before the steps loads and saves unchanged.
 */
import * as THREE from "three";
import type { AppCtx } from "../../app/ctx";
import {
  CHAMPION_LIMITS,
  CHAMPION_PALETTE,
  MAX_CHAMPION_COST,
  championCostInfo,
  deleteChampion,
  hasSavedChampion,
  loadChampion,
  normalizeChampion,
  saveChampion,
  type ChampionDef,
  type FaceMood,
  type Headgear,
  type WeaponKind,
} from "../../game/customcard";
import { clampDeckToOwned, ownedSet } from "../../meta/progress";
import { invalidatePortrait } from "../../render3d/cardportraits";
import { animateKitTroop, castLoaded, castReady, championBake, forgetChampionBake, makeChampionUnit, type KitUnit } from "../../render3d/cast/index";
import { animateTroop, buildChampionRig, type TroopRig } from "../../render3d/characters3d";
import { disposeDeep } from "../../render3d/scene3d";
import { on } from "../../app/hooks";
import { button, segmented } from "../components";
import { fmtNum, measureAr, sparksAr, sparksEn, tr } from "../i18n";
import { icon, type IconName } from "../icons";
import { reducedMotion } from "../prefs";
import { PACE_ICON } from "./cardStats";
import { ask, mountSubscreen } from "./frame";
import {
  FACE_CHOICES,
  HEADGEAR_CHOICES,
  PRESETS,
  REACH_CHOICES,
  SPEED_CHOICES,
  STUDIO_STEPS,
  WEAPON_CHOICES,
  applyPreset,
  nearestStep,
  stepOf,
  surprise,
  withStep,
  type StepIndex,
  type StepStat,
} from "./studioSteps";

// ---- Character Studio ----------------------------------------------------
// Design a card: pick stats, capabilities, and a look. Elixir cost is not
// chosen — it's computed live from what the design can do (customcard.ts).

let studioAnim = 0;
let studioCleanup: (() => void) | null = null;

export function openStudio(ctx: AppCtx): void {
  buildStudio(ctx, loadChampion());
}

// Leaving the Studio by any route stops its preview renderer.
on("screen", (s) => {
  if (s.id !== "studio") closeStudio();
});

function closeStudio(): void {
  cancelAnimationFrame(studioAnim);
  studioCleanup?.();
  studioCleanup = null;
}

function buildStudio(ctx: AppCtx, def: ChampionDef): void {
  const { meta } = ctx;
  closeStudio();
  let cur = normalizeChampion(def);

  const saveBtn = button({
    variant: "cta",
    size: "lg",
    icon: "save",
    label: tr("Save champion", "احفظ البطل"),
    onClick: () => {
      cur.name = cur.name.trim() || "Champion";
      if (!saveChampion(cur)) return; // over budget: the guardrail refused
      invalidatePortrait("champion");
      if (!meta.profile.owned.includes("champion")) {
        meta.profile = { ...meta.profile, owned: [...meta.profile.owned, "champion"] };
      }
      ctx.persistProfile();
      closeStudio();
      ctx.openDeckPicker({ mode: "deck" }); // slot it straight into the deck
    },
  });
  const saveLabel = saveBtn.querySelector<HTMLElement>(".ui-btn__label")!;
  const footer = document.createElement("div");
  footer.appendChild(saveBtn);

  let pickerRoot: HTMLElement = document.createElement("div");
  mountSubscreen(ctx, {
    id: "studio",
    title: tr("Champion Studio", "ورشة البطل"),
    footer,
    onLeave: closeStudio,
    build: (body) => {
      body.classList.add("v2-studio");
      pickerRoot = body;
    },
  });

  const hint = document.createElement("p");
  hint.className = "v2-hint";
  hint.textContent = hasSavedChampion()
    ? tr("You have one champion. Saving replaces it.", "لديك بطل واحد. الحفظ يستبدله.")
    : tr(
        "Design your one champion. The stronger it is, the more sparks it costs.",
        "صمّم بطلك الواحد. كلما زادت قوته زادت كلفته من الشرارات.",
      );
  pickerRoot.appendChild(hint);

  const wrap = document.createElement("div");
  wrap.className = "studio-wrap";
  pickerRoot.appendChild(wrap);

  // -- Live 3D preview + computed cost --------------------------------
  const previewPane = document.createElement("div");
  previewPane.className = "studio-preview";
  wrap.appendChild(previewPane);

  const costBadge = document.createElement("div");
  costBadge.className = "studio-cost";
  costBadge.title = tr("Cost in Sparks: worked out from the design", "الكلفة بالشرارات: محسوبة من التصميم");
  previewPane.appendChild(costBadge);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(230, 250);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  previewPane.appendChild(renderer.domElement);

  const summary = document.createElement("div");
  summary.className = "studio-summary";
  previewPane.appendChild(summary);

  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x4a5070, 1.3);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff2d8, 2.2);
  key.position.set(3, 5, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb6ff, 1.2);
  rim.position.set(-4, 3, -3);
  scene.add(rim);
  const pivot = new THREE.Group();
  scene.add(pivot);
  const camera = new THREE.PerspectiveCamera(30, 230 / 250, 0.1, 30);

  // The preview is the champion as the battle builds it (S29): the cast
  // character from the same variant and bake once the pack is in, and the
  // procedural rig for a flyer (the battle keeps it for flyers too) or
  // until the pack arrives.
  let unit: KitUnit | null = null;
  let rig: TroopRig | null = null;
  let shownKey = "";
  /** Bakes this visit made for looks never saved: dropped when the look changes or the Studio closes. */
  const madeHere = new Set<string>();
  const savedKey = (): string | null => (hasSavedChampion() ? championBake(loadChampion())?.key ?? null : null);
  const forgetUnsaved = (k: string | null): void => {
    if (!k || !madeHere.has(k) || k === savedKey()) return;
    madeHere.delete(k);
    forgetChampionBake(k);
  };
  let unitKey: string | null = null;
  /** Take the shown model down; its bake goes too unless the next model uses it (`keep`). */
  function dropModel(keep: string | null = null): void {
    if (unit) {
      pivot.remove(unit.group);
      disposeDeep(unit.group);
      unit = null;
      if (unitKey !== keep) forgetUnsaved(unitKey);
      unitKey = null;
    }
    if (rig) {
      pivot.remove(rig.group);
      disposeDeep(rig.group);
      rig = null;
    }
  }
  function rebuildModel(): void {
    const bake = championBake(cur);
    const k = `${castLoaded() ? "cast" : "rig"}|${bake?.key ?? ""}|${cur.abilities.flying}|${previewLookKey(cur)}`;
    if (k === shownKey) return;
    shownKey = k;
    dropModel(bake?.key ?? null);
    const kit = makeChampionUnit(cur);
    let h: number;
    if (kit && bake) {
      if (!bake.baked) madeHere.add(bake.key);
      unit = kit;
      unitKey = bake.key;
      kit.group.rotation.y = 0;
      pivot.add(kit.group);
      h = kit.height;
    } else {
      rig = buildChampionRig(cur);
      pivot.add(rig.group);
      h = (rig.hover ?? 0) + rig.height;
    }
    // The cast's bright palettes wash out under the rigs' studio light: softer for them (as on card portraits).
    const k2 = unit ? 0.72 : 1;
    hemi.intensity = 1.3 * k2;
    key.intensity = 2.2 * k2;
    rim.intensity = 1.2 * k2;
    camera.position.set(0, h * 0.62, h * 2.5);
    camera.lookAt(0, h * 0.5, 0);
  }

  // Reduced motion: a still three-quarter view, standing.
  const calm = reducedMotion();
  let walking = !calm;
  const t0 = performance.now();
  let last = t0;
  const loop = (): void => {
    studioAnim = requestAnimationFrame(loop);
    const now = performance.now();
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (unit) animateKitTroop(unit, { moving: walking, attacking: false, cooldown: 1, hitSpeed: cur.hitSpeed, rate: 1, frozen: false }, dt);
    else if (rig) animateTroop(rig, { moving: walking, swing: 0, time: t, phase: 0 });
    pivot.rotation.y = calm ? 0.55 : 0.55 + t * 0.5;
    renderer.render(scene, camera);
  };
  loop();
  studioCleanup = () => {
    dropModel();
    // Every look tried here and not saved: its bake goes too.
    for (const k of [...madeHere]) forgetUnsaved(k);
    renderer.dispose();
  };
  // The pack may still be loading: the cast character takes over when it lands.
  let open = true;
  const prevCleanup = studioCleanup;
  studioCleanup = () => {
    open = false;
    prevCleanup();
  };
  void castReady().then((ok) => {
    if (open && ok) {
      shownKey = "";
      rebuildModel();
    }
  });

  // -- Controls --------------------------------------------------------
  const controls = document.createElement("div");
  controls.className = "studio-controls";
  wrap.appendChild(controls);

  const refreshers: (() => void)[] = [];
  function refresh(): void {
    cur = normalizeChampion(cur);
    const info = championCostInfo(cur);
    // Over budget: show the HONEST price in red: a design worth more
    // than the Sparks bar can pay is blocked, never discounted to 10.
    costBadge.textContent = fmtNum(info.overBudget ? info.raw : info.cost);
    costBadge.classList.toggle("over", info.overBudget);
    const speedName: Record<ChampionDef["speed"], [string, string]> = {
      slow: ["slow", "بطيء"],
      medium: ["medium", "متوسط"],
      fast: ["fast", "سريع"],
    };
    // The Arabic lines take the Arabic comma between their parts, never
    // " · ": that dot is the shape of the Arabic zero (٠), so "٢٦٠ · ضرر"
    // read as ٢٦٠٠ (card info does the same: "١٤٠، كل ٣ ثوانٍ").
    const bits = [
      tr(
        `${cur.count > 1 ? `×${fmtNum(cur.count)} · ` : ""}${fmtNum(cur.hp)} health · ${fmtNum(cur.damage)} damage`,
        `${cur.count > 1 ? `×${fmtNum(cur.count)}، ` : ""}${fmtNum(cur.hp)} صحة، ${fmtNum(cur.damage)} ضرر`,
      ),
      tr(
        `every ${fmtNum(Number(cur.hitSpeed.toFixed(1)))} s · ${cur.range <= 1 ? "close up" : `reach ${fmtNum(cur.range)}`} · ${speedName[cur.speed][0]}`,
        `كل ${measureAr(Number(cur.hitSpeed.toFixed(1)), "second", "acc")}، ${cur.range <= 1 ? "قريب" : `المدى ${fmtNum(cur.range)}`}، ${speedName[cur.speed][1]}`,
      ),
    ];
    const caps = Object.entries(cur.abilities)
      .filter(([, on]) => on)
      .map(([k]) => capText(k as keyof ChampionDef["abilities"]));
    if (caps.length) bits.push(caps.join(tr(" · ", "، ")));
    if (info.overBudget) {
      bits.push(
        `<span class="studio-warning">` +
          tr(
            `Worth ${sparksEn(info.raw)}, but the bar only holds ${fmtNum(MAX_CHAMPION_COST)}. Pick smaller to save.`,
            `يستحق ${sparksAr(info.raw, "acc")}، والحد الأقصى ${fmtNum(MAX_CHAMPION_COST)}. اختر الأصغر للحفظ.`,
          ) +
          `</span>`,
      );
    }
    summary.innerHTML = bits.map((b) => `<div>${b}</div>`).join("");
    saveBtn.disabled = info.overBudget;
    saveLabel.textContent = info.overBudget
      ? tr(`Too powerful (worth ${fmtNum(info.raw)})`, `قوي جدًا (${fmtNum(info.raw)})`)
      : tr("Save champion", "احفظ البطل");
    for (const r of refreshers) r();
    rebuildModel();
  }

  /** A titled row of choices (a group, not a <label>: a tap on its title never presses a choice). */
  function group(label: string, cls = ""): HTMLElement {
    const r = document.createElement("div");
    r.className = `studio-row studio-row--choices${cls ? ` ${cls}` : ""}`;
    r.setAttribute("role", "group");
    r.setAttribute("aria-label", label);
    const l = document.createElement("span");
    l.className = "studio-row__label";
    l.textContent = label;
    r.appendChild(l);
    controls.appendChild(r);
    return r;
  }

  function heading(text: string): void {
    const h = document.createElement("div");
    h.className = "studio-section";
    h.textContent = text;
    controls.appendChild(h);
  }

  // Name.
  {
    const r = document.createElement("label");
    r.className = "studio-row";
    const l = document.createElement("span");
    l.textContent = tr("Name", "الاسم");
    r.appendChild(l);
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = CHAMPION_LIMITS.nameLength;
    input.value = cur.name;
    input.addEventListener("input", () => {
      cur.name = input.value || "Champion"; // name never affects the price
    });
    r.appendChild(input);
    controls.appendChild(r);
  }

  // One-tap starting points as picture cards. Surprise makes a random
  // design from the choices on screen (a sparkle: there are no dice).
  heading(tr("Pick a hero type", "اختر نوع البطل"));
  {
    const cards = document.createElement("div");
    cards.className = "studio-preset-cards";
    for (const p of PRESETS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `studio-preset studio-preset--${p.id}`;
      b.dataset.preset = p.id;
      b.innerHTML = `<span class="studio-preset__pic">${icon(p.icon)}</span>`;
      const name = document.createElement("span");
      name.className = "studio-preset__name";
      name.textContent = tr(...p.name);
      b.appendChild(name);
      b.addEventListener("click", (e) => {
        e.preventDefault();
        cur = p.id === "surprise" ? surprise(cur) : applyPreset(cur, p.id);
        refresh();
      });
      cards.appendChild(b);
    }
    controls.appendChild(cards);
  }

  // The sliders as three picture steps: small, medium, big. Each step is an
  // exact stored value (studioSteps.ts); an older champion's value between
  // steps stays as it is, with the nearest step outlined.
  heading(tr("How strong?", "ما مدى قوته؟"));
  function steps(stat: StepStat, label: string, opts: readonly { label: string; icon: IconName }[]): void {
    const r = group(label, `studio-row--steps studio-steps--${stat}`);
    const valueOf = (): number => cur[stat];
    const seg = segmented<number>({
      options: opts.map((o, i) => ({ value: i, label: o.label, icon: o.icon })),
      value: stepOf(stat, valueOf()) ?? -1,
      ariaLabel: label,
      onChange: (i) => {
        cur = withStep(cur, stat, i as StepIndex);
        refresh();
      },
    });
    seg.classList.add("studio-steps");
    refreshers.push(() => {
      const exact = stepOf(stat, valueOf());
      seg.setValue(exact ?? -1);
      const near = exact === null ? nearestStep(stat, valueOf()) : -1;
      seg.querySelectorAll<HTMLButtonElement>(".ui-seg__opt").forEach((b, i) => {
        b.classList.toggle("is-near", i === near);
        if (i === near) {
          b.tabIndex = 0;
          b.setAttribute("aria-description", tr("Close to your champion's own value", "قريب من قيمة بطلك"));
        } else b.removeAttribute("aria-description");
      });
    });
    r.appendChild(seg);
  }
  const SIZES: [string, string][] = [
    ["Small", "صغير"],
    ["Medium", "متوسط"],
    ["Big", "كبير"],
  ];
  // How many: the picture draws the number (one figure, three, five), so a
  // child who reads the picture and not the digit still sees 1, 3 or 5.
  const COUNT_ICON: readonly IconName[] = ["person", "people-3", "people-5"];
  steps("count", tr("How many", "كم واحدًا"), STUDIO_STEPS.count.map((n, i) => ({ label: fmtNum(n), icon: COUNT_ICON[i] })));
  steps("hp", tr("Health", "الصحة"), SIZES.map(([en, ar]) => ({ label: tr(en, ar), icon: "heart" as IconName })));
  steps("damage", tr("Damage", "الضرر"), SIZES.map(([en, ar]) => ({ label: tr(en, ar), icon: "sword" as IconName })));
  steps("hitSpeed", tr("Hits", "الضربات"), [
    { label: tr("Slow", "بطيئة"), icon: "turtle" },
    { label: tr("Medium", "متوسطة"), icon: "boot" },
    { label: tr("Fast", "سريعة"), icon: "rabbit" },
  ]);

  /** A drop-down's choices as big chips. */
  function chips<T extends string | number>(label: string, cls: string, options: readonly { value: T; text: string; icon?: IconName }[], get: () => T, set: (v: T) => void): void {
    const r = group(label, `studio-row--chips ${cls}`);
    const seg = segmented<T>({
      options: options.map((o) => ({ value: o.value, label: o.text, icon: o.icon })),
      value: get(),
      ariaLabel: label,
      onChange: (v) => {
        set(v);
        refresh();
      },
    });
    seg.classList.add("studio-chips");
    refreshers.push(() => seg.setValue(get()));
    r.appendChild(seg);
  }

  chips<number>(
    tr("Reach", "المدى"),
    "studio-chips--reach",
    REACH_CHOICES.map((n) =>
      n <= 1
        ? { value: n, text: tr("Close up", "قريب"), icon: "sword" as IconName }
        : { value: n, text: tr(`${fmtNum(n)} tiles`, measureAr(n, "tile")), icon: "bow" as IconName },
    ),
    () => cur.range,
    (v) => (cur.range = v),
  );
  chips<ChampionDef["speed"]>(
    tr("Speed", "السرعة"),
    "studio-chips--speed",
    SPEED_CHOICES.map((v) => ({ value: v, text: tr(...SPEED_TEXT[v]), icon: PACE_ICON[v] })),
    () => cur.speed,
    (v) => (cur.speed = v),
  );

  // Powers: each one priced into the Sparks cost.
  heading(tr("Powers (each costs more Sparks)", "القدرات (كل قدرة تزيد الشرارات)"));
  const capsGrid = document.createElement("div");
  capsGrid.className = "studio-caps";
  controls.appendChild(capsGrid);
  for (const cap of Object.keys(cur.abilities) as (keyof ChampionDef["abilities"])[]) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "studio-cap v2-toggle";
    chip.innerHTML = icon(CAP_ICON[cap]);
    chip.appendChild(document.createElement("span")).textContent = capText(cap);
    chip.addEventListener("click", () => {
      if (chip.disabled) return;
      cur.abilities[cap] = !cur.abilities[cap];
      refresh();
    });
    refreshers.push(() => {
      // Pierce needs reach; flyers ignore the river on their own.
      const off = (cap === "pierce" && cur.range <= 1) || (cap === "jumpsRiver" && cur.abilities.flying);
      if (off) cur.abilities[cap] = false;
      chip.disabled = off;
      chip.setAttribute("aria-pressed", String(cur.abilities[cap]));
      chip.classList.toggle("off", off);
    });
    capsGrid.appendChild(chip);
  }

  // Looks: free, never priced.
  heading(tr("Look (free!)", "المظهر (مجاني!)"));

  function swatches(label: string, get: () => number, set: (v: number) => void): void {
    const r = group(label);
    const rowEl = document.createElement("div");
    rowEl.className = "studio-swatches";
    for (const c of CHAMPION_PALETTE) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "studio-swatch v2-swatch";
      b.style.setProperty("--swatch", `#${c.toString(16).padStart(6, "0")}`);
      b.setAttribute("aria-label", `${label} #${c.toString(16).padStart(6, "0")}`);
      b.addEventListener("click", (e) => {
        e.preventDefault();
        set(c);
        refresh();
      });
      refreshers.push(() => {
        b.classList.toggle("sel", get() === c);
        b.setAttribute("aria-pressed", String(get() === c));
      });
      rowEl.appendChild(b);
    }
    r.appendChild(rowEl);
  }
  swatches(tr("Outfit", "الزي"), () => cur.look.body, (v) => (cur.look.body = v));
  swatches(tr("Trim", "الزخرفة"), () => cur.look.trim, (v) => (cur.look.trim = v));

  chips<ChampionDef["look"]["headgear"]>(
    tr("Headgear", "غطاء الرأس"),
    "studio-chips--look",
    HEADGEAR_CHOICES.map((v) => ({ value: v, text: tr(...HEADGEAR_TEXT[v]) })),
    () => cur.look.headgear,
    (v) => (cur.look.headgear = v),
  );
  chips<ChampionDef["look"]["weapon"]>(
    tr("Weapon", "السلاح"),
    "studio-chips--look",
    WEAPON_CHOICES.map((v) => ({ value: v, text: tr(...WEAPON_TEXT[v]) })),
    () => cur.look.weapon,
    (v) => (cur.look.weapon = v),
  );
  chips<ChampionDef["look"]["mood"]>(
    tr("Face", "الوجه"),
    "studio-chips--look",
    FACE_CHOICES.map((v) => ({ value: v, text: tr(...FACE_TEXT[v]) })),
    () => cur.look.mood,
    (v) => (cur.look.mood = v),
  );

  {
    const r = group(tr("Preview", "المعاينة"));
    const b = document.createElement("button");
    b.type = "button";
    b.className = "studio-walk v2-chipbtn";
    const paint = (): void => {
      b.innerHTML = icon(walking ? "pause" : "play");
      b.appendChild(document.createElement("span")).textContent = walking ? tr("Walking", "يمشي") : tr("Standing", "واقف");
    };
    paint();
    b.addEventListener("click", (e) => {
      e.preventDefault();
      walking = !walking;
      paint();
    });
    r.appendChild(b);
  }

  // Delete the (single) champion after a confirm: it leaves the save,
  // the collection and the deck.
  if (hasSavedChampion()) {
    const delBtn = button({
      variant: "ghost",
      icon: "trash",
      label: tr("Delete champion", "احذف البطل"),
      onClick: async () => {
        const ok = await ask({
          title: tr("Delete your champion?", "حذف بطلك؟"),
          body: tr("It leaves your collection and your deck. This cannot be undone.", "سيُزال من كل بطاقاتك ومن تشكيلتك. لا يمكن التراجع."),
          okLabel: tr("Delete", "احذف"),
          cancelLabel: tr("Keep it", "أبقِه"),
          danger: true,
        });
        if (!ok) return;
        deleteChampion();
        invalidatePortrait("champion");
        const owned = meta.profile.owned.filter((id) => id !== "champion");
        meta.playerDeck = clampDeckToOwned(
          meta.playerDeck.filter((id) => id !== "champion"),
          ownedSet(owned),
        );
        meta.profile = { ...meta.profile, owned, deck: meta.playerDeck };
        ctx.persistProfile();
        closeStudio();
        ctx.openHome();
      },
    });
    delBtn.classList.add("studio-delete");
    pickerRoot.appendChild(delBtn);
  }

  refresh();
}

/** The look a preview shows (the bake key covers the cast; the rig also draws the face). */
function previewLookKey(d: ChampionDef): string {
  const l = d.look;
  return `${l.body}:${l.trim}:${l.headgear}:${l.weapon}:${l.mood}:${d.count}:${d.range}`;
}

const SPEED_TEXT: Record<ChampionDef["speed"], [string, string]> = {
  slow: ["Slow", "بطيء"],
  medium: ["Medium", "متوسط"],
  fast: ["Fast", "سريع"],
};
const HEADGEAR_TEXT: Record<Headgear, [string, string]> = {
  helmet: ["Helmet", "خوذة"],
  hood: ["Hood", "قلنسوة"],
  crown: ["Crown", "تاج"],
  horns: ["Horns", "قرون"],
  turban: ["Turban", "عمامة"],
  none: ["None", "بدون"],
};
const WEAPON_TEXT: Record<WeaponKind, [string, string]> = {
  sword: ["Sword", "سيف"],
  axe: ["Axe", "فأس"],
  hammer: ["Hammer", "مطرقة"],
  spear: ["Spear", "رمح"],
  bow: ["Bow", "قوس"],
  staff: ["Staff", "عصا"],
  none: ["Fists", "قبضات"],
};
const FACE_TEXT: Record<FaceMood, [string, string]> = {
  brave: ["Brave", "شجاع"],
  angry: ["Angry", "غاضب"],
  cute: ["Cute", "لطيف"],
  wicked: ["Wicked", "شرير"],
  calm: ["Calm", "هادئ"],
};

const CAP_ICON: Record<keyof ChampionDef["abilities"], IconName> = {
  flying: "wing",
  targetsAir: "target",
  splash: "burst",
  charge: "bolt",
  stun: "sparkle",
  chill: "snow",
  pierce: "arrow",
  jumpsRiver: "wave",
  deathBomb: "bomb",
  buildingsOnly: "tower",
  summoner: "skull",
};

function capText(cap: keyof ChampionDef["abilities"]): string {
  const labels: Record<keyof ChampionDef["abilities"], [string, string]> = {
    flying: ["Flies", "يطير"],
    targetsAir: ["Hits air", "يضرب الجو"],
    splash: ["Splash", "ضرر منطقة"],
    charge: ["Charge (2x)", "شحنة (×٢)"],
    stun: ["Stunning hits", "ضربات صاعقة"],
    chill: ["Chilling hits", "ضربات مجمّدة"],
    pierce: ["Piercing shots", "سهام خارقة"],
    jumpsRiver: ["River jump", "قفز النهر"],
    deathBomb: ["Bursts when it falls", "انفجار عند السقوط"],
    buildingsOnly: ["Building hunter (cheaper!)", "صائد المباني (أرخص!)"],
    summoner: ["Summons skeletons", "يستدعي المشاة"],
  };
  return tr(labels[cap][0], labels[cap][1]);
}
