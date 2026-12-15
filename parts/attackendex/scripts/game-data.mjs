import { HOST_ID, partSettings } from "../../../scripts/merged/shared.mjs";
const __settings = partSettings("attackendex");

export const MODULE_ID = "pokerole-attackendex";

const API = "https://pokeapi.co/api/v2";
const CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv";

export const EDITIONS = [
  { id: "legends-za", groups: ["legends-za", "legends-z-a", "mega-dimension"], default: true },
  { id: "scarlet-violet", groups: ["scarlet-violet", "the-teal-mask", "the-indigo-disk"], default: true },
  { id: "sword-shield", groups: ["sword-shield", "the-isle-of-armor", "the-crown-tundra"], default: true },
  { id: "ultra-sun-ultra-moon", groups: ["ultra-sun-ultra-moon"], default: true }
];

const TM_PRIORITY = ["scarlet-violet", "legends-za", "sword-shield", "ultra-sun-ultra-moon"];

const GROUP_TO_EDITION = new Map(EDITIONS.flatMap((e) => e.groups.map((g) => [g, e.id])));

export function enabledEditions() {
  return EDITIONS.filter((e) => {
    try {
      return __settings.get(`edition.${e.id}`);
    } catch {
      return e.default;
    }
  }).map((e) => e.id);
}

const CACHE_VERSION = 5;
const MAX_PARALLEL = 4;
const TIMEOUT_MS = 20000;

const MOVE_ALIASES = {
  "vise-grip": "vice-grip",
  "hi-jump-kick": "high-jump-kick",
  "faint-attack": "feint-attack",
  "smellingsalt": "smelling-salts",
  "softboiled": "soft-boiled",
  "selfdestruct": "self-destruct",
  "doubleslap": "double-slap",
  "thundershock": "thunder-shock",
  "thunderpunch": "thunder-punch",
  "solarbeam": "solar-beam",
  "dynamicpunch": "dynamic-punch",
  "dragonbreath": "dragon-breath",
  "extremespeed": "extreme-speed",
  "ancientpower": "ancient-power",
  "bubblebeam": "bubble-beam",
  "poisonpowder": "poison-powder",
  "sonicboom": "sonic-boom",
  "featherdance": "feather-dance",
  "grasswhistle": "grass-whistle",
  "sand-attack": "sand-attack"
};

const REGIONS = [
  { pattern: /alola/i, suffix: "alola" },
  { pattern: /galar/i, suffix: "galar" },
  { pattern: /hisui/i, suffix: "hisui" },
  { pattern: /paldea/i, suffix: "paldea" }
];

export function moveSlug(name) {
  const slug = String(name ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return MOVE_ALIASES[slug] ?? slug;
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status} für ${url}`);
      error.status = response.status;
      throw error;
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

const fetchJson = async (url) => (await fetchWithTimeout(url)).json();
const fetchText = async (url) => (await fetchWithTimeout(url)).text();

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift() ?? [];
  return rows
    .filter((r) => r.length > 1)
    .map((r) => Object.fromEntries(header.map((name, i) => [name, r[i]])));
}

const csvRequests = new Map();
function fetchCsv(file) {
  if (!csvRequests.has(file)) {
    const request = fetchText(`${CSV}/${file}`).then(parseCsv);
    request.catch(() => csvRequests.delete(file));
    csvRequests.set(file, request);
  }
  return csvRequests.get(file);
}

export function nameKey(name) {
  return String(name ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’'`´]/g, "")
    .replace(/[\s\-‐–_.]+/g, " ")
    .trim();
}

async function pool(items, worker, size = MAX_PARALLEL) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      try {
        await worker(item);
      } catch (err) {
        console.warn(`${MODULE_ID} |`, err);
      }
    }
  });
  await Promise.all(runners);
}

