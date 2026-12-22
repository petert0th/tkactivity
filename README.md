# rákrák pleplep!!! 🌲

A static party game (plain HTML/CSS/JS) for GitHub Pages or local use: draw it, act it out, describe it or rhyme it, and walk a stone along a forest trail. No build step, no backend, no accounts. **The user interface is in Hungarian; code, comments and docs are in English.**

## Files

| File | Purpose |
|---|---|
| `index.html`, `game.js` | The game: teams, die, forest board, prompts, timer |
| `sound.js` | Sound effects and the mute button (all sounds are synthesised, no audio files) |
| `wordmanager.js` | **Szógyár** ("word factory"): a collapsible panel at the bottom of the page for managing the word list (`index.html#szogyar` opens it directly) |
| `words.html` | Redirect to `index.html#szogyar` (keeps old links working) |
| `store.js` | Shared word store used by both the game and the Szógyár |
| `style.css` | Shared styling |
| `words.json` | The shared word list (this is the one you upload to the repo) |
| `defaults.js` | Generated copy of `words.json`, so the game has a word list when opened from a file or offline |
| `tools/sync-defaults.py` | `words.json` → `defaults.js` |

## Deploying to GitHub Pages

1. Upload the folder contents to the root of your GitHub repo (the `tools/` folder can be left out).
2. **Settings → Pages**: branch `main`, root folder.
3. Open the GitHub Pages URL.

It also runs locally: open `index.html` (or use `python3 -m http.server`). Opened from a file (`file://`), it uses the embedded `defaults.js` list.

Each script and the stylesheet are linked with a `?v=<timestamp>` query string. Bump it on every deploy so browsers do not serve stale cached files.

## How to play

There is one game mode: the forest trail.

1. Add at least 2 teams (remove one with the ✕ button), then pick the turn time and the board size.
2. The team whose turn it is rolls **once per turn**, then may reveal the prompt (draw, act, describe, rhyme). The controls appear step by step: roll → reveal the word → timer / "Kitaláltuk!" (got it) / "Passz!" (pass). Within a game a word is drawn only once per category (the same word may appear in two different categories). Team names are unique.
3. On success the team's stone moves forward by the die value. On a pass the stone stays and the next team plays.
4. The first stone to reach the finish tile wins.

The game state (teams, stone positions, current turn, roll, prompt, remaining time) is saved in the browser, so reloading or opening the word panel resumes in place, and the die cannot be re-rolled.

## Word list and sharing

- The Szógyár and the game use the **same** list: localStorage key `rakrak_custom_pool`, format `{ "category": ["word", ...] }`, identical to `words.json` and to earlier exports.
- A fresh browser (no local save yet) shows and plays the repo's `words.json`, but does **not** save it automatically, so later additions to the repo reach it. The first edit creates the browser's own local list.
- Nothing overwrites an existing local list on its own. To pick up new default words, use the Szógyár's "add missing words from the shared list" button: it only adds, never deletes.
- "Load shared list" and **import** overwrite the local list, so they ask for confirmation.
- Other confirmations: new game, delete team, delete word, leaving with unsaved edits.

GitHub Pages is static hosting, so the browser cannot write back to the repo. To share changes:

1. Szógyár → **export shared words.json**.
2. Replace `words.json` in the repo with it.
3. (Recommended) run `python3 tools/sync-defaults.py` and upload the refreshed `defaults.js` too.

No Supabase, login, token or separate database is needed.

## Notes

- Game state and word list are saved per browser/device (localStorage). Exporting `words.json` is the bridge between devices.
- Saving may not persist in a private browsing window.
- Reduced motion: if the system asks for less motion, stones jump into place and the die shows its result without tumbling.

## Interface

- Single page. The title in the header doubles as the **new game** button (with confirmation).
- Two collapsible panels at the bottom: **rules** and **Szógyár**.

## Duel mode (two players)

Available at setup when there are exactly two teams. With one-person teams, the other player is the guesser, so:

- **Shared roll per round:** the first player rolls, the second gets the same value (with a new word), so dice luck does not decide the game.
- Only the explainer moves, when the prompt succeeds.
- **The last turn is always played:** if the first player reaches the finish, the second still gets a turn.
- If both reach the finish, the one with more time left wins. Without a timer, or on equal time, a **decider round** follows (new word; whoever solves it while the other does not wins; if both or neither, repeat).
- State: the `duel`, `fin` and `decider` keys in `rakrak_game_state`.

## Guessing team (3+ teams)

With three or more teams (outside duel mode), after "Kitaláltuk!" the game asks which team guessed the word (Cancel goes back). The explaining team moves the die value; if another team guessed, it moves half the die value, rounded up. If both reach the finish in the same turn, the explaining team wins. With two teams or in duel mode there is no question.

## Logo and the word-panel lock

- The title (logo) is always the **new game** button. During a game, after confirmation the teams are kept; on the setup screen, after confirmation everything is cleared (teams, settings); the word list is never touched. With nothing entered it does nothing.
- The **Szógyár is read-only by default**: browse, search, filter and export are available; editing needs the "unlock editing" button, and it locks again on reload. This is accident protection.
- **Visitors cannot overwrite the `words.json` on GitHub**: their edits live only in their own browser's `localStorage`. The only way to change the shared list is to push a new `words.json` to the repo, which needs GitHub permissions (consider protecting `main` and giving write access only to yourself).

## Sounds

`sound.js`: every sound is synthesised in the browser with the Web Audio API (no audio files, no downloads, no licensing). A soft muffled button click; dice clacks; a "boink" per step (rising along a pentatonic scale); a low, buzzy G alarm when time runs out; a very quiet forest background (wind, birds, rustling, crickets, an owl). A **mute button** sits at the top right and the choice is remembered (`rakrak_muted`). Audio starts after the first tap/click (iOS requires this) and pauses when the tab goes to the background. On iPhones the silent switch also mutes web page audio.
