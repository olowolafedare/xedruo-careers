import { JobProvider } from "./types";
import { BaseJobProvider } from "./base-provider";
import { JobbermanProvider } from "./jobberman-provider";
import { WhatJobsProvider } from "./whatjobs-provider";
import { getDb } from "@/src/lib/db";
import { jobProviders } from "@/src/lib/db/schema";
import { eq } from "drizzle-orm";

type ProviderConstructor = new () => BaseJobProvider;

const providerClasses: Map<string, ProviderConstructor> = new Map<string, ProviderConstructor>([
  ["jobberman", JobbermanProvider],
  ["whatjobs", WhatJobsProvider],
]);

const providerInstances: Map<string, BaseJobProvider> = new Map();

export function registerProvider(slug: string, providerClass: ProviderConstructor) {
  providerClasses.set(slug, providerClass);
}

export function getProvider(slug: string): BaseJobProvider | null {
  if (providerInstances.has(slug)) {
    return providerInstances.get(slug)!;
  }

  const ProviderClass = providerClasses.get(slug);
  if (!ProviderClass) {
    return null;
  }

  const instance = new ProviderClass();
  providerInstances.set(slug, instance);
  return instance;
}

export function getAllProviders(): BaseJobProvider[] {
  return Array.from(providerClasses.keys()).map(slug => getProvider(slug)!).filter(Boolean);
}

export async function getActiveProvidersFromDb(): Promise<BaseJobProvider[]> {
  const db = getDb();
  const providers = await db
    .select()
    .from(jobProviders)
    .where(eq(jobProviders.isActive, true));

  return providers
    .map(p => getProvider(p.slug))
    .filter((p): p is BaseJobProvider => p !== null);
}

export async function syncAllProviders(params?: Record<string, unknown>): Promise<void> {
  const providers = await getActiveProvidersFromDb();
  
  for (const provider of providers) {
    try {
      console.log(`Syncing ${provider.name}...`);
      const result = await provider.sync(params);
      console.log(`${provider.name} sync result:`, result);
    } catch (error) {
      console.error(`Failed to sync ${provider.name}:`, error);
    }
  }
}

export type { JobProvider } from "./types";
export { BaseJobProvider } from "./base-provider";
export { JobbermanProvider } from "./jobberman-provider";
export { WhatJobsProvider } from "./whatjobs-provider";