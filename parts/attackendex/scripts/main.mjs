import { AttackenDex, MODULE_ID } from "./attacken-dex.mjs";
import { GameData } from "./game-data.mjs";
import { HOST_ID, partKeybindings, partHandle } from "../../../scripts/merged/shared.mjs";
const __keys = partKeybindings("attackendex");
const __part = partHandle("attackendex");

Hooks.once("init", () => {
  GameData.registerSettings({
    onEditionsChange: () => AttackenDex.instance?.editionsChanged()
  });
  __keys.register("open", {
    name: "ATTACKENDEX.Keybinding.Name",
    hint: "ATTACKENDEX.Keybinding.Hint",
    editable: [],
    onDown: () => {
      AttackenDex.open();
      return true;
    }
  });
});

Hooks.once("ready", () => {
  const module = __part;
  if (module) {
    module.api = {
      open: (filters) => AttackenDex.open(filters),
      AttackenDex,
      GameData,
      debug: () => GameData.debugTeam()
    };
  }
});

function injectButton(html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".attackendex-open")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.classList.add("attackendex-open");
  button.innerHTML = `<i class="fa-solid fa-book-open" inert></i> ${game.i18n.localize("ATTACKENDEX.Title")}`;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    AttackenDex.open();
  });

  const actions = root.querySelector(".header-actions");
  if (actions) {
    actions.append(button);
    return;
  }
  const header = root.querySelector(".directory-header");
  if (header) header.prepend(button);
  else root.prepend(button);
}

Hooks.on("renderCompendiumDirectory", (app, html) => injectButton(html));
Hooks.on("renderItemDirectory", (app, html) => injectButton(html));

const refresh = foundry.utils.debounce(() => AttackenDex.instance?.reload(), 400);

for (const hook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(hook, (item) => {
    if (item?.type === "move" && !item.parent) refresh();
  });
}
Hooks.on("updateCompendium", () => refresh());

const refreshDetail = foundry.utils.debounce(() => AttackenDex.instance?.refreshDetail(), 150);
Hooks.on("controlToken", () => refreshDetail());

const teamChanged = foundry.utils.debounce((actorId) => AttackenDex.instance?.teamChanged(actorId), 400);
Hooks.on("createActor", (actor) => {
  if (actor.type === "pokemon") teamChanged();
});
Hooks.on("deleteActor", (actor) => {
  if (actor.type === "pokemon") teamChanged(actor.id);
});
Hooks.on("updateActor", (actor, changes) => {
  if (actor.type !== "pokemon") return;
  const relevant = ["ownership", "name", "system.pokedexId", "system.species", `flags.${HOST_ID}`]
    .some((path) => foundry.utils.hasProperty(changes, path));
  if (relevant) teamChanged(actor.id);
});
