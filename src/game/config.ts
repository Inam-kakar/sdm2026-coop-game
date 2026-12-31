/** All numbers that change how the game feels. Times are in seconds, lengths in tiles. */
export const CONFIG = {
  minPlayers: 2,
  maxPlayers: 4,
  roundSeconds: 180,
  /** How many tiles everybody walks in a second. */
  walkSpeed: 3,
  /** The body is a circle. Below half a tile, so everybody fits through a gap of one tile. */
  bodyRadius: 0.3,
  /** How far a player reaches, from the middle of the body. Longer than the way around a corner of the lighthouse. */
  reach: 1.5,
  /** How long a gatherer can stay in the dark before they freeze. */
  warmthSeconds: 6,
  /** How many seconds of warmth come back in one second in the light. */
  warmingSpeed: 2,
  /** How long the carrier has to stand next to a frozen gatherer to thaw them. */
  thawSeconds: 2,
  /** The warmth after that, in seconds. Less than full, so they have to stay near the light. */
  thawedWarmth: 3,
  /** The team loses when all gatherers are frozen together for this long. */
  allFrozenSeconds: 5,
  /** How long the lantern stays with its new carrier before it can be handed over again. */
  handOverWait: 1,
  /** How long a full lantern burns. */
  oilSeconds: 60,
  /** How far the lantern shines. An empty one still glows, so the team can save the round. */
  lightRadius: { empty: 1.5, full: 5 },
  /** Shards that have to reach the lighthouse, by number of players. */
  shardsToWin: { 2: 6, 3: 9, 4: 12 },
  /** Shards on the island that the round does not need, so nobody has to find the last one. */
  extraShards: 3,
  /** A round needs two refills of the lantern. The other cans are for lost time. */
  oilCans: 4,
  /** How long it takes until a new can appears for one that was used. */
  newCanSeconds: 20,
  /** Shards and oil cans lie at least this far from the lighthouse. */
  thingDistance: 12,
  /** How far from the lighthouse the players start. */
  startDistance: 2,
  /** Width and height of the map, with the water around the island. */
  mapSize: 48,
  /** The island is one big circle with smaller circles around it. See createLand. */
  islandRadius: 15,
  capes: 7,
  capeRadius: { min: 7, max: 13 },
  /** How far they are from the middle, at most, to each side. Their middle stays in the big one. */
  capeDistance: 9,
  /** How far the lighthouse is from the middle, at most, to each side. */
  lighthouseShift: 3,
  /** The part of the land that is rock. */
  rockShare: 0.14,
  /** The biggest group of rocks. Many groups are smaller, and some are a single rock. */
  rockGroup: 14,
  bots: {
    /** A way around rocks is about this much longer than a straight line. */
    detour: 1.4,
    /** The warmth that a bot keeps for bad luck when it goes into the dark, in seconds. */
    spareWarmth: 1,
    /** A bot without a job stays this near to the carrier, as a part of the light. */
    followShare: 0.5,
    /** From this much oil on, in seconds, one bot fetches a can. */
    lowOil: 30,
    /** From this much on, a bot even leaves its shard behind for it. */
    urgentOil: 12,
  },
} as const;
