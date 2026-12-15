import { partHandleById } from "../../../scripts/merged/shared.mjs";

const DEX = "pokerole-attackendex";

const INDEX_FIELDS = [
  "type", "system.type", "system.category", "system.power",
  "system.accAttr1", "system.accSkill1", "system.accSkill1var", "system.dmgMod1",
  "system.attributes", "flags.babele.originalName"
];

let moveIndex = null;

export function dexAvailable() {
  const mod = partHandleById(DEX);
  return !!(mod?.active && mod.api?.GameData);
}

export function clearMoveIndex() {
  moveIndex = null;
}

function normalize(entry, uuid, GD) {
  const s = entry.system ?? {};
  return {
    uuid,
    id: uuid,
    name: entry.name ?? "",
    slug: GD.moveKey(entry.name, entry.flags?.babele?.originalName),
    type: s.type || "none",
    category: s.category || "support",
    power: Number(s.power) || 0,
    accAttr: s.accAttr1,
    accSkill: s.accSkill1,
    accSkillVar: s.accSkill1var,
    dmgMod: s.dmgMod1,
    maneuver: !!s.attributes?.maneuver,
    extra: true
  };
}

async function buildIndex(GD) {
  const map = new Map();
  for (const pack of game.packs) {
    if (pack.documentName !== "Item") continue;
    let index;
    try {
      index = await pack.getIndex({ fields: INDEX_FIELDS });
    } catch (err) {
      console.warn(`pokerole-wild | Could not read ${pack.collection}`, err);
      continue;
    }
    for (const entry of index) {
      if (entry.type !== "move") continue;
      const move = normalize(entry, entry.uuid ?? pack.getUuid(entry._id), GD);
      if (move.slug && !map.has(move.slug)) map.set(move.slug, move);
    }
  }
  for (const item of game.items.filter(i => i.type === "move")) {
    const move = normalize(item.toObject(), item.uuid, GD);
    if (move.slug && !map.has(move.slug)) map.set(move.slug, move);
  }
  return map;
}

export function moveSlugOf(item) {
  const GD = partHandleById(DEX)?.api?.GameData;
  if (!GD) return item.name?.toLowerCase();
  return GD.moveKey(item.name, item.flags?.babele?.originalName);
}

export async function extraCandidates(actor, ownSlugs) {
  if (!dexAvailable()) return null;
  const GD = partHandleById(DEX).api.GameData;
  try {
    await GD.loadNames();
    moveIndex ??= await buildIndex(GD);
    await GD.loadLearnset(actor);
    const learnset = GD.learnsets.get(actor.id);
    if (!learnset?.moves) return [];
    const result = [];
    for (const [slug, methods] of Object.entries(learnset.moves)) {
      if (ownSlugs.has(slug)) continue;
      const move = moveIndex.get(slug);
      if (move) result.push({ ...move, methods });
    }
    return result;
  } catch (err) {
    console.warn(`pokerole-wild | No game data for ${actor.name}`, err);
    return [];
  }
}
