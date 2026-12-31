# Classless

A tabletop game with no classes. Everyone starts with 20 HP, 3 XP and no abilities, then spends XP on any trait they like. Play it at https://dexwire.github.io/classless/

## How it plays

- **Rolls** work like D&D: d20 plus a modifier against a target number, with advantage, disadvantage and critical hits.
- **Scores** start at 10. Each trait learned raises its score by 1, up to 20.
- **Every choice opens three more.** Pick Body, Mind or Power, then keep choosing until you reach a path.
- **Paths** open with one ability, then split into three branches, and each branch splits into three again. The first step costs 1 XP, the second 2 and the third 3. Knowing any 6 opens the path's mastery for 5 XP. You can learn them all.
- **Proficiency** starts at +2 and rises with total XP spent (15, 40, 80 and 130).
- **The dungeon master** switches sides with the button at the top right: ready-made stories told scene by scene, fights, maps, people, loose ends and notes. These are saved on the device, not online.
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
| `js/store.js`, `js/cloud.js` | Saving on the device and online |
| `js/app.js`, `css/app.css` | The pages |
| `server/` | The SpacetimeDB database, and the source of `vendor/cloud.js` |

Saved characters store trait ids made from their names, so renaming a trait removes it from existing characters.

## Switching on online saves

1. Sign up at https://spacetimedb.com and create a SpacetimeAuth project. Its default client has a client ID.
2. Add `https://dexwire.github.io/classless/` as a redirect URI for that client, and turn on the sign-in methods you want.
3. Put the client ID in both `js/config.js` and `server/src/settings.ts`.
4. Install the [SpacetimeDB CLI](https://spacetimedb.com/install), then run `cd server && npm install && spacetime login && spacetime publish -s maincloud classless`. If that name is taken, choose another and set it as `database` in `js/config.js`.

After changing the database, regenerate the browser code with `spacetime generate --lang typescript --out-dir bindings -p .` and `npm run build`.

## Credits

Icons by the artists of [game-icons.net](https://game-icons.net), used under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Fonts are Grenze Gotisch and Alegreya Sans, under the licenses in `fonts/`.
