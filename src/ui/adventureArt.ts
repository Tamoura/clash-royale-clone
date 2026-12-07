/**
 * The Adventure Trail's pictures (S38): each Gatekeeper's portrait, the
 * small banner mark, and the trail's path.
 *
 * The portraits are drawn here in the troop cards' portrait style: a
 * character from the chest up, a little turned, with a big friendly head,
 * flat toy colours with one shade, a dark ink outline, in front of their
 * own place. Each edition has its own six: Classic's keep the place their
 * gate stands in (a lighthouse keeper, a lavender farmer, a treehouse
 * builder, a boat mender, a ranger, a lantern owl); the Golden Age's are invented people at their
 * work (a date-palm farmer, a caravan leader, a coppersmith, a master dyer,
 * a falconer, a lantern maker). Every Golden Age woman wears a full head
 * cover with her face open; everyone is dressed modestly. No writing, no
 * crescent, no star, no sign, and nothing behind a head that reads as a
 * halo: the backdrop is sky and land.
 *
 * Plain SVG strings: no canvas, nothing fetched, the same on every tablet.
 */
import type { GatekeeperId, MarkId } from "../content/adventure";

const INK = "#1a1030";
const W = 'stroke="#1a1030" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
const THIN = 'stroke="#1a1030" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"';

/** Skin tones (each portrait picks one). */
const SKIN = { light: "#f1c9a5", medium: "#d9a066", tan: "#c68642", deep: "#8d5524" } as const;
type Skin = keyof typeof SKIN;

/** The backdrop: a sky over the character's own land, in a rounded frame. */
function backdrop(sky: string, land: string, extra = ""): string {
  return (
    `<rect x="1" y="1" width="98" height="98" rx="14" fill="${sky}"/>` +
    extra +
    `<path fill="${land}" d="M1 74q24 -10 50 -4t48 -2V85q0 14 -14 14H15Q1 99 1 85z"/>`
  );
}

/** The shoulders and chest in a robe or coat, with an open collar in `collar`. */
function body(cloth: string, shade: string, collar: string): string {
  return (
    `<path fill="${cloth}" ${W} d="M16 100q0 -26 20 -32h28q20 6 20 32z"/>` +
    `<path fill="${shade}" d="M64 68q20 6 20 32H66q4 -16 -2 -32z" opacity="0.55"/>` +
    `<path fill="${collar}" ${THIN} d="M42 68l8 12 8 -12z"/>`
  );
}

/** A face: two kind eyes with a glint, small brows, a nose, a smile and warm cheeks. */
function face(skin: string, cx = 50, cy = 46): string {
  return (
    `<circle fill="${INK}" cx="${cx - 7}" cy="${cy}" r="2.6"/>` +
    `<circle fill="${INK}" cx="${cx + 7}" cy="${cy}" r="2.6"/>` +
    `<circle fill="#fff" cx="${cx - 6.2}" cy="${cy - 1}" r="0.9"/>` +
    `<circle fill="#fff" cx="${cx + 7.8}" cy="${cy - 1}" r="0.9"/>` +
    `<path fill="none" ${THIN} d="M${cx - 10} ${cy - 5}q3 -2 6 0M${cx + 4} ${cy - 5}q3 -2 6 0"/>` +
    `<path fill="none" stroke="${shadeOf(skin)}" stroke-width="1.6" stroke-linecap="round" d="M${cx} ${cy + 1}q2 3 0 4.5"/>` +
    `<path fill="none" ${THIN} d="M${cx - 5} ${cy + 8}q5 4 10 0"/>` +
    `<circle fill="#e8707a" opacity="0.35" cx="${cx - 11}" cy="${cy + 6}" r="3"/>` +
    `<circle fill="#e8707a" opacity="0.35" cx="${cx + 11}" cy="${cy + 6}" r="3"/>`
  );
}

