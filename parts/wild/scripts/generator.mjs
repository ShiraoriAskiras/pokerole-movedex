const rand = (rng, min, max) => min + rng() * (max - min);
const randInt = (rng, min, max) => Math.floor(rand(rng, min, max + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const lc = (s) => (typeof s === "string" ? s.trim().toLowerCase() : "");

export const EXTRA_POWER_CAP = { starter: 2, rookie: 3, standard: 3, advanced: 4, expert: 5 };

export const DAMAGE_CATEGORIES = ["physical", "special", "physical/special", "support/physical/special"];

export function distribute(points, weights, current, limits, rng, jitter = 0.25) {
  const added = Object.fromEntries(Object.keys(weights).map(k => [k, 0]));
  const jit = Object.fromEntries(Object.keys(weights).map(k => [k, 1 + rand(rng, -jitter, jitter)]));
  let left = points;
  while (left > 0) {
    let best = null;
    let bestScore = 0;
    for (const [key, w] of Object.entries(weights)) {
      if (w <= 0) continue;
      const value = (current[key] ?? 0) + added[key];
      if (value >= (limits[key] ?? Infinity)) continue;
      const score = (w * jit[key]) / (added[key] + 1);
      if (score > bestScore) {
        bestScore = score;
        best = key;
      }
    }
    if (!best) break;
    added[best]++;
    left--;
  }
  return { added, leftover: left };
}

export function resolveRank(input, options, cfg, rng) {
  const ranks = cfg.ranks;
  let target = options.rank === "recommended" ? input.recommendedRank : options.rank;
  if (!ranks.includes(target) || target === "none") target = "starter";
  let idx = ranks.indexOf(target);
  const spread = Number(options.spread) || 0;
  if (spread > 0) idx += randInt(rng, -spread, spread);
  const maxIdx = ranks.indexOf(options.maxRank ?? ranks[ranks.length - 1]);
  idx = Math.max(1, Math.min(idx, maxIdx >= 1 ? maxIdx : ranks.length - 1));
  return ranks[idx];
}

export function progressionBetween(fromRank, toRank, cfg) {
  const total = { attributePoints: 0, skillPoints: 0, socialPoints: 0 };
  const from = cfg.ranks.indexOf(fromRank);
  const to = cfg.ranks.indexOf(toRank);
  for (let i = Math.max(from, 0) + 1; i <= to; i++) {
    const p = cfg.rankProgression[cfg.ranks[i]] ?? {};
    total.attributePoints += p.attributePoints ?? 0;
    total.skillPoints += p.skillPoints ?? 0;
    total.socialPoints += p.socialPoints ?? 0;
  }
  return total;
}

function isDamaging(m) {
  return DAMAGE_CATEGORIES.includes(m.category) && (m.power ?? 0) > 0;
}

function categoryOf(m) {
  if (m.category === "physical") return "physical";
  if (m.category === "special") return "special";
  if (isDamaging(m)) return "both";
  return "support";
}

export function decideStyle(input, eligible) {
  const str = input.attributes.strength?.value ?? 1;
  const spe = input.attributes.special?.value ?? 1;
  let phys = 0, spec = 0;
  for (const m of eligible) {
    if (!isDamaging(m)) continue;
    const w = input.types.includes(m.type) ? 1 : 0.4;
    const c = categoryOf(m);
    if (c === "physical") phys += w;
    if (c === "special") spec += w;
  }
  const lean = (str - spe) + 0.3 * (phys - spec);
  if (lean > 0.5) return "physical";
  if (lean < -0.5) return "special";
  return "mixed";
}

export function orderMoves(eligible, input, style, targetIdx, cfg, rng, seed = []) {
  const pool = [...eligible];
  const order = [];
  const typeCount = {};
  let supports = 0;
  let stabChosen = false;
  const seenNames = new Set();
  for (const m of seed) {
    seenNames.add(lc(m.name));
    if (isDamaging(m)) {
      typeCount[m.type] = (typeCount[m.type] ?? 0) + 1;
      if (input.types.includes(m.type)) stabChosen = true;
    } else supports++;
  }

  while (pool.length) {
    const k = order.length + seed.length;
    const supportCap = Math.ceil((k + 1) / 3);
    let best = -1;
    let bestScore = -Infinity;

    pool.forEach((m, i) => {
      if (seenNames.has(lc(m.name))) return;
      const rIdx = m.extra ? targetIdx : Math.max(1, cfg.ranks.indexOf(m.rank));
      let score = rand(rng, 0, 1.5) + 1.5 * (rIdx / Math.max(targetIdx, 1));

      if (isDamaging(m)) {
        const stab = input.types.includes(m.type);
        score += 1 + (m.power ?? 0) * 0.35;
        if (stab) score += 2;
        if (stab && !stabChosen) score += 1.5;
        const c = categoryOf(m);
        if (style !== "mixed" && c !== "both") score += (c === style) ? 1.2 : -2.5;
        score -= 0.9 * (typeCount[m.type] ?? 0);
      } else {
        if (supports >= supportCap) score -= 100;
        score += 1.4 - 1.5 * supports;
        if (supports === 0 && k >= 2) score += 4;
      }

      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });

    if (best < 0) break;
    const [m] = pool.splice(best, 1);
    if (seenNames.has(lc(m.name))) continue;
    seenNames.add(lc(m.name));
    order.push(m);
    if (isDamaging(m)) {
      typeCount[m.type] = (typeCount[m.type] ?? 0) + 1;
      if (input.types.includes(m.type)) stabChosen = true;
    } else {
      supports++;
    }
  }
  return order;
}

export function skillWeights(moves, cfg, focus) {
  const keys = cfg.skillKeys;
  const w = Object.fromEntries(keys.map(k => [k, 0]));
  const base = {
    clash: 2.0, evasion: 2.0, alert: 1.0,
    brawl: 0, channel: 0,
    athletic: 0.4, nature: 0.4, stealth: 0.3, intimidate: 0.3,
    perform: 0.15, charm: 0.15, etiquette: 0.15
  };
  if (focus === "defense") { base.clash = 3.0; base.evasion = 3.0; base.alert = 1.3; }
  if (focus === "offense") { base.clash = 1.4; base.evasion = 1.4; base.alert = 1.2; }
  for (const k of keys) w[k] = base[k] ?? 0.1;

  const moveFactor = focus === "offense" ? 2.0 : focus === "defense" ? 1.1 : 1.5;
  for (const m of moves) {
    const f = isDamaging(m) ? moveFactor : moveFactor * 0.6;
    const a = lc(m.accSkill), b = lc(m.accSkillVar);
    if (a && a in w) w[a] += b && b in w ? f * 0.6 : f;
    if (b && b in w) w[b] += a && a in w ? f * 0.6 : f;
  }
  return w;
}

export function damageSplit(moves) {
  let phys = 0, spec = 0;
  for (const m of moves) {
    if (!isDamaging(m)) continue;
    const c = categoryOf(m);
    if (c === "physical") phys += 1;
    else if (c === "special") spec += 1;
    else { phys += 0.5; spec += 0.5; }
  }
  const total = phys + spec;
  return total ? { phys: phys / total, spec: spec / total } : null;
}

export function attributeWeightsFromMoves(moves, focus, style) {
  const split = damageSplit(moves);
  const w = { dexterity: 2.0, vitality: 2.0, insight: 0 };
  if (split) {
    w.strength = 0.15 + 3.2 * split.phys;
    w.special = 0.15 + 3.2 * split.spec;
  } else {
    w.strength = style === "special" ? 0.5 : 1.5;
    w.special = style === "physical" ? 0.5 : 1.5;
  }
  if (focus === "offense") { w.strength *= 1.3; w.special *= 1.3; }
  if (focus === "defense") w.vitality += 0.8;
  for (const m of moves) {
    const key = lc(m.accAttr);
    if (key && key in w && key !== "insight") w[key] += 0.3;
  }
  return w;
}

export function attributeWeights(style, focus, topMoves) {
  const w = { strength: 0.6, dexterity: 2.0, vitality: 2.0, special: 0.6, insight: 1.4 };
  if (style === "physical") w.strength = 3.0;
  else if (style === "special") w.special = 3.0;
  else { w.strength = 1.8; w.special = 1.8; }

  if (focus === "offense") {
    if (style !== "special") w.strength += 0.8;
    if (style !== "physical") w.special += 0.8;
  }
  if (focus === "defense") { w.vitality += 0.8; w.insight += 0.4; }

  for (const m of topMoves) {
    for (const key of [lc(m.accAttr), lc(m.dmgMod)]) {
      if (key && key in w) w[key] += 0.4;
    }
  }
  return w;
}

export function buildPlan(input, options, cfg, rng = Math.random) {
  const plan = { notes: [] };
  const rank = resolveRank(input, options, cfg, rng);
  const targetIdx = cfg.ranks.indexOf(rank);
  plan.rank = rank;

  let fromRank = input.baseRank;
  const skillSum = Object.values(input.skills).reduce((s, v) => s + (v ?? 0), 0);
  if (!cfg.ranks.includes(fromRank) || (fromRank === "starter" && skillSum === 0)) fromRank = "none";
  const points = progressionBetween(fromRank, rank, cfg);
  plan.points = points;

  const eligible = input.moves.filter(m => !m.maneuver
    && cfg.ranks.indexOf(m.rank) >= 1
    && cfg.ranks.indexOf(m.rank) <= targetIdx);
  const style = decideStyle(input, eligible);
  plan.style = style;
  const order = orderMoves(eligible, input, style, targetIdx, cfg, rng);

  const attrCurrent = Object.fromEntries(Object.entries(input.attributes).map(([k, v]) => [k, v.value]));
  const attrLimits = Object.fromEntries(Object.entries(input.attributes).map(([k, v]) => [k, v.max]));
  plan.attributes = { ...attrCurrent };
  let insightAdded = 0;
  if (options.attributes && points.attributePoints > 0) {
    const weights = attributeWeights(style, options.focus, order.slice(0, 6));
    const { added } = distribute(points.attributePoints, weights, attrCurrent, attrLimits, rng);
    insightAdded = added.insight ?? 0;
    for (const k of Object.keys(added)) plan.attributes[k] = attrCurrent[k] + added[k];
  }

  const count = Math.max(1, (plan.attributes.insight ?? 1) + 3);
  let chosen = order.slice(0, count);
  if (options.moves) {
    const cap = EXTRA_POWER_CAP[rank] ?? Infinity;
    const extras = (input.extraMoves ?? []).filter(m => !m.maneuver && (m.power ?? 0) <= cap
      && (style === "mixed" || !isDamaging(m) || categoryOf(m) === style || categoryOf(m) === "both"));
    let k = 0;
    const [min, max] = String(options.extra ?? "0-0").split("-").map(Number);
    if (extras.length && max > 0) {
      k = randInt(rng, min || 0, max);
      k = Math.min(k, extras.length, Math.max(1, count - 2));
    } else if (max > 0) {
      plan.notes.push("noExtras");
    }
    const extraChosen = k > 0 ? orderMoves(extras, input, style, targetIdx, cfg, rng).slice(0, k) : [];
    const rest = orderMoves(eligible, input, style, targetIdx, cfg, rng, extraChosen).slice(0, count - extraChosen.length);
    chosen = [...rest, ...extraChosen];
    plan.moves = chosen;
    plan.extraMoves = extraChosen;
    if (rest.length + extraChosen.length < count) plan.notes.push("fewMoves");
  }

  if (options.attributes && points.attributePoints > 0) {
    const split = damageSplit(chosen);
    plan.style = split ? (split.phys >= 0.75 ? "physical" : split.spec >= 0.75 ? "special" : "mixed") : style;
    const weights = attributeWeightsFromMoves(chosen, options.focus, style);
    const base = { ...attrCurrent, insight: attrCurrent.insight + insightAdded };
    const { added } = distribute(points.attributePoints - insightAdded, weights, base, attrLimits, rng);
    for (const k of Object.keys(attrCurrent)) plan.attributes[k] = base[k] + (added[k] ?? 0);
  }

  plan.skills = { ...input.skills };
  if (options.skills && points.skillPoints > 0) {
    const skillLimit = cfg.rankProgression[rank]?.skillLimit ?? 5;
    const movesForSkills = chosen;
    const weights = skillWeights(movesForSkills, cfg, options.focus);
    const limits = Object.fromEntries(cfg.skillKeys.map(k => [k, skillLimit]));
    const { added } = distribute(points.skillPoints, weights, input.skills, limits, rng, 0.35);
    for (const k of Object.keys(added)) plan.skills[k] = (input.skills[k] ?? 0) + added[k];
  }

  plan.social = Object.fromEntries(Object.entries(input.social).map(([k, v]) => [k, v.value]));
  if (options.social && points.socialPoints > 0) {
    const weights = Object.fromEntries(Object.keys(input.social).map(k => [k, 1]));
    const limits = Object.fromEntries(Object.entries(input.social).map(([k, v]) => [k, v.max]));
    const { added } = distribute(points.socialPoints, weights, plan.social, limits, rng, 0.9);
    for (const k of Object.keys(added)) plan.social[k] += added[k];
  }

  if (options.nature) {
    plan.personality = pick(rng, cfg.natures);
    if (input.gender !== "genderless") plan.gender = rng() < 0.5 ? "male" : "female";
  }

  if (options.ability && input.abilities.length > 1) {
    plan.ability = pick(rng, input.abilities).id;
  }

  return plan;
}