export function extractLearnset(data) {
  const editions = {};
  const groups = new Set();
  for (const entry of data?.moves ?? []) {
    for (const d of entry.version_group_details ?? []) {
      const group = d.version_group?.name;
      if (!group) continue;
      groups.add(group);
      const edition = GROUP_TO_EDITION.get(group);
      if (!edition) continue;
      const moves = (editions[edition] ??= {});
      const list = (moves[entry.move.name] ??= []);
      const item = { m: d.move_learn_method?.name, l: d.level_learned_at ?? 0 };
      if (!list.some((x) => x.m === item.m && x.l === item.l)) list.push(item);
    }
  }
  return { editions, groups: [...groups] };
}

export function mergeEditions(editions, allowed = enabledEditions()) {
  const merged = {};
  for (const edition of allowed) {
    for (const [slug, methods] of Object.entries(editions?.[edition] ?? {})) {
      const list = (merged[slug] ??= []);
      for (const method of methods) list.push({ ...method, g: edition });
    }
  }
  return merged;
}

const memory = {};

function readCache(key) {
  if (!memory[key]) {
    const value = __settings.get(key);
    memory[key] = value?.v === CACHE_VERSION ? foundry.utils.deepClone(value) : { v: CACHE_VERSION };
    memory[key].entries ??= {};
  }
  return memory[key];
}

async function saveCache(key) {
  await __settings.set(key, readCache(key));
}