/** A darker tone of a skin, for the nose and the shade. */
function shadeOf(skin: string): string {
  switch (skin) {
    case SKIN.light:
      return "#d9a27c";
    case SKIN.medium:
      return "#b77d45";
    case SKIN.tan:
      return "#9c6630";
    default:
      return "#6a3d17";
  }
}

/** A head (big, round, the troop cards' proportions) with its shade on one side. */
function head(skin: Skin, cx = 50, cy = 44): string {
  const c = SKIN[skin];
  return (
    `<rect fill="${c}" ${W} x="${cx - 6}" y="${cy + 14}" width="12" height="12" rx="3"/>` +
    `<ellipse fill="${c}" ${W} cx="${cx}" cy="${cy}" rx="19" ry="21"/>` +
    `<path fill="${shadeOf(c)}" opacity="0.45" d="M${cx + 10} ${cy - 17}q10 8 8 20q-2 12 -12 18q8 -16 4 -38z"/>`
  );
}

/** A wound head wrap (a turban): the cloth over the top of the head, with folds and a band. */
function turban(cloth: string, band: string, cy = 44): string {
  return (
    `<path fill="${cloth}" ${W} d="M29 ${cy - 2}q-2 -26 21 -27q23 1 21 27q-10 -7 -21 -7t-21 7z"/>` +
    `<path fill="none" ${THIN} d="M33 ${cy - 12}q17 -9 34 0M36 ${cy - 20}q14 -6 28 0"/>` +
    `<path fill="${band}" ${THIN} d="M30 ${cy - 4}q20 -8 40 0l-1 4q-19 -7 -38 0z"/>`
  );
}

/**
 * A full head cover (every Golden Age woman): the cloth goes round the head
 * and down to the shoulders, and only the face shows, framed by its hem.
 */
function headCover(cloth: string, hem: string, skin: Skin): string {
  const c = SKIN[skin];
  return (
    `<path fill="${cloth}" ${W} d="M27 48q-3 -32 23 -33q26 1 23 33l5 22q-28 9 -56 0z"/>` +
    `<path fill="${shadeOf(cloth === "#2f3f8f" ? SKIN.deep : SKIN.tan)}" opacity="0.18" d="M62 20q13 8 11 28l5 22q-6 2 -12 3q6 -26 -4 -53z"/>` +
    `<ellipse fill="${c}" stroke="${hem}" stroke-width="3" cx="50" cy="47" rx="14.5" ry="16.5"/>` +
    `<ellipse fill="none" ${THIN} cx="50" cy="47" rx="16" ry="18"/>`
  );
}

/** A hood with a pointed top (Classic), a fringe of hair showing under it. */
function hood(cloth: string, hair: string): string {
  return (
    `<path fill="${cloth}" ${W} d="M26 50q-2 -30 24 -36q26 6 24 36l4 20q-28 8 -56 0z"/>` +
    `<path fill="${hair}" ${THIN} d="M33 38q8 -12 17 -9q9 -3 17 9q-9 -4 -17 -1q-8 -3 -17 1z"/>`
  );
}

/** A short beard round the chin, with a light smile showing through it. */
function beard(color: string): string {
  return `<path fill="${color}" ${W} d="M32 48q2 20 18 22q16 -2 18 -22q-4 8 -10 9q-8 -4 -16 0q-6 -1 -10 -9z"/>`;
}

/** The smile drawn again in a light tone, for a face with a dark beard. */
const BEARD_SMILE = `<path fill="#f6e3d0" stroke="#1a1030" stroke-width="1" d="M45 54q5 4 10 0q-5 1.5 -10 0z"/>`;

/** The finished portrait in an SVG, labelled for screen readers by its caller. */
function svg(parts: string): string {
  return `<svg class="adv-portrait-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${parts}</svg>`;
}

// ---- Classic ------------------------------------------------------------------------------

