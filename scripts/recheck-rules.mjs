// Decides which runs of issue-accepted have to run again after a review.

/** @typedef {{ id: number, event: string, status: string, html_url: string }} Run */

/**
 * One pull request can have a red check from each event, and each has to turn green.
 * @param {Run[]} runs in any order
 * @returns {Run[]} the newest run of each event that belongs to a pull request
 */
export function newestPerEvent(runs) {
  return ["pull_request_target", "pull_request"].flatMap((event) =>
    runs
      .filter((run) => run.event === event)
      .sort((a, b) => b.id - a.id)
      .slice(0, 1),
  );
}
