const MOD = "pokerole-wild";
const t = (key, data) => data ? game.i18n.format(`PKWILD.${key}`, data) : game.i18n.localize(`PKWILD.${key}`);
const esc = (s) => foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? "");
const P = () => CONFIG.POKEROLE;
const loc = (map, key) => game.i18n.localize(map?.[key] ?? key);

export const RANK_COLORS = {
  starter: "#d9d9d9", rookie: "#e3350d", standard: "#3b78c4", advanced: "#f2c12e",
  expert: "#3fae6a", ace: "#3a3a3a", master: "#7b3fb5", champion: "#d4a017"
};

const STYLE_ICONS = {
  physical: "fa-solid fa-hand-fist",
  special: "fa-solid fa-wand-sparkles",
  mixed: "fa-solid fa-yin-yang"
};

const OPTION_ICONS = {
  moves: "fa-solid fa-bolt",
  attributes: "fa-solid fa-dumbbell",
  skills: "fa-solid fa-star",
  social: "fa-solid fa-heart",
  nature: "fa-solid fa-venus-mars",
  ability: "fa-solid fa-gem",
  refill: "fa-solid fa-heart-pulse"
};

const VIDEO = /\.(webm|mp4|m4v|ogv)(\?.*)?$/i;

export function portrait(src, cls = "") {
  if (!src) return `<span class="pkwild-portrait ${cls} empty"><i class="fa-solid fa-paw"></i></span>`;
  return VIDEO.test(src)
    ? `<video class="pkwild-portrait ${cls}" src="${esc(src)}" autoplay loop muted playsinline></video>`
    : `<img class="pkwild-portrait ${cls}" src="${esc(src)}" alt="">`;
}

export function imageOf(target) {
  const doc = target?.document ?? target;
  return doc?.texture?.src ?? target?.actor?.img ?? target?.img ?? "";
}

function rankBall(rank) {
  return `<span class="pkwild-ball" style="--ball:${RANK_COLORS[rank] ?? "#999"}"></span>`;
}

export function dialogContent(targets, opts, { dex = false } = {}) {
  const ranks = P().ranks.filter(r => r !== "none");
  const shown = targets.slice(0, 12);
  const more = targets.length - shown.length;

  const party = shown.map(x => `<div class="pkwild-member" data-tooltip="${esc(x.name ?? x.actor?.name)}">
      ${portrait(imageOf(x))}</div>`).join("")
    + (more > 0 ? `<div class="pkwild-member more">+${more}</div>` : "");

  const radio = (name, value, inner, extraCls = "") =>
    `<label class="pkwild-chip ${extraCls}"><input type="radio" name="${name}" value="${value}" ${String(opts[name]) === String(value) ? "checked" : ""}><span>${inner}</span></label>`;

  const rankChips = radio("rank", "recommended", `<i class="fa-solid fa-book"></i> ${t("Dialog.RankRecommended")}`, "wide")
    + ranks.map(r => radio("rank", r, `${rankBall(r)} ${loc(P().i18n?.ranks, r)}`)).join("");

  const focus = [
    ["balanced", "fa-solid fa-scale-balanced", t("Dialog.FocusBalanced")],
    ["offense", "fa-solid fa-hand-fist", t("Dialog.FocusOffense")],
    ["defense", "fa-solid fa-shield-halved", t("Dialog.FocusDefense")]
  ].map(([v, icon, label]) => radio("focus", v, `<i class="${icon}"></i> ${label}`)).join("");

  const extra = [["0-0", t("Dialog.ExtraNone")], ["1-1", "1"], ["1-2", "1–2"], ["1-3", "1–3"], ["2-3", "2–3"]]
    .map(([v, label]) => radio("extra", v, label)).join("");

  const toggle = (name) => `<label class="pkwild-toggle">
      <input type="checkbox" name="${name}" ${opts[name] ? "checked" : ""}>
      <span class="pkwild-switch"></span>
      <i class="${OPTION_ICONS[name]}"></i><span class="label">${t(`Dialog.${name}`)}</span>
    </label>`;

  return `<div class="pkwild-dialog">
    <section class="pkwild-party">
      <div class="pkwild-members">${party}</div>
      <div class="pkwild-party-count"><i class="fa-solid fa-paw"></i> ${t("Dialog.Targets", { count: targets.length })}</div>
    </section>

    <section class="pkwild-section">
      <h4><i class="fa-solid fa-ranking-star"></i> ${t("Dialog.Rank")}</h4>
      <div class="pkwild-chips ranks">${rankChips}</div>
      <label class="pkwild-toggle compact">
        <input type="checkbox" name="spread" ${Number(opts.spread) > 0 ? "checked" : ""}>
        <span class="pkwild-switch"></span>
        <i class="fa-solid fa-shuffle"></i><span class="label">${t("Dialog.SpreadToggle")}</span>
      </label>
    </section>

    <section class="pkwild-section">
      <h4><i class="fa-solid fa-crosshairs"></i> ${t("Dialog.Focus")}</h4>
      <div class="pkwild-segment">${focus}</div>
      <p class="pkwild-hint">${t("Dialog.FocusHint")}</p>
    </section>

    ${dex ? `<section class="pkwild-section">
      <h4><i class="fa-solid fa-book-open"></i> ${t("Dialog.Extra")}</h4>
      <div class="pkwild-segment">${extra}</div>
      <p class="pkwild-hint">${t("Dialog.ExtraHint")}</p>
    </section>` : ""}

    <section class="pkwild-section">
      <h4><i class="fa-solid fa-sliders"></i> ${t("Dialog.What")}</h4>
      <div class="pkwild-toggles">
        ${["moves", "attributes", "skills", "social", "nature", "ability", "refill"].map(toggle).join("")}
      </div>
    </section>
  </div>`;
}