/** Hazel, the Lighthouse Keeper: a green hooded cloak, a brass spyglass, the sea and the Pebble Lighthouse behind. */
function hazel(): string {
  return svg(
    backdrop(
      "#bfe3f2",
      "#a9a296",
      // The sea, and the striped lighthouse on the far left (its bands sit inside its width).
      `<path fill="#5aa6d6" d="M1 64h98v12H1z"/>` +
        `<rect fill="#f6f1e6" ${THIN} x="8" y="30" width="9" height="36"/>` +
        `<rect fill="#c8323a" x="8.7" y="38" width="7.6" height="5"/><rect fill="#c8323a" x="8.7" y="50" width="7.6" height="5"/>` +
        `<rect fill="#fff2b0" ${THIN} x="9.5" y="24" width="6" height="6"/>` +
        `<path fill="#c8323a" ${THIN} d="M7.5 24h10l-5 -6z"/>`,
    ) +
      body("#3f8a3c", "#285526", "#f2ead8") +
      hood("#4f9d4a", "#7a4a26") +
      head("light", 50, 46).replace(/<rect[^>]*\/>/, "") +
      face(SKIN.light, 50, 48) +
      // The spyglass, held up on the right: a brass tube widening to its lens.
      `<path fill="#d9a441" ${W} d="M66 90l16 -22 7 5 -16 22z"/>` +
      `<path fill="#b8862a" ${W} d="M80 66l8 -3 5 4 -2 8z"/>` +
      `<path fill="#9ad3e6" ${THIN} d="M88 63.5l4.2 3.4"/>`,
  );
}

/** Flint, the Lavender Farmer: a wide-brimmed hat, a scarf, a bunch of lavender, the lavender rows behind. */
function flint(): string {
  return svg(
    backdrop(
      "#f6dcb0",
      "#8a6ac0",
      // Rows of lavender running to the hills.
      `<path fill="#a58ad8" d="M1 72q24 -8 50 -3t48 -2v4q-24 4 -48 2t-50 3z"/>`,
    ) +
      body("#a0663a", "#6e4424", "#e8c766") +
      head("tan") +
      face(SKIN.tan) +
      `<ellipse fill="#c49a5a" ${W} cx="50" cy="28" rx="30" ry="6"/>` +
      `<path fill="#c49a5a" ${W} d="M34 28q0 -16 16 -16t16 16z"/>` +
      `<path fill="#7a4a26" d="M34 25h32v3H34z"/>` +
      // A bunch of lavender held up on the left: green stems tied with a ribbon, purple heads.
      `<path fill="none" stroke="#4f7a3a" stroke-width="2" stroke-linecap="round" d="M24 98l-5 -24M24 98l0 -26M24 98l5 -24"/>` +
      `<ellipse fill="#9a6ad8" ${THIN} cx="18.6" cy="70" rx="2.6" ry="6"/>` +
      `<ellipse fill="#8a5ac8" ${THIN} cx="24" cy="67" rx="2.6" ry="6.4"/>` +
      `<ellipse fill="#9a6ad8" ${THIN} cx="29.4" cy="70" rx="2.6" ry="6"/>` +
      `<path fill="#e0455a" ${THIN} d="M20.5 88h7l-1 3h-5z"/>`,
  );
}

/** Cobb, the Treehouse Builder: a grey beard, a headband, a leather apron, a hammer, a treehouse in the woods behind. */
function cobb(): string {
  return svg(
    backdrop(
      "#cfe8d0",
      "#5f8f4a",
      // A treehouse in the trees on the left: a trunk under a little house, round leaves above.
      `<circle fill="#4f8a3c" cx="12" cy="20" r="11"/><circle fill="#5f9a46" cx="24" cy="16" r="9"/>` +
        `<rect fill="#7a5230" x="13" y="40" width="6" height="34"/>` +
        `<rect fill="#a8763e" ${THIN} x="5" y="30" width="20" height="11"/>` +
        `<path fill="#9a4a2a" ${THIN} d="M3 30h24l-12 -8z"/>`,
    ) +
      body("#5b6b7a", "#3a4652", "#f2ead8") +
      `<path fill="#7a4a26" ${W} d="M34 72h32v28H34z"/>` +
      head("light") +
      beard("#c9c3b8") +
      face(SKIN.light) +
      `<path fill="#c0392b" ${W} d="M31 34q19 -6 38 0v5q-19 -6 -38 0z"/>` +
      // The hammer, over the right shoulder.
      `<path fill="#8a5a2b" ${W} d="M72 98l8 -30h4l-6 30z"/>` +
      `<path fill="#7d8792" ${W} d="M72 62h20v10H72z"/>`,
  );
}

