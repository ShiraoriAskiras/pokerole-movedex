import { GameData, MODULE_ID, enabledEditions } from "./game-data.mjs";
import { HOST_ID } from "../../../scripts/merged/shared.mjs";

export { MODULE_ID };

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { renderTemplate } = foundry.applications.handlebars;

const TEMPLATE_MAIN = `modules/${HOST_ID}/parts/attackendex/templates/attacken-dex.hbs`;
const TEMPLATE_CARD = `modules/${HOST_ID}/parts/attackendex/templates/move-card.hbs`;
const ICON_PATH = "systems/pokerole/images/icons/moves";

const INDEX_FIELDS = [
  "img",
  "type",
  "system.type",
  "system.category",
  "system.target",
  "system.power",
  "system.accAttr1",
  "system.accAttr1var",
  "system.accSkill1",
  "system.accSkill1var",
  "system.dmgMod1",
  "system.dmgMod1var",
  "system.effect",
  "system.attributes",
  "system.heal",
  "system.source",
  "flags.babele.originalName"
];

const BASE_FLAGS = [
  "highCritical", "alwaysCrit", "lethal", "physicalRanged", "charge", "mustRecharge",
  "fistBased", "soundBased", "biteMove", "cutterMove", "windMove", "powderMove",
  "shieldMove", "destroyShield", "neverFail", "switcherMove", "recoil", "rampage",
  "doubleAction", "successiveActions", "userFaints", "resetTerrain",
  "resistedWithDefense", "ignoreDefenses", "maneuver", "projectileMove", "tripleAction"
];
const booleanFlags = () => [...new Set([...BASE_FLAGS, ...(CONFIG.POKEROLE?.moveFlags ?? [])])];

const TARGET_MIGRATIONS = {
  "User": "Self",
  "One Ally": "Ally",
  "User and Allies": "All Allies",
  "Battlefield (Foes)": "Foe's Battlefield",
  "Battlefield and Area": "Ally's Battlefield"
};

const BASE_CATEGORIES = ["physical", "special", "support"];

const NUMERIC_FLAGS = {
  priority: "reactionMove",
  latePriority: "lateReactionMove",
  accuracyReduction: "accuracyReduction"
};

const CATEGORY_ICONS = {
  physical: `${ICON_PATH}/physical.svg`,
  special: `${ICON_PATH}/special.svg`,
  support: `${ICON_PATH}/status.svg`
};

const typeIcon = (type) => `systems/pokerole/images/types/${!type || type === "none" ? "typeless" : type}.svg`;

const FLAG_ICONS = {
  priority: "reaction", latePriority: "late-reaction", accuracyReduction: "low-accuracy",
  lethal: "lethal", highCritical: "high-crit", charge: "charged", doubleAction: "double-action",
  tripleAction: "triple-action", successiveActions: "successive-action", mustRecharge: "recharge",
  neverFail: "never-fail", physicalRanged: "ranged", powderMove: "powder-move", rampage: "rampage",
  recoil: "recoil", shieldMove: "shield", soundBased: "sound", fistBased: "fist-move",
  biteMove: "bite-move", cutterMove: "cutter-move", windMove: "wind-move",
  projectileMove: "projectile-move", userFaints: "user-faints", switcherMove: "switcher-foe"
};
const flagIcon = (flag) => (FLAG_ICONS[flag] ? `${ICON_PATH}/${FLAG_ICONS[flag]}.png` : "");

const TARGET_ICONS = {
  "Foe": "target-foe", "Random Foe": "target-random-foe", "All Foes": "target-all-foes",
  "Self": "target-user", "Ally": "target-ally", "All Allies": "target-allies", "Area": "target-area",
  "Battlefield": "target-battlefield", "Foe's Battlefield": "target-battlefield-foes",
  "Ally's Battlefield": "target-battlefield"
};
const targetIcon = (target) => (TARGET_ICONS[target] ? `${ICON_PATH}/${TARGET_ICONS[target]}.png` : "");

const SORT_KEYS = ["type", "name", "power", "tm", "accuracy", "target"];

const METHOD_ORDER = { "level-up": 0, machine: 1, egg: 2, tutor: 3 };

const editionLabel = (group) => {
  const key = `ATTACKENDEX.Edition.${group}`;
  return game.i18n.has(key) ? game.i18n.localize(key) : titleCase(String(group ?? "").replace(/-/g, " "));
};

const editionShort = (edition) => {
  const key = `ATTACKENDEX.EditionShort.${edition}`;
  return game.i18n.has(key) ? game.i18n.localize(key) : editionLabel(edition);
};

const tmSortValue = (label) => {
  const match = /^(TM|TR|HM)(\d+)$/.exec(label ?? "");
  if (!match) return 99999;
  return ({ TM: 0, TR: 1000, HM: 2000 }[match[1]] ?? 3000) + Number(match[2]);
};

const t = (key) => game.i18n.localize(`ATTACKENDEX.${key}`);
const tf = (key, data) => game.i18n.format(`ATTACKENDEX.${key}`, data);
const esc = (value) => Handlebars.escapeExpression(value ?? "");
const titleCase = (value) => String(value ?? "").replace(/(^|\s)\S/g, (c) => c.toUpperCase());

function label(ownKey, systemGroup, value) {
  if (value === undefined || value === null || value === "") return "";
  const own = `ATTACKENDEX.${ownKey}.${value}`;
  if (game.i18n.has(own, false)) return game.i18n.localize(own);
  const systemKey = CONFIG.POKEROLE?.i18n?.[systemGroup]?.[value];
  if (systemKey) return game.i18n.localize(systemKey);
  if (game.i18n.has(own)) return game.i18n.localize(own);
  return titleCase(value);
}

