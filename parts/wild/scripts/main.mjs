import { buildPlan } from "./generator.mjs";
import { dialogContent, summaryContent, imageOf } from "./ui.mjs";
import { dexAvailable, extraCandidates, clearMoveIndex, moveSlugOf } from "./dex.mjs";
import { HOST_ID, partHandle, partSettings } from "../../../scripts/merged/shared.mjs";
const __settings = partSettings("wild");
const __part = partHandle("wild");

const MOD = "pokerole-wild";
const t = (key, data) => data ? game.i18n.format(`PKWILD.${key}`, data) : game.i18n.localize(`PKWILD.${key}`);

const DEFAULT_OPTIONS = {
  rank: "recommended",
  spread: 0,
  focus: "balanced",
  moves: true,
  attributes: true,
  skills: true,
  social: true,
  nature: true,
  ability: true,
  refill: true,
  extra: "1-3"
};

Hooks.once("init", () => {
  __settings.register("autoOnDrop", {
    name: "PKWILD.Settings.AutoOnDrop.Name",
    hint: "PKWILD.Settings.AutoOnDrop.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      off: "PKWILD.Settings.AutoOnDrop.Off",
      ask: "PKWILD.Settings.AutoOnDrop.Ask",
      auto: "PKWILD.Settings.AutoOnDrop.Auto"
    },
    default: "ask"
  });

  __settings.register("includeLinked", {
    name: "PKWILD.Settings.IncludeLinked.Name",
    hint: "PKWILD.Settings.IncludeLinked.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  __settings.register("hudButton", {
    name: "PKWILD.Settings.HudButton.Name",
    hint: "PKWILD.Settings.HudButton.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  __settings.register("chatSummary", {
    name: "PKWILD.Settings.ChatSummary.Name",
    hint: "PKWILD.Settings.ChatSummary.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  __settings.register("lastOptions", {
    scope: "world",
    config: false,
    type: Object,
    default: DEFAULT_OPTIONS
  });
});

Hooks.once("ready", () => {
  const mod = __part;
  if (mod) mod.api = { configure, openDialog, buildPlanForActor };
  if (game.system.id !== "pokerole") {
    console.warn(`${MOD} | This module is meant for the Pokérole system.`);
  }
});

function getConfig() {
  const P = CONFIG.POKEROLE;
  return {
    ranks: P.ranks,
    rankProgression: P.rankProgression,
    skillKeys: P.pokemonSkills,
    natures: Object.keys(P.natureConfidence ?? { hardy: 0 })
  };
}

function takeBaseline(actor) {
  const src = actor._source.system;
  const P = CONFIG.POKEROLE;
  const attributes = {};
  for (const k of P.attributes) {
    attributes[k] = { value: src.attributes?.[k]?.value ?? 1, max: src.attributes?.[k]?.max ?? 10 };
  }
  const skills = {};
  for (const k of P.pokemonSkills) skills[k] = actor.system.skills?.[k]?.value ?? 0;
  const social = {};
  for (const k of P.socialAttributes) {
    social[k] = { value: src.social?.[k]?.value ?? 1, max: src.social?.[k]?.max ?? 5 };
  }
  return { rank: src.rank ?? "none", attributes, skills, social, gender: src.gender ?? "neutral" };
}

function readMoves(actor) {
  return actor.items.filter(i => i.type === "move" && !i.getFlag(HOST_ID, "extra")).map(i => {
    const s = i.system;
    return {
      id: i.id,
      name: i.name,
      rank: s.rank ?? "starter",
      type: s.type,
      category: s.category,
      power: s.power ?? 0,
      accAttr: s.accAttr1,
      accSkill: s.accSkill1,
      accSkillVar: s.accSkill1var,
      dmgMod: s.dmgMod1,
      maneuver: !!s.attributes?.maneuver
    };
  });
}

function readInput(actor, extraMoves = [], options = DEFAULT_OPTIONS) {
  const baseline = actor.getFlag(HOST_ID, "baseline") ?? takeBaseline(actor);
  const current = takeBaseline(actor);
  const s = actor.system;
  const types = [s.type1, s.type2, s.hasThirdType ? s.type3 : null].filter(x => x && x !== "none");
  return {
    types,
    baseRank: baseline.rank,
    recommendedRank: s.recommendedRank,
    attributes: foundry.utils.deepClone((options.attributes ? baseline : current).attributes),
    skills: foundry.utils.deepClone((options.skills ? baseline : current).skills),
    social: foundry.utils.deepClone((options.social ? baseline : current).social),
    gender: baseline.gender,
    moves: readMoves(actor),
    abilities: actor.items.filter(i => i.type === "ability").map(i => ({ id: i.id, name: i.name })),
    extraMoves,
    _baseline: baseline
  };
}