/** Wren, the Boat Mender: a cap with goggles, a work coat, a big wrench, the bay and a little boat behind. */
function wren(): string {
  return svg(
    backdrop(
      "#d7e6ff",
      "#e8f0f6",
      // The bay, and a little boat on it at the right, its sail up.
      `<path fill="#5a9ad0" d="M1 62h98v14H1z"/>` +
        `<path fill="#c8743a" ${THIN} d="M74 60h20l-3 6H77z"/>` +
        `<path fill="#f6f1e6" ${THIN} d="M84 59V42l9 17z"/>`,
    ) +
      body("#2f6f8f", "#1f4b61", "#e8c766") +
      head("deep") +
      `<path fill="#2b1a10" ${THIN} d="M31 46q-2 -10 4 -16l2 18z"/>` +
      face(SKIN.deep) +
      `<path fill="#e0a43a" ${W} d="M30 34q0 -18 20 -18t20 18z"/>` +
      `<path fill="#e0a43a" ${W} d="M66 32l12 2v3l-12 -1z"/>` +
      `<circle fill="#9ad3e6" ${W} cx="42" cy="32" r="5"/>` +
      `<circle fill="#9ad3e6" ${W} cx="58" cy="32" r="5"/>` +
      `<path fill="none" ${THIN} d="M47 32h6"/>` +
      // The wrench, held up on the left.
      `<path fill="#aab4be" ${W} d="M20 98l6 -26h5l-4 26z"/>` +
      `<path fill="#aab4be" ${W} d="M21 72q-6 -2 -6 -9l5 1 2 -4 -3 -4q8 -1 11 6t-3 10z"/>`,
  );
}

/** Juniper, the Ranger: a russet hooded cloak with a clasp, a long staff with leaves, snowy hills behind. */
function juniper(): string {
  return svg(
    backdrop("#d6ecff", "#5f8f5a", `<path fill="#a9c3d8" d="M1 66l20 -26 16 18 18 -28 22 30 22 -22v32H1z"/><path fill="#f4f8fb" d="M49 34l6 -4 6 8 -6 -2zM14 46l7 -6 4 5 -5 -1z"/>`) +
      body("#8a4f2a", "#5a3218", "#c9a36b") +
      hood("#9a5a30", "#2b1a10") +
      head("medium", 50, 46).replace(/<rect[^>]*\/>/, "") +
      face(SKIN.medium, 50, 48) +
      `<circle fill="#e8c766" ${THIN} cx="50" cy="72" r="3"/>` +
      // The staff with three leaves.
      `<path fill="none" stroke="#7a4a26" stroke-width="4" stroke-linecap="round" d="M82 98V40"/>` +
      `<path fill="none" ${THIN} d="M80 98V40"/>` +
      `<path fill="#6dbb5a" ${THIN} d="M82 44q10 -6 12 2q-8 4 -12 -2zM82 52q-10 -4 -12 3q8 3 12 -3zM82 38q4 -10 10 -6q-4 7 -10 6z"/>`,
  );
}

