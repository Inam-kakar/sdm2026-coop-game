/** All numbers that change how the game feels. Times are in seconds. */
export const CONFIG = {
  minPlayers: 2,
  maxPlayers: 4,
  roundSeconds: 180,
  /** How long a gatherer can stay in the dark before they freeze. */
  warmthSeconds: 6,
  /** How long a full lantern burns. */
  oilSeconds: 60,
  /** Shards that have to reach the lighthouse, by number of players. */
  shardsToWin: { 2: 4, 3: 7, 4: 10 },
} as const;