export function buildPlanForActor(actor, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  return buildPlan(readInput(actor, [], opts), opts, getConfig());
}

async function applyToActor(actor, options) {
  if (actor?.type !== "pokemon") return null;

  let extraMoves = [];
  if (options.moves && dexAvailable() && options.extra !== "0-0") {
    const ownSlugs = new Set(actor.items
      .filter(i => i.type === "move" && !i.getFlag(HOST_ID, "extra"))
      .map(i => moveSlugOf(i)));
    extraMoves = (await extraCandidates(actor, ownSlugs)) ?? [];
  } else if (!dexAvailable()) {
    options = { ...options, extra: "0-0" };
  }

  const input = readInput(actor, extraMoves, options);
  const plan = buildPlan(input, options, getConfig());
  const P = CONFIG.POKEROLE;

  const update = {
    "system.rank": plan.rank,
    [`flags.${HOST_ID}.baseline`]: input._baseline,
    [`flags.${HOST_ID}.configured`]: { rank: plan.rank, style: plan.style }
  };
  const prevRank = actor.getFlag(HOST_ID, "configured")?.rank;
  const write = (on, pts) => on && ((pts ?? 0) > 0 || (prevRank && prevRank !== plan.rank));
  if (write(options.attributes, plan.points?.attributePoints)) {
    for (const k of P.attributes) update[`system.attributes.${k}.value`] = plan.attributes[k];
  }
  if (write(options.skills, plan.points?.skillPoints)) {
    for (const k of P.pokemonSkills) {
      const old = actor._source.system.skills?.[k] ?? {};
      update[`system.skills.${k}`] = { min: 0, max: 5, ...old, value: plan.skills[k] ?? 0 };
    }
  } else {
    plan.skills = takeBaseline(actor).skills;
  }
  if (write(options.social, plan.points?.socialPoints)) {
    for (const k of P.socialAttributes) update[`system.social.${k}.value`] = plan.social[k];
  }
  if (plan.personality) update["system.personality"] = plan.personality;
  if (plan.gender) update["system.gender"] = plan.gender;
  if (plan.ability) update["system.activeAbility"] = plan.ability;

  await actor.update(update);

  if (plan.moves) {
    const oldExtras = actor.items.filter(i => i.type === "move" && i.getFlag(HOST_ID, "extra")).map(i => i.id);
    if (oldExtras.length) await actor.deleteEmbeddedDocuments("Item", oldExtras);

    const chosen = new Set(plan.moves.map(m => m.id));
    const itemUpdates = actor.items
      .filter(i => i.type === "move" && !i.system.attributes?.maneuver)
      .map(i => ({ _id: i.id, "system.learned": chosen.has(i.id) }));
    if (itemUpdates.length) await actor.updateEmbeddedDocuments("Item", itemUpdates);

    const extraData = [];
    for (const move of plan.extraMoves ?? []) {
      const doc = await fromUuid(move.uuid);
      if (!doc) continue;
      const data = doc.toObject();
      delete data._id;
      data.system.learned = true;
      data.system.rank = plan.rank;
      foundry.utils.setProperty(data, `flags.${HOST_ID}.extra`, true);
      extraData.push(data);
    }
    if (extraData.length) await actor.createEmbeddedDocuments("Item", extraData);
  }

  if (options.refill) {
    await actor.update({
      "system.hp.value": actor.system.hp.max,
      "system.will.value": actor.system.will.max
    });
  }
  return plan;
}

export async function configure(targets, options = {}) {
  if (!game.user.isGM) return ui.notifications.warn(t("Notify.GMOnly"));
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const results = [];
  for (const target of targets) {
    const actor = target?.actor ?? target;
    const name = target?.name ?? actor?.name;
    if (actor?.type !== "pokemon") continue;
    try {
      const plan = await applyToActor(actor, opts);
      if (plan) results.push({ name, img: imageOf(target), plan });
    } catch (err) {
      console.error(`${MOD} | Failed for ${name}`, err);
      ui.notifications.error(t("Notify.Failed", { name }));
    }
  }
  if (!results.length) {
    ui.notifications.warn(t("Notify.NoPokemon"));
    return results;
  }
  ui.notifications.info(t("Notify.Done", { count: results.length }));
  if (__settings.get("chatSummary")) await postSummary(results);
  return results;
}