/** Lumen, the Lantern Owl: a round owl with ear tufts and big ringed eyes, holding a lantern. */
function lumen(): string {
  return svg(
    // A night sky with nothing in it: a pale dot there reads as a star.
    backdrop("#3b3f7a", "#5a4a7a") +
      // The body, an egg of soft feathers with a lighter front.
      `<path fill="#a8774a" ${W} d="M22 100q-4 -40 10 -58q18 -16 36 0q14 18 10 58z"/>` +
      `<path fill="#e6c99a" ${THIN} d="M36 100q-2 -30 14 -34q16 4 14 34z"/>` +
      `<path fill="none" ${THIN} d="M44 82q6 3 12 0M42 90q8 3 16 0"/>` +
      // Ear tufts.
      `<path fill="#a8774a" ${W} d="M32 40l-4 -14 12 8zM68 40l4 -14 -12 8z"/>` +
      // Big ringed eyes and a small beak.
      `<circle fill="#f4e3b8" ${W} cx="40" cy="50" r="10"/>` +
      `<circle fill="#f4e3b8" ${W} cx="60" cy="50" r="10"/>` +
      `<circle fill="${INK}" cx="41" cy="51" r="4.2"/>` +
      `<circle fill="${INK}" cx="61" cy="51" r="4.2"/>` +
      `<circle fill="#fff" cx="42.5" cy="49.4" r="1.4"/>` +
      `<circle fill="#fff" cx="62.5" cy="49.4" r="1.4"/>` +
      `<path fill="#e0a43a" ${THIN} d="M46 58h8l-4 7z"/>` +
      // The wing holds the lantern up on the right: a glass box with a brass
      // cap and ball, and two upright ribs (crossed ribs would draw a cross).
      `<path fill="#8a5f38" ${W} d="M70 70q12 0 16 -10l-4 -2q-6 6 -14 6z"/>` +
      `<path fill="none" ${THIN} d="M86 56v-6"/>` +
      `<rect fill="#ffd66b" ${W} x="80" y="60" width="13" height="16" rx="2"/>` +
      `<path fill="#c9962e" ${THIN} d="M79 60h15l-3 -4h-9z"/>` +
      `<circle fill="#c9962e" ${THIN} cx="86.5" cy="53" r="2.2"/>` +
      `<path fill="none" stroke="#c9962e" stroke-width="1.2" d="M84.3 60v16M88.7 60v16"/>`,
  );
}

// ---- Golden Age -----------------------------------------------------------------------------

/** Sami, a date-palm farmer: a white head wrap, a short beard, a basket of dates, a palm behind. */
function sami(): string {
  return svg(
    backdrop(
      "#ffe3a8",
      "#d8b06a",
      // A date palm on the left behind him.
      `<path fill="none" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round" d="M14 78q2 -24 -2 -44"/>` +
        `<path fill="#4f9d4a" ${THIN} d="M12 34q-10 -2 -10 6q6 -4 10 -6zM12 34q10 -6 16 0q-8 -2 -16 0zM12 34q-4 -10 4 -12q-2 6 -4 12z"/>`,
    ) +
      body("#e9dcc2", "#c4b291", "#8a6a3a") +
      head("tan") +
      beard("#3a2414") +
      face(SKIN.tan) +
      BEARD_SMILE +
      turban("#f6f1e4", "#c9962e") +
      // The basket of dates in his hands.
      `<path fill="#c49a5a" ${W} d="M58 82h28l-4 16H62z"/>` +
      `<path fill="none" ${THIN} d="M60 88h24M61 93h22"/>` +
      `<circle fill="#7a3418" ${THIN} cx="64" cy="80" r="3"/><circle fill="#8f3c1b" ${THIN} cx="71" cy="78.5" r="3"/><circle fill="#7a3418" ${THIN} cx="78" cy="80" r="3"/>`,
  );
}

