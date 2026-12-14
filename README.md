# Christmas Trivia Showdown — Live Web Game

## What's in the folder
| File | Purpose |
|---|---|
| `index.html` | The game (player + host screens) |
| `engine.js` | Questions, answer key, scoring and ranking rules |
| `server.js` | Live game server for real devices (Node.js, no installs) |

## Option A — Live game across devices (recommended)
1. Install Node.js 16+ on the host computer (if needed).
2. In this folder run: `node server.js`  (custom PIN: `HOST_PIN=4321 node server.js`)
3. Open `http://localhost:3000` → **I'm the host** → PIN (default **2026**).
4. Share the "Share with players" link the server prints (paste it in Teams chat).
   Players must be on a network that can reach the host computer (same office network / VPN).
5. Screen-share the host stage. Use **Presenter view** to hide the host panel.

The game state is saved to `game-state.json`, so a server restart keeps scores. Use **Reset game** to start over.

## Option B — Local demo (no server)
Double-click `index.html`. Every tab in the same browser acts as a separate player — good for rehearsal or one shared screen.

## How it plays
- Up to 13 players join with their name (rejoin with the same name to keep their score).
- The host controls the slides; players follow live.
- If the host hasn't advanced, players can tap **Next question** to answer ahead. Results unlock as the host reveals each answer.
- Scoring is automatic: 1 point per correct answer. Halftime shows the live top 3.
- Final standings flag a tie for a top-2 spot; the bonus question (closest to 364) breaks it, and the winners slide crowns the top 2.