async function postSummary(results) {
  await ChatMessage.create({
    content: summaryContent(results),
    whisper: game.users.filter(u => u.isGM).map(u => u.id),
    speaker: { alias: t("Chat.Speaker") }
  });
}

export async function openDialog(targets) {
  if (!game.user.isGM) return ui.notifications.warn(t("Notify.GMOnly"));
  targets = (targets ?? canvas.tokens?.controlled ?? []).filter(x => (x?.actor ?? x)?.type === "pokemon");
  if (!targets.length) return ui.notifications.warn(t("Notify.NoPokemon"));

  const last = { ...DEFAULT_OPTIONS, ...__settings.get("lastOptions") };

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: t("Dialog.Title"), icon: "fa-solid fa-paw" },
    classes: ["pkwild-window"],
    position: { width: 500 },
    content: dialogContent(targets, last, { dex: dexAvailable() }),
    buttons: [
      {
        action: "apply",
        label: t("Dialog.Apply"),
        icon: "fa-solid fa-dice",
        default: true,
        callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
      },
      { action: "cancel", label: t("Dialog.Cancel"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if (!result || result === "cancel") return null;

  const opts = { ...DEFAULT_OPTIONS };
  for (const k of Object.keys(DEFAULT_OPTIONS)) {
    if (typeof DEFAULT_OPTIONS[k] === "boolean") opts[k] = !!result[k];
    else if (result[k] !== undefined) opts[k] = result[k];
  }
  opts.spread = result.spread === true || Number(result.spread) > 0 ? 1 : 0;
  await __settings.set("lastOptions", opts);
  return configure(targets, opts);
}

let dropQueue = [];
let dropTimer = null;

Hooks.on("createToken", (tokenDoc, options, userId) => {
  if (userId !== game.user.id || !game.user.isGM) return;
  const mode = __settings.get("autoOnDrop");
  if (mode === "off") return;
  if (tokenDoc.actorLink && !__settings.get("includeLinked")) return;
  const actor = tokenDoc.actor;
  if (actor?.type !== "pokemon") return;
  if (actor.getFlag(HOST_ID, "configured")) return;

  dropQueue.push(tokenDoc);
  clearTimeout(dropTimer);
  dropTimer = setTimeout(async () => {
    const batch = dropQueue;
    dropQueue = [];
    if (mode === "auto") {
      const opts = { ...DEFAULT_OPTIONS, ...__settings.get("lastOptions") };
      await configure(batch, opts);
    } else {
      await openDialog(batch);
    }
  }, 400);
});

Hooks.on("getSceneControlButtons", (controls) => {
  if (!game.user.isGM) return;
  const tokens = controls.tokens ?? controls.token;
  if (!tokens?.tools) return;
  tokens.tools.pokeroleWild = {
    name: "pokeroleWild",
    title: "PKWILD.Control.Title",
    icon: "fa-solid fa-paw",
    order: Object.keys(tokens.tools).length,
    button: true,
    visible: true,
    onChange: () => openDialog()
  };
});

Hooks.on("renderTokenHUD", (hud, html) => {
  if (!game.user.isGM || !__settings.get("hudButton")) return;
  const token = hud.object;
  if (token?.actor?.type !== "pokemon") return;
  const root = html instanceof HTMLElement ? html : html[0];
  const col = root?.querySelector(".col.left");
  if (!col) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.classList.add("control-icon", "pkwild-hud");
  btn.dataset.tooltip = t("HUD.Tooltip");
  btn.innerHTML = `<i class="fa-solid fa-paw"></i>`;

  const targets = () => {
    const controlled = canvas.tokens.controlled.filter(x => x.actor?.type === "pokemon");
    return controlled.includes(token) ? controlled : [token];
  };
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    openDialog(targets());
  });
  btn.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    const opts = { ...DEFAULT_OPTIONS, ...__settings.get("lastOptions") };
    configure(targets(), opts);
  });
  col.appendChild(btn);
});

for (const hook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(hook, (item) => {
    if (item?.type === "move" && !item.parent) clearMoveIndex();
  });
}
Hooks.on("updateCompendium", () => clearMoveIndex());
