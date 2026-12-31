/** So long the size has to stay the same before the island is drawn anew. In milliseconds. */
export const CALM_TIME = 200;

/** A picture of the island and the scale it was drawn for. */
export interface IslandPicture<Picture> {
  picture: Picture;
  scale: number;
}

/**
 * Keeps the picture of the island. Drawing it takes longer than one picture of the game may take.
 * So while the size of the window changes, the old one stays and gets stretched, and the sharp one
 * is drawn once at the end. A new island is always drawn at once.
 */
export function keepIsland<Picture>(drawIsland: (ground: string, scale: number) => Picture) {
  let kept: (IslandPicture<Picture> & { ground: string }) | null = null;
  let lastScale = 0;
  let changedAt = 0;

  /** Gives the picture for this moment. The time is in milliseconds. */
  return (ground: string, scale: number, time: number): IslandPicture<Picture> => {
    if (scale !== lastScale) {
      lastScale = scale;
      changedAt = time;
    }
    const isOld = kept?.scale !== scale && time - changedAt >= CALM_TIME;
    if (!kept || kept.ground !== ground || isOld) {
      kept = { ground, scale, picture: drawIsland(ground, scale) };
    }
    return kept;
  };
}
