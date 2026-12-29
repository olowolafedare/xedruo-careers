import "server-only";

import { getDb } from "../db";
import { accounts } from "../db/schema";
import { getActiveHold } from "../admin/holds";
import { AccountSuspendedError } from "./account-suspended";

type CentralIdentity = {
  id: string;
  email?: string | null;
};

export async function ensureLocalAccount(identity: CentralIdentity) {
  if (!identity.id) {
    throw new Error("Central Auth identity ID is required");
  }

  const db = getDb();
  const email = identity.email?.trim().toLowerCase() || null;

  const [account] = await db
    .insert(accounts)
    .values({
      xedruoIdentityId: identity.id,
      ...(email ? { email } : {}),
    })
    .onConflictDoUpdate({
      target: accounts.xedruoIdentityId,
      set: {
        ...(email ? { email } : {}),
        updatedAt: new Date(),
      },
    })
    .returning();

  if (!account) {
    throw new Error("Unable to provision HIREUO account");
  }

  // Every way of signing in comes through here before a session is made.
  if (await getActiveHold("account", account.id)) throw new AccountSuspendedError();

  return account;
}

