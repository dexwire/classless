# Classless

A tabletop game with no classes. Everyone starts with 20 HP, 3 XP and no abilities, then spends XP on any trait they like. Play it at https://dexwire.github.io/classless/

## How it plays

- **Rolls** work like D&D: d20 plus a modifier against a target number, with advantage, disadvantage and critical hits.
- **Scores** start at 10. Each trait learned raises its score by 1, up to 20.
- **Every choice opens three more.** Pick Body, Mind or Power, then keep choosing until you reach a path.
- **Paths** open with one ability, then split into three branches, and each branch splits into three again. The first step costs 1 XP, the second 2 and the third 3. Knowing any 6 opens the path's mastery for 5 XP. You can learn them all.
- **Defeated enemies** give XP to everyone in the room: 1 for a weak one, 2 for a tougher one, 3 for a dangerous one and 5 for a boss.
- **Proficiency** starts at +2 and rises with total XP spent (15, 40, 80 and 130).
- **The table** is a grid map that grows as you explore. The dungeon master picks what is behind each door from three suggestions, or the app does it. Moving, attacks, abilities, doors, traps and loot follow the same rules as the character sheet.
- **The world map** is where a dungeon master starts. Pick one of three made-up worlds, paint on it, place towns and dungeons, and tap any place to go inside and build it. The party and its lobby travel along. Stairs, trap doors and doors to elsewhere work both ways, and every floor stays as the party left it.
- **Deciding together:** the party votes on doors and on where to go next. Ties can be settled with rock paper scissors, one against one or as a knockout.
- **Lobbies** let the dungeon master invite friends with a link. Characters stay on their player's device and can join any number of games.
- **If the dungeon master leaves,** the players stay where they are. Everything is kept on the dungeon master's device, and the game goes on when they open it again.
- **Voice chat** goes straight between the players' browsers. The lobby only introduces them. Some networks block direct connections, and there is no relay for those.
- **The dungeon master** switches sides at the bottom of the homepage: ready-made stories told scene by scene, fights, maps, people, loose ends and notes. These are saved on the device, not online.
- **Trading back** a trait is only possible while resting.

## The code

The site is plain HTML, CSS and JavaScript with no build step. Run `python3 -m http.server` and open http://localhost:8000. Run the tests with `npm test`.

| File | What it holds |
| --- | --- |
| `js/traits.js` | Every trait, as editable text |
| `js/tree.js` | How the choices are grouped in threes |
| `js/rules.js` | How scores, attacks, rests and learning work |
| `js/dice.js`, `js/dieshape.js` | Rolling dice, and drawing each one in its real shape |
| `js/dm.js`, `js/campaign.js` | The dungeon master's pages, and the fight, players, maps and notes behind them |
| `js/bestiary.js` | Every enemy, as editable text |
| `js/stories.js` | The ready-made stories, as editable text |
| `js/dungeon.js`, `js/ideas.js` | Rolling up dungeons, loot, traps, people and places |
| `js/game.js` | The table: the map with its panels, invites and settings |
| `js/world.js`, `js/places.js` | Growing the map, turns and everything that can happen on it |
| `js/board.js`, `js/art.js` | Showing the map, and drawing it in four styles |
| `js/worldmap.js`, `js/atlas.js`, `js/atlasart.js`, `js/atlasview.js` | The world map: its page, making and changing it, drawing it, and moving around it |
| `js/decide.js`, `js/meet.js` | Votes and rock paper scissors: the rules, and how they look |
| `js/net.js` | Lobbies |
| `js/voice.js` | Voice chat |
| `js/store.js`, `js/cloud.js` | Saving on the device and online |
| `js/app.js`, `css/app.css` | The pages |
| `server/` | The SpacetimeDB database, and the source of `vendor/cloud.js` |

Saved characters store trait ids made from their names, so renaming a trait removes it from existing characters.

## Lobbies and online saves

The dungeon master's device runs the game. Players join with a link, and the `classlesscrawler` database on SpacetimeDB passes messages between them. Nobody has to sign in to play.

To publish the database, install the [SpacetimeDB CLI](https://spacetimedb.com/install) and run `cd server && npm install && spacetime login && spacetime publish -s maincloud classlesscrawler`.

Saving characters online also needs a sign-in:

1. Create a SpacetimeAuth project at https://spacetimedb.com. Its default client has a client ID.
2. Add `https://dexwire.github.io/classless/` as a redirect URI for that client, and turn on the sign-in methods you want.
3. Put the client ID in both `js/config.js` and `server/src/settings.ts`, then publish again.

After changing the database, regenerate the browser code with `spacetime generate --lang typescript --out-dir bindings -p .` and `npm run build`.

## Credits

Icons by the artists of [game-icons.net](https://game-icons.net), used under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Fonts are Grenze Gotisch and Alegreya Sans, under the licenses in `fonts/`.
