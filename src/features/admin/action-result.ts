export type ActionResult = { ok?: string; error?: string } | null;
export type StaffAction = (previous: ActionResult, form: FormData) => Promise<ActionResult>;

/** A problem the person can fix. Its message is shown to them. */
export class ActionError extends Error {}