/** Reem, a caravan leader: an indigo head cover, a long coat, a staff with a little bell; a camel behind. */
function reem(): string {
  return svg(
    backdrop(
      "#ffd9a0",
      "#e0b070",
      // The camel peeking in on the right: a long neck, its head turned to her.
      `<path fill="#c08a52" ${W} d="M99 99V66q-2 -14 -10 -20l-6 8q8 6 8 16V99z"/>` +
        `<path fill="#c08a52" ${W} d="M92 46q-2 -8 -12 -8q-10 0 -14 6q-1 5 4 6q8 1 14 2q8 0 8 -6z"/>` +
        `<path fill="#a8744a" ${THIN} d="M86 39l3 -6 3 7z"/>` +
        `<circle fill="${INK}" cx="82" cy="43" r="1.4"/>` +
        `<path fill="none" ${THIN} d="M68 48q2 1 4 0"/>`,
    ) +
      body("#2f3f8f", "#1e2a61", "#c9962e") +
      headCover("#2f3f8f", "#c9962e", "medium") +
      face(SKIN.medium, 50, 46) +
      // The staff with a brass bell, held on the left.
      `<path fill="none" stroke="#7a4a26" stroke-width="4" stroke-linecap="round" d="M20 98V46"/>` +
      `<path fill="#c9962e" ${THIN} d="M15 56q5 -10 10 0v4H15z"/>` +
      `<path fill="none" ${THIN} d="M20 46v4"/>`,
  );
}

/** Jad, a coppersmith: a dark cloth cap, a leather apron, a hammer and a shining copper pot. */
function jad(): string {
  return svg(
    backdrop("#ffcfa0", "#a0603a") +
      body("#5a6b5a", "#3b473b", "#e9dcc2") +
      `<path fill="#7a4a26" ${W} d="M34 72h32v28H34z"/>` +
      head("medium") +
      face(SKIN.medium) +
      `<path fill="#3a3550" ${W} d="M31 34q0 -16 19 -17q19 1 19 17q-19 -5 -38 0z"/>` +
      `<path fill="none" ${THIN} d="M34 28q16 -6 32 0"/>` +
      // The copper pot on the left, the hammer on the right.
      `<path fill="#d07a3c" ${W} d="M10 78h28v10q0 9 -14 9T10 88z"/>` +
      `<rect fill="#e89058" ${W} x="8" y="74" width="32" height="5" rx="2"/>` +
      `<path fill="none" ${W} d="M8 82h-3M40 82h3"/>` +
      `<path fill="#f0a86a" opacity="0.8" d="M14 81h4v10h-4z"/>` +
      `<path fill="#8a5a2b" ${W} d="M72 98l8 -30h4l-6 30z"/>` +
      `<path fill="#7d8792" ${W} d="M73 62h18v9H73z"/>`,
  );
}

/** Yasmin, a master dyer: a teal head cover, a long dress, skeins of dyed yarn on a stick. */
function yasmin(): string {
  return svg(
    backdrop("#e6f2ff", "#b6a07a") +
      body("#7a3e8f", "#4f2860", "#e8c766") +
      headCover("#1f8f86", "#e8c766", "light") +
      face(SKIN.light, 50, 46) +
      // The dyeing stick with three skeins: saffron, crimson and indigo.
      `<path fill="none" stroke="#8a5a2b" stroke-width="3.5" stroke-linecap="round" d="M58 76h38"/>` +
      `<path fill="#e8b020" ${THIN} d="M64 76h7v16q-3.5 3 -7 0z"/>` +
      `<path fill="#c0392b" ${THIN} d="M74 76h7v18q-3.5 3 -7 0z"/>` +
      `<path fill="#2f3f8f" ${THIN} d="M84 76h7v14q-3.5 3 -7 0z"/>`,
  );
}

