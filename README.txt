Pokérole – Move Dex & Wild
by Shiraori Askiras · Foundry VTT V13–V14 · Pokérole system 0.6.8+ · English / German

A searchable move dex and a wild Pokémon generator.

Support my work: https://ko-fi.com/shiraori_askiras

INSTALL
Paste this manifest URL into Foundry (Add-on Modules → Install Module):
https://github.com/ShiraoriAskiras/pokerole-movedex/releases/latest/download/module.json

MOVE DEX
- "Move Dex" button in the Compendium or Items sidebar: every move from the
  compendiums and the world, with filters for type, category, power and more.
- Drag a move onto a sheet to teach it, or post it to chat.
- "Can learn": learnsets, TMs, egg and tutor moves from the games are loaded
  from PokéAPI (pokeapi.co). The GM picks which games count.

WILD POKÉMON GENERATOR
- Select Pokémon tokens and click the paw button: rank, moves (Insight + 3
  from the movepool), attributes and skills are set up in one click.
- Optional extra moves from the games, random nature, gender and ability.
- Can run automatically when tokens are dropped onto the scene.
- Right-click the button to reroll. Only the parts you tick are changed.

MACROS
game.modules.get("pokerole-movedex").api  (open, .wild.configure)
