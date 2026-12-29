export const ACCOUNT_SUSPENDED_MESSAGE =
  "This account has been suspended. Contact Xedruo support if you think this is a mistake.";

export class AccountSuspendedError extends Error {
  constructor() {
    super(ACCOUNT_SUSPENDED_MESSAGE);
    this.name = "AccountSuspendedError";
  }
}

export function isAccountSuspended(error: unknown) {
  return error instanceof Error && error.name === "AccountSuspendedError";
}
