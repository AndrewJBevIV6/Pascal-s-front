# Pascal's Front

A territory party game for two to four players, each on their own device, and four solitaires. One small Node program with no dependencies, in the manner of the Curriculum Tree service.

## Run locally

`node server.js`, then open `http://localhost:3000`. Open it in a second browser profile (or on a phone on the same network) for a second player, or add bots in the room.

## Deploy on Render

1. Put this folder in a Git repository and create a **Web Service** from it.
2. Runtime: Node. Build command: leave empty. Start command: `node server.js`.
3. Add a **Disk** and set `DATA_DIR` to its mount path (for example `/var/data`). Accounts live there. Without a disk the game still runs, but accounts are lost on each deploy.

## Accounts and rooms

- Anyone can create an account with a name and a password (six characters or more). No email. Passwords are stored salted and hashed (scrypt); sign-ins are cookies that last 90 days.
- A signed-in player opens a room and gets a four-letter code and an invitation link (`/#/r/CODE`). A friend who follows the link is asked to sign in and lands in the room.
- The host sets the board (7, 9 or 11 on a side), the number of rounds, and the planning time, may add bots, and starts the game.
- Rooms and games in progress live in memory: a restart or redeploy ends them. Accounts and win counts are kept.
- The solitaires need no account: `/#/solitaire`.

## What is stored

| File in `DATA_DIR` | Contents |
|---|---|
| `users.json` | Name, salted password hash, games played, wins |
| `sessions.json` | Sign-in tokens |

## Files

| File | What it is |
|---|---|
| `shared.js` | Arithmetic shared by server and page: binomials, prime factors, the friction species, the variable-table deeds and relations, dice counts |
| `game.js` | The rules engine and the bot. No I/O; the numbers to tune are near the top of each function |
| `server.js` | Accounts, rooms, the round clock, live updates (server-sent events) |
| `public/app.js` | The page: sign-in, room, board, dial, panels, replay |
| `public/pestle.js` | The double pestle, adapted from the friction exposition, as dial and replay figure |
| `public/cancel.js` | The cancellation round (explicit strike, and the first solitaire) |
| `public/solitaire.js` | Cancellation, Tableau, Differences, Splitting |
| `test/sim.js` | Bot-against-bot games, as a check on the rules: `npm run sim` |
| `test/api.js` | An end-to-end check over HTTP against a running server |

## Numbers worth tuning (all in `game.js` and `shared.js`)

- Unheld ground presses with 20, 30 under a deed (`weight`).
- Orders: 3, one more per 10 tiles held, 6 at most; extra orders cost 3, 5, 8 coins (`budget`, `EXTRA`).
- A strike costs 2 + half the tile's row number, rounded down (`strikeCost`), and allows 45 seconds.
- Income: 2, plus 1 per deed held, 1 per determined deed, 2 per complete relation (`resolve`).
- Score: 1 per tile, 3 per complete relation, 1 per 10 coins (`score`).
- Friction coefficients and terrain mix (`SPECIES` in `shared.js`, `bag` in `newGame`).