export const GameData = {
  tmError: null,

  learnsets: new Map(),

  registerSettings({ onEditionsChange } = {}) {
    for (const edition of EDITIONS) {
      __settings.register(`edition.${edition.id}`, {
        name: `ATTACKENDEX.Settings.Edition.${edition.id}`,
        hint: "ATTACKENDEX.Settings.EditionHint",
        scope: "world",
        config: true,
        type: Boolean,
        default: edition.default,
        onChange: () => onEditionsChange?.()
      });
    }
    for (const key of ["tmCache", "learnsetCache", "pokemonCache", "nameCache"]) {
      __settings.register(key, {
        scope: "client",
        config: false,
        type: Object,
        default: {}
      });
    }
  },

  team() {
    return game.actors
      .filter((actor) => actor.type === "pokemon" && actor.isOwner && actor.hasPlayerOwner)
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  },

  names: null,

  async loadNames() {
    const lang = game.i18n.lang;
    if (this.names?.lang === lang) return this.names;

    const cache = readCache("nameCache");
    let entry = cache.entries[lang];
    if (!entry) {
      try {
        const [languages, moves, moveNames, speciesNames] = await Promise.all([
          fetchCsv("languages.csv"),
          fetchCsv("moves.csv"),
          lang === "en" ? [] : fetchCsv("move_names.csv"),
          lang === "en" ? [] : fetchCsv("pokemon_species_names.csv")
        ]);
        const langIds = new Set(languages.filter((l) => l.iso639 === lang || l.identifier === lang).map((l) => l.id));
        const moveIds = new Map(moves.map((m) => [m.id, m.identifier]));
        entry = { ids: [...moveIds.values()], moves: {}, display: {}, species: {} };
        for (const row of moveNames) {
          if (!langIds.has(row.local_language_id)) continue;
          const identifier = moveIds.get(row.move_id);
          if (identifier && row.name) {
            entry.moves[nameKey(row.name)] = identifier;
            entry.display[identifier] = row.name;
          }
        }
        for (const row of speciesNames) {
          if (langIds.has(row.local_language_id) && row.name) entry.species[nameKey(row.name)] = Number(row.pokemon_species_id);
        }
        cache.entries[lang] = entry;
        await saveCache("nameCache");
      } catch (err) {
        console.warn(`${MODULE_ID} | Übersetzte Namen konnten nicht geladen werden`, err);
        entry = { ids: [], moves: {}, display: {}, species: {} };
      }
    }

    this.names = {
      lang,
      ids: new Set(entry.ids),
      moves: new Map(Object.entries(entry.moves)),
      display: new Map(Object.entries(entry.display ?? {})),
      species: new Map(Object.entries(entry.species))
    };
    return this.names;
  },

  moveKey(name, originalName) {
    if (originalName) return moveSlug(originalName);
    const slug = moveSlug(name);
    const names = this.names;
    if (!names) return slug;
    const translated = names.moves.get(nameKey(name));
    if (names.lang !== "en" && translated) return translated;
    if (names.ids.has(slug)) return slug;
    return translated ?? slug;
  },

  displayName(identifier) {
    return this.names?.display?.get(identifier)
      ?? String(identifier ?? "").replace(/-/g, " ").replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  },

  speciesId(species) {
    const map = this.names?.species;
    if (!map || !species) return 0;
    const candidates = [
      species,
      species.split("(")[0],
      species.replace(/\b(alola|alolan|galar|galarian|hisui|hisuian|paldea|paldean)\b(-?form)?/gi, "")
    ];
    for (const candidate of candidates) {
      const id = map.get(nameKey(candidate.replace(/[()]/g, " ")));
      if (id) return id;
    }
    return 0;
  },

  tms: null,

  tmIn(edition, slug) {
    return this.tms?.get(edition)?.get(slug) ?? null;
  },

  tmFor(slug) {
    const allowed = new Set(enabledEditions());
    for (const edition of TM_PRIORITY) {
      if (!allowed.has(edition)) continue;
      const label = this.tmIn(edition, slug);
      if (label) return label;
    }
    return null;
  },

  tmEntry(slug) {
    const allowed = new Set(enabledEditions());
    for (const edition of TM_PRIORITY) {
      if (!allowed.has(edition)) continue;
      const label = this.tmIn(edition, slug);
      if (label) return { label, edition };
    }
    return null;
  },

  async clearCache() {
    for (const key of ["tmCache", "learnsetCache", "pokemonCache", "nameCache"]) {
      await __settings.set(key, { v: CACHE_VERSION });
      delete memory[key];
    }
    this.tms = null;
    this.tmError = null;
    this.names = null;
    this.learnsets.clear();
  },

  async loadTMs() {
    if (this.tms) return this.tms;
    const cache = readCache("tmCache");
    if (cache.editions && Object.keys(cache.editions).length) {
      this.tms = new Map(Object.entries(cache.editions).map(([e, m]) => [e, new Map(Object.entries(m))]));
      return this.tms;
    }

    try {
      const [groups, machines, moves, items] = await Promise.all([
        fetchCsv("version_groups.csv"),
        fetchCsv("machines.csv"),
        fetchCsv("moves.csv"),
        fetchCsv("items.csv")
      ]);

      const groupEdition = new Map();
      for (const g of groups) {
        const edition = GROUP_TO_EDITION.get(g.identifier);
        if (edition) groupEdition.set(g.id, edition);
      }
      const moveIds = new Map(moves.map((m) => [m.id, m.identifier]));
      const itemIds = new Map(items.map((i) => [i.id, i.identifier]));

      const editions = {};
      for (const machine of machines) {
        const edition = groupEdition.get(machine.version_group_id);
        const slug = moveIds.get(machine.move_id);
        if (!edition || !slug) continue;
        const item = itemIds.get(machine.item_id) ?? "";
        const match = /^(tm|tr|hm)(\d+)$/i.exec(item);
        const label = match
          ? `${match[1].toUpperCase()}${match[2]}`
          : `TM${String(machine.machine_number).padStart(edition === "scarlet-violet" || edition === "legends-za" ? 3 : 2, "0")}`;
        (editions[edition] ??= {})[slug] = label;
      }
      if (!Object.keys(editions).length) throw new Error("Keine TM-Daten für die unterstützten Editionen");

      const tmCache = readCache("tmCache");
      tmCache.editions = editions;
      tmCache.loaded = Date.now();
      await saveCache("tmCache");
      this.tms = new Map(Object.entries(editions).map(([e, m]) => [e, new Map(Object.entries(m))]));
      this.tmError = null;
    } catch (err) {
      console.warn(`${MODULE_ID} | TM-Daten konnten nicht geladen werden`, err);
      this.tmError = err;
      this.tms = null;
    }
    return this.tms;
  },

  async loadTeam({ force = false } = {}) {
    const team = this.team();
    const todo = team.filter((actor) => force || !this.learnsets.has(actor.id) || this.learnsets.get(actor.id).status === "error");
    await pool(todo, (actor) => this.loadLearnset(actor));
    return team;
  },

  async loadLearnset(actor) {
    let pokemon = null;
    try {
      pokemon = await this._resolvePokemon(actor);
      if (!pokemon) {
        this.learnsets.set(actor.id, { status: "unknown" });
        return;
      }

      const cache = readCache("learnsetCache");
      let entry = cache.entries[pokemon];

      if (!entry) {
        const data = await fetchJson(`${API}/pokemon/${encodeURIComponent(pokemon)}`);
        entry = extractLearnset(data);
        cache.entries[pokemon] = entry;
        await saveCache("learnsetCache");
      }

      this.learnsets.set(actor.id, { pokemon, editions: entry.editions ?? {}, groups: entry.groups ?? [] });
      this.refreshLearnset(actor.id);
    } catch (err) {
      this.learnsets.set(actor.id, {
        status: err.status === 404 ? "unknown" : "error",
        pokemon,
        error: err
      });
      throw err;
    }
  },

  refreshLearnset(actorId) {
    const learnset = this.learnsets.get(actorId);
    if (!learnset?.editions) return;
    learnset.moves = mergeEditions(learnset.editions);
    learnset.found = enabledEditions().filter((e) => Object.keys(learnset.editions[e] ?? {}).length);
    learnset.status = Object.keys(learnset.moves).length ? "ok" : "notInGame";
  },

  editionAvailable(edition) {
    if (this.tms?.has(edition)) return true;
    for (const learnset of this.learnsets.values()) {
      if (Object.keys(learnset.editions?.[edition] ?? {}).length) return true;
    }
    return false;
  },

  refreshAll() {
    for (const id of this.learnsets.keys()) this.refreshLearnset(id);
  },

  async _resolvePokemon(actor) {
    const override = actor.getFlag(HOST_ID, "pokeapi");
    if (override) return moveSlug(override);

    const id = parseInt(String(actor.system?.pokedexId ?? "").replace(/^#/, ""), 10)
      || this.speciesId(actor.system?.species)
      || this.speciesId(actor.name);
    const species = actor.system?.species || actor.name;
    const key = `${id}|${species}`;

    const cache = readCache("pokemonCache");
    if (cache.entries[key]) return cache.entries[key];

    let name = null;
    if (id > 0) {
      const data = await fetchJson(`${API}/pokemon-species/${id}`);
      const varieties = data.varieties ?? [];
      const region = REGIONS.find((r) => r.pattern.test(`${species} ${actor.name}`));
      const regional = region && varieties.find((v) => v.pokemon?.name?.includes(`-${region.suffix}`));
      name = (regional ?? varieties.find((v) => v.is_default) ?? varieties[0])?.pokemon?.name ?? null;
    } else if (species) {
      name = moveSlug(species);
    }

    if (name) {
      cache.entries[key] = name;
      await saveCache("pokemonCache");
    }
    return name;
  },

  debugTeam() {
    const rows = this.team().map((actor) => {
      const l = this.learnsets.get(actor.id) ?? {};
      return {
        actor: actor.name,
        pokedexId: actor.system?.pokedexId,
        species: actor.system?.species,
        override: actor.getFlag(HOST_ID, "pokeapi") ?? "",
        pokeapi: l.pokemon ?? "",
        status: l.status ?? "nicht geladen",
        editionen: (l.found ?? []).join(", "),
        pokeapiGruppen: (l.groups ?? []).join(", "),
        attacken: Object.keys(l.moves ?? {}).length,
        fehler: l.error?.message ?? ""
      };
    });
    console.table(rows);
    return rows;
  },

  async setOverride(actor, value) {
    if (value) await actor.setFlag(HOST_ID, "pokeapi", value.trim());
    else await actor.unsetFlag(HOST_ID, "pokeapi");
    this.learnsets.delete(actor.id);
    try {
      await this.loadLearnset(actor);
    } catch (err) {
      console.warn(`${MODULE_ID} |`, err);
    }
  }
};