const typeLabel = (type) => label("Type", "types", type);
const categoryLabel = (category) => String(category ?? "")
  .split("/")
  .map((part) => label("Category", "moveCategories", part.trim()))
  .join(" / ");
const categoryIcon = (category) => CATEGORY_ICONS[String(category ?? "").split("/")[0]] ?? "";
const targetLabel = (target) => label("Target", "targets", target);

function statLabel(stat) {
  if (!stat) return "";
  const key = String(stat).toLowerCase();
  const own = `ATTACKENDEX.Stat.${key}`;
  if (game.i18n.has(own, false)) return game.i18n.localize(own);
  const i18n = CONFIG.POKEROLE?.i18n ?? {};
  for (const group of ["attributes", "skills", "social", "extra"]) {
    if (i18n[group]?.[key]) return game.i18n.localize(i18n[group][key]);
  }
  return titleCase(stat);
}

const typeClass = (type) => `pkmn-type-${!type || type === "none" ? "typeless" : type}`;

function either(a, b) {
  if (a && b) return `${statLabel(a)} ${t("Or")} ${statLabel(b)}`;
  return statLabel(a || b);
}

function stripHtml(text) {
  return String(text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeMove(entry, source) {
  const s = entry.system ?? {};
  const attrs = s.attributes ?? {};
  const lower = (v) => (v ? String(v).toLowerCase() : null);

  const flags = booleanFlags().filter((flag) => attrs[flag]);
  for (const [flag, field] of Object.entries(NUMERIC_FLAGS)) {
    if (Number(attrs[field]) > 0) flags.push(flag);
  }
  if (s.heal?.type && s.heal.type !== "none") flags.push("heal");

  const move = {
    uuid: entry.uuid,
    name: entry.name ?? "",
    img: entry.img,
    type: s.type || "none",
    category: s.category || "support",
    target: TARGET_MIGRATIONS[s.target] ?? s.target ?? "",
    power: Number(s.power) || 0,
    accAttr: [lower(s.accAttr1), lower(s.accAttr1var)],
    accSkill: [lower(s.accSkill1), lower(s.accSkill1var)],
    dmg: [lower(s.dmgMod1), lower(s.dmgMod1var)],
    effect: stripHtml(s.effect),
    attrs,
    heal: s.heal ?? {},
    flags,
    sourceId: source.id,
    sourceLabel: source.label,
    bookSource: s.source ?? ""
  };
  move.categories = String(move.category).split("/").map((c) => c.trim()).filter(Boolean);
  move.accStats = [...move.accAttr, ...move.accSkill].filter(Boolean);
  move.accuracyText = [either(...move.accAttr), either(...move.accSkill)].filter(Boolean).join(" + ");

  const dmgText = either(...move.dmg);
  if (dmgText && move.power) move.damageText = `${dmgText} + ${move.power}`;
  else if (dmgText) move.damageText = dmgText;
  else move.damageText = move.power ? String(move.power) : "";

  move.originalName = entry.flags?.babele?.originalName ?? "";
  move.slug = GameData.moveKey(move.name, move.originalName);
  move.searchName = move.name.toLowerCase();
  move.searchEffect = move.effect.toLowerCase();
  return move;
}

export class AttackenDex extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "pokerole-attackendex",
    classes: ["pokerole-attackendex"],
    tag: "div",
    window: {
      title: "ATTACKENDEX.Title",
      icon: "fa-solid fa-book-open",
      resizable: true
    },
    position: {
      width: 1180,
      height: 760
    },
    actions: {
      toggleType: AttackenDex.#onToggleType,
      toggleCategory: AttackenDex.#onToggleCategory,
      toggleFlag: AttackenDex.#onToggleFlag,
      resetFilters: AttackenDex.#onResetFilters,
      sortBy: AttackenDex.#onSortBy,
      selectMove: AttackenDex.#onSelectMove,
      openSheet: AttackenDex.#onOpenSheet,
      postChat: AttackenDex.#onPostChat,
      addToActor: AttackenDex.#onAddToActor,
      reloadGameData: AttackenDex.#onReloadGameData,
      switchView: AttackenDex.#onSwitchView,
      pickTeamMember: AttackenDex.#onPickTeamMember,
      setPokeapiName: AttackenDex.#onSetPokeapiName
    }
  };

  static PARTS = {
    main: {
      template: TEMPLATE_MAIN,
      scrollable: [".pmdx-filters", ".pmdx-list", ".pmdx-detail"]
    }
  };

  static #instance = null;

  static get instance() {
    return this.#instance;
  }

  static async open(filters) {
    this.#instance ??= new this();
    if (filters) this.#instance.setFilters(filters);
    await this.#instance.render({ force: true });
    this.#instance.bringToFront?.();
    return this.#instance;
  }

  #moves = null;
  #sources = [];
  #selected = null;
  #filters = AttackenDex.#defaultFilters();
  #sort = { key: "name", dir: 1 };
  #gameLoading = null;
  #view = "all";
  #teamActorId = null;
  #learnIndex = new Map();

  static #defaultFilters() {
    return {
      text: "",
      searchEffect: false,
      types: new Set(),
      categories: new Set(),
      flags: new Set(),
      target: "",
      accStat: "",
      powerMin: null,
      powerMax: null,
      source: "",
      tmOnly: false,
      learnableBy: ""
    };
  }

  setFilters(filters = {}) {
    const f = this.#filters;
    if (filters.view) this.#view = filters.view === "team" ? "team" : "all";
    if (filters.actorId) this.#teamActorId = filters.actorId;
    for (const key of ["types", "categories", "flags"]) {
      if (Array.isArray(filters[key])) f[key] = new Set(filters[key]);
    }
    for (const key of ["text", "target", "accStat", "source", "powerMin", "powerMax", "searchEffect", "tmOnly", "learnableBy"]) {
      if (key in filters) f[key] = filters[key];
    }
  }

  refreshDetail() {
    if (this.rendered && this.#selected) this.#showDetail(this.#selected);
  }

  async reload() {
    this.#moves = null;
    this.#effectsTranslated = false;
    if (this.rendered) await this.render();
  }

  #effectsTranslated = false;
  #effectsLoading = null;

  #loadTranslatedEffects() {
    if (this.#effectsTranslated || this.#effectsLoading) return this.#effectsLoading;
    if (!game.modules.get("babele")?.active) {
      this.#effectsTranslated = true;
      return null;
    }
    this.#effectsLoading = (async () => {
      const byUuid = new Map((this.#moves ?? []).map((m) => [m.uuid, m]));
      const packIds = new Set((this.#moves ?? []).map((m) => m.sourceId).filter((id) => id !== "world"));
      for (const id of packIds) {
        const pack = game.packs.get(id);
        if (!pack) continue;
        try {
          const docs = await pack.getDocuments({ type: "move" });
          for (const doc of docs) {
            const move = byUuid.get(doc.uuid);
            const effect = stripHtml(doc.system?.effect);
            if (move && effect) {
              move.effect = effect;
              move.searchEffect = effect.toLowerCase();
            }
          }
        } catch (err) {
          console.warn(`${MODULE_ID} | Effekttexte aus ${id} konnten nicht geladen werden`, err);
        }
      }
      this.#effectsTranslated = true;
    })().finally(() => {
      this.#effectsLoading = null;
      this.#renderList();
    });
    return this.#effectsLoading;
  }

  editionsChanged() {
    GameData.refreshAll();
    this.#buildLearnIndex();
    if (this.rendered) this.render();
  }

  async teamChanged(actorId) {
    if (actorId) GameData.learnsets.delete(actorId);
    if (!this.rendered) return;
    await this.#loadGameData();
    this.render();
  }

  #loadGameData({ force = false } = {}) {
    if (this.#gameLoading) return this.#gameLoading;
    this.#gameLoading = (async () => {
      this.#updateGameStatus(true);
      if (force) await GameData.clearCache();
      await GameData.loadNames();
      for (const move of this.#moves ?? []) move.slug = GameData.moveKey(move.name, move.originalName);
      this.#movesBySlug = null;
      await Promise.all([GameData.loadTMs(), GameData.loadTeam()]);
      this.#buildLearnIndex();
    })().finally(() => {
      this.#gameLoading = null;
      this.#updateGameStatus(false);
      this.#renderList();
      this.refreshDetail();
    });
    return this.#gameLoading;
  }

  #buildLearnIndex() {
    const index = new Map();
    for (const actor of GameData.team()) {
      const learnset = GameData.learnsets.get(actor.id);
      if (learnset?.status !== "ok") continue;
      for (const [slug, methods] of Object.entries(learnset.moves)) {
        if (!index.has(slug)) index.set(slug, []);
        index.get(slug).push({ id: actor.id, name: actor.name, methods });
      }
    }
    this.#learnIndex = index;
  }

  #updateGameStatus(loading) {
    const element = this.element?.querySelector(".pmdx-gamedata");
    if (!element) return;
    let text;
    if (loading) {
      text = `<i class="fa-solid fa-spinner fa-spin" inert></i> ${esc(t("Game.Loading"))}`;
    } else {
      const parts = [];
      const allowed = enabledEditions();
      parts.push(tf("Game.Editions", { list: allowed.map(editionShort).join(", ") || "–" }));
      const unavailable = allowed.filter((e) => !GameData.editionAvailable(e));
      if (unavailable.length && GameData.learnsets.size) {
        parts.push(tf("Game.Unavailable", { list: unavailable.map(editionShort).join(", ") }));
      }
      if (!GameData.tms) parts.push(t("Game.TMError"));
      const team = GameData.team();
      if (team.length) {
        const loaded = team.map((a) => GameData.learnsets.get(a.id)).filter((l) => l?.status === "ok");
        parts.push(tf("Game.Team", { ok: loaded.length, total: team.length }));

      } else {
        parts.push(t("Game.NoTeam"));
      }
      text = `<span>${esc(parts.join(", "))}</span>
        <button type="button" class="pmdx-link-btn" data-action="reloadGameData">
          <i class="fa-solid fa-arrows-rotate" inert></i> ${esc(t("Game.Reload"))}
        </button>`;
    }
    element.innerHTML = text;
  }

  #methodText(methods, slug) {
    const byEdition = new Map();
    for (const method of methods) {
      if (!byEdition.has(method.g)) byEdition.set(method.g, []);
      byEdition.get(method.g).push(method);
    }
    const parts = [];
    for (const edition of enabledEditions()) {
      const list = byEdition.get(edition);
      if (!list) continue;
      const labels = [...list]
        .sort((a, b) => (METHOD_ORDER[a.m] ?? 9) - (METHOD_ORDER[b.m] ?? 9) || a.l - b.l)
        .map(({ m, l }) => {
          switch (m) {
            case "level-up": return l > 0 ? tf("Method.level", { level: l }) : t("Method.evolution");
            case "machine": return GameData.tmIn(edition, slug) || "TM";
            case "egg": return t("Method.egg");
            case "tutor": return t("Method.tutor");
            default: return titleCase(String(m ?? "").replace(/-/g, " "));
          }
        });
      parts.push(`${editionShort(edition)}: ${[...new Set(labels)].join(", ")}`);
    }
    return parts.join(" · ");
  }

  #teamRows(slug) {
    const learners = new Map((this.#learnIndex.get(slug) ?? []).map((e) => [e.id, e]));
    return GameData.team().map((actor) => {
      const learnset = GameData.learnsets.get(actor.id);
      const entry = learners.get(actor.id);
      let text;
      if (entry) {
        text = this.#methodText(entry.methods, slug);
      }
      else if (this.#gameLoading && !learnset) text = t("Game.Loading");
      else if (!learnset || learnset.status === "error") text = t("Team.Error");
      else if (learnset.status === "unknown") text = t("Team.Unknown");
      else if (learnset.status === "notInGame") text = t("Team.NotInGame");
      else text = t("Team.Cannot");
      return {
        id: actor.id,
        name: actor.name,
        img: actor.img,
        can: Boolean(entry),
        text,
        pokeapi: learnset?.pokemon ?? "",
        showPokeapi: Boolean(learnset?.pokemon) && learnset.status !== "ok",
        canEdit: actor.isOwner
      };
    });
  }

  async #loadMoves() {
    const moves = [];
    const sources = [];

    for (const pack of game.packs) {
      if (pack.documentName !== "Item" || !pack.visible) continue;
      let index;
      try {
        index = await pack.getIndex({ fields: INDEX_FIELDS });
      } catch (err) {
        console.warn(`${MODULE_ID} | Kompendium ${pack.collection} konnte nicht gelesen werden`, err);
        continue;
      }
      const source = { id: pack.collection, label: pack.title };
      let count = 0;
      for (const entry of index) {
        if (entry.type !== "move") continue;
        moves.push(normalizeMove({ ...entry, uuid: entry.uuid ?? pack.getUuid(entry._id) }, source));
        count++;
      }
      if (count) sources.push({ ...source, count });
    }

    const worldSource = { id: "world", label: t("WorldItems") };
    const worldMoves = game.items.filter((item) => item.type === "move" && item.visible);
    for (const item of worldMoves) {
      moves.push(normalizeMove({ ...item.toObject(), uuid: item.uuid }, worldSource));
    }
    if (worldMoves.length) sources.push({ ...worldSource, count: worldMoves.length });

    this.#moves = moves;
    this.#sources = sources;
    this.#movesBySlug = null;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (!this.#moves) await this.#loadMoves();
    const f = this.#filters;
    const moves = this.#moves;

    const typeKeys = Object.keys(CONFIG.POKEROLE?.i18n?.types ?? {});
    const presentTypes = new Set(moves.map((m) => m.type));
    const types = typeKeys
      .filter((key) => presentTypes.has(key) || key !== "none")
      .map((key) => ({ key, label: typeLabel(key), cls: typeClass(key), icon: typeIcon(key), active: f.types.has(key) }));

    const categories = BASE_CATEGORIES.map((key) => ({
      key,
      label: categoryLabel(key),
      icon: CATEGORY_ICONS[key],
      active: f.categories.has(key)
    }));

    const targetKeys = Object.keys(CONFIG.POKEROLE?.i18n?.targets ?? {});
    for (const m of moves) if (m.target && !targetKeys.includes(m.target)) targetKeys.push(m.target);
    const targets = targetKeys.map((key) => ({ key, label: targetLabel(key), selected: f.target === key }));

    const collect = (field) => {
      const set = new Set();
      for (const m of moves) for (const v of m[field]) if (v) set.add(v);
      return [...set]
        .map((key) => ({ key, label: statLabel(key), selected: f.accStat === key }))
        .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
    };

    const flagCounts = {};
    for (const m of moves) for (const flag of m.flags) flagCounts[flag] = (flagCounts[flag] ?? 0) + 1;
    const flags = Object.entries(flagCounts)
      .map(([key, count]) => ({ key, count, label: t(`Flag.${key}`), active: f.flags.has(key) }))
      .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));

    return Object.assign(context, {
      filters: f,
      typesActive: f.types.size > 0,
      categoriesActive: f.categories.size > 0,
      types,
      categories,
      targets,
      accAttributes: collect("accAttr"),
      accSkills: collect("accSkill"),
      flags,
      sources: this.#sources.map((s) => ({ ...s, selected: f.source === s.id })),
      sortKeys: SORT_KEYS.map((key) => ({
        key,
        label: t(`Column.${key}`),
        active: this.#sort.key === key,
        icon: this.#sort.key === key ? (this.#sort.dir > 0 ? "fa-caret-up" : "fa-caret-down") : ""
      })),
      hasMoves: moves.length > 0,
      team: GameData.team().map((actor) => ({ id: actor.id, name: actor.name, selected: f.learnableBy === actor.id })),
      learnableTeam: f.learnableBy === "team"
    });
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const root = this.element;
    const f = this.#filters;

    const debouncedList = foundry.utils.debounce(() => this.#renderList(), 120);

    root.querySelector('input[name="text"]')?.addEventListener("input", (event) => {
      f.text = event.currentTarget.value;
      debouncedList();
    });
    root.querySelector('input[name="searchEffect"]')?.addEventListener("change", (event) => {
      f.searchEffect = event.currentTarget.checked;
      this.#renderList();
      if (f.searchEffect) this.#loadTranslatedEffects();
    });
    root.querySelector('input[name="tmOnly"]')?.addEventListener("change", (event) => {
      f.tmOnly = event.currentTarget.checked;
      this.#renderList();
    });
    for (const name of ["target", "accStat", "source", "learnableBy"]) {
      root.querySelector(`select[name="${name}"]`)?.addEventListener("change", (event) => {
        f[name] = event.currentTarget.value;
        this.#renderList();
      });
    }
    for (const name of ["powerMin", "powerMax"]) {
      root.querySelector(`input[name="${name}"]`)?.addEventListener("input", (event) => {
        const value = event.currentTarget.value;
        f[name] = value === "" ? null : Number(value);
        debouncedList();
      });
    }

    const list = root.querySelector(".pmdx-list");
    list?.addEventListener("dragstart", (event) => {
      const row = event.target.closest?.(".pmdx-row");
      if (!row) return;
      event.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: row.dataset.uuid }));
    });
    list?.addEventListener("keydown", (event) => this.#onListKeydown(event));
    const teamView = root.querySelector(".pmdx-team-view");
    teamView?.addEventListener("dragstart", (event) => {
      const row = event.target.closest?.(".pmdx-row[data-uuid]");
      if (!row) return;
      event.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: row.dataset.uuid }));
    });
    teamView?.addEventListener("keydown", (event) => this.#onListKeydown(event));

    this.#renderList();
    this.#updateGameStatus(Boolean(this.#gameLoading));
    if (this.#selected) this.#showDetail(this.#selected);
    if (options.isFirstRender) this.#loadGameData();
    if (f.searchEffect) this.#loadTranslatedEffects();
  }

  #filtered() {
    const f = this.#filters;
    const terms = f.text.trim().toLowerCase().split(/\s+/).filter(Boolean);

    const result = this.#moves.filter((m) => {
      if (!this.#matches(m, terms)) return false;
      if (f.learnableBy === "team" && !this.#learnIndex.has(m.slug)) return false;
      if (f.learnableBy && f.learnableBy !== "team"
        && !this.#learnIndex.get(m.slug)?.some((e) => e.id === f.learnableBy)) return false;
      return true;
    });

    const lang = game.i18n.lang;
    const byName = (a, b) => a.name.localeCompare(b.name, lang);
    const { key, dir } = this.#sort;
    const compare = {
      name: byName,
      power: (a, b) => a.power - b.power,
      tm: (a, b) => tmSortValue(GameData.tmFor(a.slug)) - tmSortValue(GameData.tmFor(b.slug)),
      type: (a, b) => typeLabel(a.type).localeCompare(typeLabel(b.type), lang),
      accuracy: (a, b) => a.accuracyText.localeCompare(b.accuracyText, lang),
      target: (a, b) => targetLabel(a.target).localeCompare(targetLabel(b.target), lang)
    }[key] ?? byName;

    return result.sort((a, b) => (compare(a, b) * dir) || byName(a, b));
  }

  #searchTerms() {
    return this.#filters.text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  #matches(m, terms = this.#searchTerms()) {
    const f = this.#filters;
    if (terms.length) {
      const hay = f.searchEffect ? `${m.searchName} ${m.searchEffect}` : m.searchName;
      if (!terms.every((term) => hay.includes(term))) return false;
    }
    if (f.types.size && !f.types.has(m.type)) return false;
    if (f.categories.size && !m.categories.some((c) => f.categories.has(c))) return false;
    if (f.target && m.target !== f.target) return false;
    if (f.accStat && !m.accStats.includes(f.accStat)) return false;
    if (f.source && m.sourceId !== f.source) return false;
    if (Number.isFinite(f.powerMin) && m.power < f.powerMin) return false;
    if (Number.isFinite(f.powerMax) && m.power > f.powerMax) return false;
    for (const flag of f.flags) if (!m.flags.includes(flag)) return false;
    if (f.tmOnly && GameData.tmFor(m.slug) === null) return false;
    return true;
  }

  #hasDataFilters() {
    const f = this.#filters;
    return f.types.size || f.categories.size || f.flags.size || f.target || f.accStat || f.source
      || Number.isFinite(f.powerMin) || Number.isFinite(f.powerMax);
  }

  #rowHtml(m) {
    const selected = m.uuid === this.#selected;
    const catLabel = categoryLabel(m.category);
    const tm = GameData.tmFor(m.slug);
    const learners = this.#learnIndex.get(m.slug);
    const team = learners?.length
      ? `<span class="pmdx-team" data-tooltip="${esc(tf("Team.LearnableBy", { names: learners.map((l) => l.name).join(", ") }))}"><i class="fa-solid fa-paw" inert></i>${learners.length}</span>`
      : "";
    return `<li class="pmdx-row ${typeClass(m.type)}${selected ? " selected" : ""}" data-action="selectMove" data-uuid="${esc(m.uuid)}"
        draggable="true" tabindex="0" role="option" aria-selected="${selected}">
      <span class="pmdx-type" data-tooltip="${esc(typeLabel(m.type))}"><img src="${typeIcon(m.type)}" alt="${esc(typeLabel(m.type))}"></span>
      <span class="pmdx-name"><img class="pmdx-cat" src="${categoryIcon(m.category)}" alt="${esc(catLabel)}" data-tooltip="${esc(catLabel)}"><span class="pmdx-name-text">${esc(m.name)}</span>${team}</span>
      <span class="pmdx-power">${m.power || "–"}</span>
      <span class="pmdx-tm">${esc(tm ?? "–")}</span>
      <span class="pmdx-acc">${esc(m.accuracyText) || "–"}</span>
      <span class="pmdx-target">${esc(targetLabel(m.target)) || "–"}</span>
    </li>`;
  }

  #renderList() {
    const root = this.element;
    if (!root) return;
    this.#applyView();
    if (this.#view === "team") return this.#renderTeamView();
    const list = root.querySelector(".pmdx-list");
    if (!list) return;
    const moves = this.#filtered();
    list.innerHTML = moves.length
      ? moves.map((m) => this.#rowHtml(m)).join("")
      : `<li class="pmdx-empty">${esc(this.#moves.length ? t("NoMatches") : t("NoMoves"))}</li>`;
    const count = root.querySelector(".pmdx-count");
    if (count) count.textContent = tf("Count", { shown: moves.length, total: this.#moves.length });
  }

  #applyView() {
    const root = this.element;
    const team = this.#view === "team";
    for (const tab of root.querySelectorAll(".pmdx-tabs [data-view]")) {
      const active = tab.dataset.view === this.#view;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    }
    root.querySelector(".pmdx-colhead")?.toggleAttribute("hidden", team);
    root.querySelector(".pmdx-list")?.toggleAttribute("hidden", team);
    root.querySelector(".pmdx-team-view")?.toggleAttribute("hidden", !team);
    root.querySelector(".pmdx-learnable-field")?.toggleAttribute("hidden", team);
  }

  #moveForSlug(slug) {
    if (!this.#movesBySlug) {
      this.#movesBySlug = new Map();
      for (const m of this.#moves ?? []) {
        const existing = this.#movesBySlug.get(m.slug);
        if (!existing || (existing.sourceId === "world" && m.sourceId !== "world")) this.#movesBySlug.set(m.slug, m);
      }
    }
    return this.#movesBySlug.get(slug) ?? null;
  }

  #movesBySlug = null;

  #renderTeamView() {
    const root = this.element;
    const container = root.querySelector(".pmdx-team-view");
    const count = root.querySelector(".pmdx-count");
    if (!container) return;

    const team = GameData.team();
    if (!team.length) {
      container.innerHTML = `<p class="pmdx-empty">${esc(t("Game.NoTeam"))}</p>`;
      if (count) count.textContent = "";
      return;
    }
    if (!team.some((a) => a.id === this.#teamActorId)) this.#teamActorId = team[0].id;
    const actor = team.find((a) => a.id === this.#teamActorId);
    const learnset = GameData.learnsets.get(actor.id);

    const picker = team.map((a) => {
      const active = a.id === actor.id;
      return `<button type="button" class="pmdx-team-pick${active ? " active" : ""}" role="tab"
          aria-selected="${active}" data-action="pickTeamMember" data-actor-id="${esc(a.id)}">
        <img src="${esc(a.img)}" alt="" inert><span>${esc(a.name)}</span>
      </button>`;
    }).join("");

    const editButton = actor.isOwner
      ? `<button type="button" class="pmdx-link-btn" data-action="setPokeapiName" data-actor-id="${esc(actor.id)}">
          <i class="fa-solid fa-pen" inert></i> ${esc(t("Team.SetName"))}</button>`
      : "";

    let body = "";
    let info = "";
    let shown = 0;

    if (!learnset) {
      info = this.#gameLoading ? t("Game.Loading") : t("Team.Error");
    } else if (learnset.status !== "ok") {
      info = learnset.status === "unknown" ? t("Team.Unknown")
        : learnset.status === "notInGame" ? t("Team.NotInGame") : t("Team.Error");
    } else {
      const missing = enabledEditions().filter((e) => !learnset.found.includes(e) && GameData.editionAvailable(e));
      info = tf("TeamView.Editions", { list: learnset.found.map(editionLabel).join(", ") });
      if (missing.length) info += ` ${tf("TeamView.Missing", { list: missing.map(editionShort).join(", ") })}`;

      const known = new Set(actor.items
        .filter((i) => i.type === "move")
        .map((i) => GameData.moveKey(i.name, i.flags?.babele?.originalName)));

      const terms = this.#searchTerms();
      const dataFilters = this.#hasDataFilters();
      const groups = { "level-up": [], machine: [], egg: [], tutor: [], other: [] };

      for (const [slug, methods] of Object.entries(learnset.moves)) {
        const move = this.#moveForSlug(slug);
        if (move) {
          if (!this.#matches(move, terms)) continue;
        } else {
          if (dataFilters || this.#filters.tmOnly) continue;
          const name = GameData.displayName(slug).toLowerCase();
          if (terms.length && !terms.every((term) => name.includes(term))) continue;
        }
        const byGroup = new Map();
        for (const method of methods) {
          const group = groups[method.m] ? method.m : "other";
          if (!byGroup.has(group)) byGroup.set(group, []);
          byGroup.get(group).push(method);
        }
        for (const [group, list] of byGroup) {
          groups[group].push({ slug, move, methods: list, level: Math.min(...list.map((x) => x.l)) });
        }
      }

      const lang = game.i18n.lang;
      const nameOf = (e) => e.move?.name ?? GameData.displayName(e.slug);
      const tmSort = (e) => tmSortValue(GameData.tmFor(e.slug));
      groups["level-up"].sort((a, b) => a.level - b.level || nameOf(a).localeCompare(nameOf(b), lang));
      groups.machine.sort((a, b) => tmSort(a) - tmSort(b) || nameOf(a).localeCompare(nameOf(b), lang));
      for (const key of ["egg", "tutor", "other"]) groups[key].sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang));

      const unique = new Set();
      for (const [key, entries] of Object.entries(groups)) {
        if (!entries.length) continue;
        entries.forEach((e) => unique.add(e.slug));
        body += `<section class="pmdx-learn-group">
          <h3>${esc(t(`TeamView.Group.${key}`))} <span>${entries.length}</span></h3>
          <ol class="pmdx-learn-list" role="listbox">
            ${entries.map((e) => this.#learnRowHtml(e, known)).join("")}
          </ol>
        </section>`;
      }
      shown = unique.size;
      if (!body) body = `<p class="pmdx-empty">${esc(t("NoMatches"))}</p>`;
    }

    container.innerHTML = `
      <div class="pmdx-team-picker" role="tablist">${picker}</div>
      <p class="pmdx-team-info"><span>${esc(info)}</span>${editButton}</p>
      ${body}`;
    if (count) count.textContent = learnset?.status === "ok" ? tf("TeamView.Count", { count: shown, name: actor.name }) : "";
  }

  #learnRowHtml({ slug, move, methods }, known) {
    const how = this.#methodText(methods, slug);
    const knows = known.has(slug)
      ? `<i class="fa-solid fa-circle-check pmdx-known" data-tooltip="${esc(t("TeamView.Known"))}" aria-label="${esc(t("TeamView.Known"))}"></i>`
      : "";
    if (!move) {
      return `<li class="pmdx-row pmdx-learn-row pmdx-missing" data-tooltip="${esc(t("TeamView.NotInCompendium"))}">
        <span class="pmdx-how">${esc(how)}</span>
        <span class="pmdx-type">–</span>
        <span class="pmdx-name"><span class="pmdx-name-text">${esc(GameData.displayName(slug))}</span>${knows}</span>
        <span class="pmdx-power">–</span>
        <span class="pmdx-acc">${esc(t("TeamView.NotInCompendium"))}</span>
      </li>`;
    }
    const selected = move.uuid === this.#selected;
    const catLabel = categoryLabel(move.category);
    return `<li class="pmdx-row pmdx-learn-row ${typeClass(move.type)}${selected ? " selected" : ""}" data-action="selectMove" data-uuid="${esc(move.uuid)}"
        draggable="true" tabindex="0" role="option" aria-selected="${selected}">
      <span class="pmdx-how">${esc(how)}</span>
      <span class="pmdx-type" data-tooltip="${esc(typeLabel(move.type))}"><img src="${typeIcon(move.type)}" alt="${esc(typeLabel(move.type))}"></span>
      <span class="pmdx-name"><img class="pmdx-cat" src="${categoryIcon(move.category)}" alt="${esc(catLabel)}" data-tooltip="${esc(catLabel)}"><span class="pmdx-name-text">${esc(move.name)}</span>${knows}</span>
      <span class="pmdx-power">${move.power || "–"}</span>
      <span class="pmdx-acc">${esc(move.accuracyText) || "–"}</span>
    </li>`;
  }

  #onListKeydown(event) {
    const row = event.target.closest?.(".pmdx-row");
    if (!row) return;
    let next = null;
    if (event.key === "ArrowDown") next = row.nextElementSibling;
    else if (event.key === "ArrowUp") next = row.previousElementSibling;
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.#showDetail(row.dataset.uuid);
      return;
    } else return;
    event.preventDefault();
    if (next?.classList.contains("pmdx-row")) {
      next.focus();
      this.#showDetail(next.dataset.uuid);
    }
  }

  async #cardContext(uuid, { chat = false } = {}) {
    const move = this.#moves?.find((m) => m.uuid === uuid);
    const doc = await fromUuid(uuid);
    if (!move || !doc) return null;

    const TextEditor = foundry.applications.ux.TextEditor.implementation;
    const description = await TextEditor.enrichHTML(doc.system?.description ?? "", {
      relativeTo: doc,
      secrets: doc.isOwner
    });

    const flagLabels = move.flags.map((flag) => {
      const field = NUMERIC_FLAGS[flag];
      let text = t(`Flag.${flag}`);
      if (field) text = `${text} ${move.attrs[field]}`;
      else if (flag === "heal") text = this.#healText(move.heal);
      return { label: text, icon: flagIcon(flag), heal: flag === "heal" };
    });

    return {
      chat,
      uuid,
      name: move.name,
      img: move.img,
      typeLabel: typeLabel(move.type),
      typeClass: typeClass(move.type),
      typeIcon: typeIcon(move.type),
      categoryLabel: categoryLabel(move.category),
      categoryIcon: categoryIcon(move.category),
      power: move.power,
      accuracy: move.accuracyText,
      damage: move.damageText,
      target: targetLabel(move.target),
      targetIcon: targetIcon(move.target),
      effect: stripHtml(doc.system?.effect) || move.effect,
      description,
      flags: flagLabels,
      source: [move.sourceLabel, move.bookSource].filter(Boolean).join(" · "),
      tm: (() => {
        const entry = GameData.tmEntry(move.slug);
        return entry ? `${entry.label} (${editionShort(entry.edition)})` : "";
      })(),
      team: chat ? [] : this.#teamRows(move.slug),
      actorName: this.#targetActor()?.name ?? null
    };
  }

  #healText(heal) {
    switch (heal?.type) {
      case "basic": return t("Heal.basic");
      case "complete": return t("Heal.complete");
      case "leech": return t("Heal.leech");
      case "custom": return tf("Heal.custom", { amount: heal.amount ?? 0 });
      default: return t("Flag.heal");
    }
  }

  async #showDetail(uuid) {
    this.#selected = uuid;
    const root = this.element;
    if (!root) return;
    for (const row of root.querySelectorAll(".pmdx-row")) {
      const isSelected = row.dataset.uuid === uuid;
      row.classList.toggle("selected", isSelected);
      row.setAttribute("aria-selected", String(isSelected));
    }
    const context = await this.#cardContext(uuid);
    if (this.#selected !== uuid) return;
    const detail = root.querySelector(".pmdx-detail");
    if (!detail) return;
    detail.innerHTML = context
      ? await renderTemplate(TEMPLATE_CARD, context)
      : `<p class="pmdx-placeholder">${esc(t("NotFound"))}</p>`;
  }

  #targetActor() {
    return canvas?.tokens?.controlled?.[0]?.actor ?? game.user.character ?? null;
  }

  static #onToggleType(event, target) {
    this.#toggle(this.#filters.types, target);
  }

  static #onToggleCategory(event, target) {
    this.#toggle(this.#filters.categories, target);
  }

  static #onToggleFlag(event, target) {
    this.#toggle(this.#filters.flags, target);
  }

  #toggle(set, button) {
    const value = button.dataset.value;
    if (set.has(value)) set.delete(value);
    else set.add(value);
    const active = set.has(value);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
    button.closest(".pmdx-chips")?.classList.toggle("has-active", set.size > 0);
    this.#renderList();
  }

  static #onResetFilters() {
    this.#filters = AttackenDex.#defaultFilters();
    this.render();
  }

  static #onSortBy(event, target) {
    const key = target.dataset.sort;
    if (this.#sort.key === key) this.#sort.dir *= -1;
    else this.#sort = { key, dir: key === "power" ? -1 : 1 };
    for (const button of this.element.querySelectorAll(".pmdx-colhead [data-sort]")) {
      const active = button.dataset.sort === this.#sort.key;
      button.classList.toggle("active", active);
      const icon = button.querySelector("i");
      if (icon) icon.className = active ? `fa-solid ${this.#sort.dir > 0 ? "fa-caret-up" : "fa-caret-down"}` : "";
    }
    this.#renderList();
  }

  static #onSelectMove(event, target) {
    this.#showDetail(target.dataset.uuid);
  }

  static async #onOpenSheet() {
    const doc = await fromUuid(this.#selected);
    doc?.sheet?.render(true);
  }

  static async #onPostChat() {
    const context = await this.#cardContext(this.#selected, { chat: true });
    if (!context) return;
    const content = await renderTemplate(TEMPLATE_CARD, context);
    await ChatMessage.create({ content, speaker: ChatMessage.getSpeaker() });
  }

  static #onSwitchView(event, target) {
    this.#view = target.dataset.view === "team" ? "team" : "all";
    this.#renderList();
  }

  static #onPickTeamMember(event, target) {
    this.#teamActorId = target.dataset.actorId;
    this.#renderList();
  }

  static async #onReloadGameData() {
    await this.#loadGameData({ force: true });
  }

  static async #onSetPokeapiName(event, target) {
    const actor = game.actors.get(target.dataset.actorId);
    if (!actor?.isOwner) return;
    const current = actor.getFlag(HOST_ID, "pokeapi") ?? GameData.learnsets.get(actor.id)?.pokemon ?? "";
    const value = await foundry.applications.api.DialogV2.prompt({
      window: { title: tf("Team.SetNameTitle", { actor: actor.name }) },
      content: `<p>${esc(t("Team.SetNameHint"))}</p>
        <input type="text" name="pokeapi" value="${esc(current)}" placeholder="vulpix-alola" autofocus>`,
      ok: {
        label: t("Team.Save"),
        callback: (event, button) => button.form.elements.pokeapi.value
      },
      rejectClose: false
    });
    if (value === null || value === undefined) return;
    await GameData.setOverride(actor, value);
    this.#buildLearnIndex();
    this.#renderList();
    this.#updateGameStatus(false);
    this.refreshDetail();
  }

  static async #onAddToActor() {
    const actor = this.#targetActor();
    if (!actor) return ui.notifications.warn(t("Notify.NoActor"));
    if (!actor.isOwner) return ui.notifications.warn(tf("Notify.NotOwner", { actor: actor.name }));

    const item = await fromUuid(this.#selected);
    if (!item) return;
    if (actor.items.some((i) => i.type === "move" && i.name === item.name)) {
      return ui.notifications.info(tf("Notify.AlreadyKnown", { move: item.name, actor: actor.name }));
    }

    const data = item.pack ? game.items.fromCompendium(item) : item.toObject();
    delete data._id;
    if (!data.system?.attributes?.maneuver) {
      foundry.utils.setProperty(data, "system.learned", true);
      foundry.utils.setProperty(data, "system.rank", data.system?.rank || "starter");
    }
    await actor.createEmbeddedDocuments("Item", [data]);
    ui.notifications.info(tf("Notify.Added", { move: item.name, actor: actor.name }));
  }
}
