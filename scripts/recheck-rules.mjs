// Decides which runs of issue-accepted have to run again after a review.

/** @typedef {{ id: number, event: string, status: string, conclusion: string | null, html_url: string }} Run */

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

/**
 * GitHub blocks pull_request_target in public repositories until a person allows it. Such a run
 * never starts, shows no check in the pull request and can't be started again.
 * @param {Run} run
 */
export function neverStarted(run) {
  return run.conclusion === "startup_failure";
}