/** Rami, a falconer: a brown head wrap, a short beard, a falcon on his gloved arm. */
function rami(): string {
  return svg(
    backdrop("#cfe8ff", "#a8b878") +
      body("#e9dcc2", "#c4b291", "#7a4a26") +
      head("tan") +
      beard("#2b1a10") +
      face(SKIN.tan) +
      BEARD_SMILE +
      turban("#8a5a2b", "#e9dcc2") +
      // The leather glove up on the right, and the falcon standing on it.
      `<path fill="#a0663a" ${W} d="M66 98l4 -22h12l2 22z"/>` +
      `<path fill="#8a7a66" ${W} d="M70 76q-4 -14 6 -22q10 -2 12 8q2 8 -6 14z"/>` +
      `<path fill="#e6dccb" ${THIN} d="M74 64q4 -2 8 2q-2 8 -6 8q-3 -4 -2 -10z"/>` +
      `<circle fill="#8a7a66" ${W} cx="82" cy="52" r="6"/>` +
      `<circle fill="${INK}" cx="84" cy="51" r="1.5"/>` +
      `<path fill="#e0a43a" ${THIN} d="M87 52l5 2 -5 2z"/>` +
      `<path fill="#6e6152" ${THIN} d="M70 70q-6 6 -6 14l6 -4z"/>`,
  );
}

/** Dalia, a lantern maker: a rose head cover, a lantern with a brass ball top glowing in her hands. */
function dalia(): string {
  return svg(
    // A night sky with nothing in it: a pale dot there reads as a star.
    backdrop("#3b3f7a", "#6a4a7a") +
      body("#2f6f6a", "#1f4b48", "#e8c766") +
      headCover("#b04a6a", "#e8c766", "deep") +
      face(SKIN.deep, 50, 46) +
      // The lantern: a warm glass body, diamond panes, a brass cap with a ball and a ring.
      `<circle fill="#ffd66b" opacity="0.35" cx="74" cy="84" r="16"/>` +
      `<path fill="#ffd66b" ${W} d="M66 76h16l2 16H64z"/>` +
      `<path fill="none" stroke="#c9962e" stroke-width="1.3" d="M74 76l5 8 -5 8 -5 -8z"/>` +
      `<path fill="#c9962e" ${THIN} d="M64 76h20l-4 -6H68z"/>` +
      `<circle fill="#c9962e" ${THIN} cx="74" cy="66" r="2.6"/>` +
      `<path fill="#c9962e" ${THIN} d="M63 92h22v4H63z"/>`,
  );
}

const CLASSIC: Readonly<Record<GatekeeperId, () => string>> = {
  gk1: hazel,
  gk2: flint,
  gk3: cobb,
  gk4: wren,
  gk5: juniper,
  gk6: lumen,
};

const GOLDEN: Readonly<Record<GatekeeperId, () => string>> = {
  gk1: sami,
  gk2: reem,
  gk3: jad,
  gk4: yasmin,
  gk5: rami,
  gk6: dalia,
};

/** A Gatekeeper's portrait (SVG markup) in an edition (`golden`: the Golden Age). */
export function gatekeeperPortrait(id: GatekeeperId, golden: boolean): string {
  return (golden ? GOLDEN : CLASSIC)[id]();
}

/** Every portrait, both editions (the tests' guards look at each one). */
export function allPortraits(): string[] {
  const ids = Object.keys(CLASSIC) as GatekeeperId[];
  return [...ids.map((id) => CLASSIC[id]()), ...ids.map((id) => GOLDEN[id]())];
}

// ---- Banner marks ---------------------------------------------------------------------------

/** The colour of each mark's little banner once earned. */
const MARK_COLOR: Readonly<Record<MarkId, string>> = {
  towers: "#3fa34d",
  crowns: "#f2c14e",
  cards: "#4aa3df",
  hard: "#9b59d0",
};

/**
 * A small banner mark: a pennant with a swallow tail on a short pole, in
 * the mark's colour once earned, an empty outline until then. Plain shapes.
 */
export function markArt(id: MarkId, earned: boolean): string {
  const fill = earned ? MARK_COLOR[id] : "none";
  const stroke = earned ? INK : "#8a8399";
  return (
    `<svg class="adv-mark-art${earned ? " is-earned" : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">` +
    `<path fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" d="M6 3v19"/>` +
    `<path fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" d="M7 4h13l-4 5 4 5H7z"/>` +
    `</svg>`
  );
}
