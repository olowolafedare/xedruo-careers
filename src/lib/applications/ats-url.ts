/** A job in an employer's recruitment system, read from the job's web address. */
export type AtsPosting = { provider: "greenhouse" | "lever"; region: "global" | "eu"; board: string; postingId: string };

const BOARD = /^[a-z0-9][a-z0-9_-]{0,99}$/i;
const LEVER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBoardName(value: string) {
  return BOARD.test(value);
}

/** Checks the number an employer typed, since Greenhouse and Lever number their jobs differently. */
export function isPostingId(provider: string, value: string) {
  return provider === "greenhouse" ? /^\d{1,20}$/.test(value) : provider === "lever" ? LEVER_ID.test(value) : false;
}

/**
 * Only the employer's own board pages count. An address on the employer's website with a
 * Greenhouse number in it does not say which board it belongs to, so it is left alone.
 */
export function parseAtsUrl(value: string | null | undefined): AtsPosting | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  // Greenhouse's documented API covers these hosts. Its EU boards are not in those documents.
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    const [board, postingId] = parts[0] === "embed"
      ? [url.searchParams.get("for") ?? "", url.searchParams.get("token") ?? ""]
      : parts[1] === "jobs" ? [parts[0], parts[2] ?? ""] : ["", ""];
    return isBoardName(board) && isPostingId("greenhouse", postingId)
      ? { provider: "greenhouse", region: "global", board: board.toLowerCase(), postingId }
      : null;
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const [board = "", postingId = ""] = parts;
    return isBoardName(board) && isPostingId("lever", postingId)
      ? { provider: "lever", region: host === "jobs.eu.lever.co" ? "eu" : "global", board: board.toLowerCase(), postingId: postingId.toLowerCase() }
      : null;
  }
  return null;
}

/** The start of every job address on a board, for finding its jobs in the database. */
export function getBoardUrlPrefixes({ provider, region, board }: Pick<AtsPosting, "provider" | "region" | "board">) {
  return provider === "greenhouse"
    ? [`https://boards.greenhouse.io/${board}/jobs/`, `https://job-boards.greenhouse.io/${board}/jobs/`]
    : [`https://jobs.${region === "eu" ? "eu." : ""}lever.co/${board}/`];
}
