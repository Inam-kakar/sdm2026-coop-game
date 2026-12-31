# Lantern

A small online cooperative browser game for 2 to 4 players, built with AI agents for SDM 2026.

**Play: https://lantern-coop.onrender.com**

The server is free and sleeps when nobody plays. The first visit can take about a minute.

![Four players on the dark island. One carries the lantern, and only its circle of light is clear.](docs/game.jpg)

## How to play

You are on a dark island. Together you bring shards of light to the lighthouse, before the three minutes are over. Everybody wins or loses together.

1. Open the link, write your name and press **Create room**.
2. Send your friends the link of the room or its four letters. No friends there? Press **Add a bot**. One person and one bot are enough.
3. The person who made the room presses **Start the round**.

| Role                  | What you do                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| The lantern (one)     | You light the way. Stay with the others, because they freeze in the dark. Stand beside a frozen friend for two seconds to thaw them                |
| Gatherer (all others) | You carry one thing at a time. Bring shards to the lighthouse, and oil to the one with the lantern. Without oil the light gets smaller and smaller |

The game picks who starts with the lantern.

| Key                                                                   | What it does                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or the arrow keys | Walk                                                                                                        |
| <kbd>E</kbd> or <kbd>Space</kbd>                                      | Pick up what lies beside you, or drop it. With the lantern: hand it to a friend beside you with empty hands |

Shards and oil are delivered by walking up to the lighthouse or to the lantern. You lose when the time is over, or when all gatherers are frozen together.

Bots play both roles. They follow the same rules and go through the same server code as people. A friend who joins a full team takes the place of a bot.

## Run it on your own computer

You need [Node 24](https://nodejs.org) and Git.

```
git clone https://github.com/Inam-kakar/sdm2026-coop-game.git
cd sdm2026-coop-game
npm install
npm run dev
```

Open http://localhost:5173. For a second player, open the link of the room in another window.

`npm run check` runs lint, type check and all tests. `npm run build` and then `npm start` run the finished game like the live server does.

## How it was built

- [CLAUDE.md](CLAUDE.md) has the rules that the AI agents work with, and the layout of the code.
- [HARNESS.md](HARNESS.md) says what each part of the harness prevents and which real mistakes it caught.
- [evals/results](evals/results) has every run of an agent that was measured, also the failed one.