function moveChip(m) {
  const type = m.type || "none";
  const icon = m.extra ? `<i class="fa-solid fa-book-open"></i>` : "";
  const tip = [loc(P().i18n?.types, type), m.extra ? t("Chat.ExtraTooltip") : ""].filter(Boolean).join(" · ");
  return `<span class="pkwild-move type-${esc(type)}${m.extra ? " extra" : ""}" data-tooltip="${esc(tip)}">${icon}${esc(m.name)}</span>`;
}

function statsRow(plan) {
  const keys = P().attributes ?? ["strength", "dexterity", "vitality", "special", "insight"];
  return keys.map(k => {
    const label = loc(P().i18n?.attributes, k);
    return `<span class="pkwild-stat" data-tooltip="${esc(label)}"><b>${esc(label.slice(0, 3))}</b>${plan.attributes?.[k] ?? "–"}</span>`;
  }).join("");
}

function skillsRow(plan) {
  return Object.entries(plan.skills ?? {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<span class="pkwild-skill">${esc(loc(P().i18n?.skills, k))} <b>${v}</b></span>`)
    .join("");
}

export function summaryContent(results) {
  const cards = results.map(({ name, img, plan }) => {
    const rank = plan.rank;
    const notes = ["fewMoves", "noExtras"].filter(n => plan.notes.includes(n))
      .map(n => `<div class="pkwild-note"><i class="fa-solid fa-circle-info"></i> ${t(`Chat.${n === "fewMoves" ? "FewMoves" : "NoExtras"}`)}</div>`).join("");
    return `<article class="pkwild-mon" style="--rank:${RANK_COLORS[rank] ?? "#999"}">
      <div class="pkwild-mon-head">
        ${portrait(img, "small")}
        <div class="pkwild-mon-title">
          <strong>${esc(name)}</strong>
          <div class="pkwild-badges">
            <span class="pkwild-rank">${rankBall(rank)} ${esc(loc(P().i18n?.ranks, rank))}</span>
            <span class="pkwild-style" data-tooltip="${esc(t(`Style.${plan.style}`))}"><i class="${STYLE_ICONS[plan.style] ?? STYLE_ICONS.mixed}"></i> ${esc(t(`Style.${plan.style}`))}</span>
          </div>
        </div>
      </div>
      ${plan.moves?.length ? `<div class="pkwild-moves">${plan.moves.map(moveChip).join("")}</div>` : ""}
      <div class="pkwild-stats">${statsRow(plan)}</div>
      ${skillsRow(plan) ? `<div class="pkwild-skills">${skillsRow(plan)}</div>` : ""}
      ${notes}
    </article>`;
  }).join("");

  return `<div class="pkwild-summary">
    <header><i class="fa-solid fa-paw"></i> ${t("Chat.Title")} <span class="pkwild-count">${results.length}</span></header>
    ${cards}
  </div>`;
}
