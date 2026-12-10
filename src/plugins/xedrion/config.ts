import "server-only";

/**
 * Xedrion AI plugin configuration.
 *
 * The plugin is on only when the server-to-server key is configured. It can be
 * switched off without removing the key by setting XEDRION_ENABLED=false.
 * Nothing in this folder may be imported by client components: pass the result
 * of isXedrionEnabled() down as a prop instead.
 */

const DEFAULT_COMPANY_ASSISTANT_URL =
  "https://xedrion-ai.xedruo.com/api/company-assistant";

export type XedrionConfig = {
  apiKey: string;
  companyAssistantUrl: string;
};

export function getXedrionConfig(): XedrionConfig | null {
  if (process.env.XEDRION_ENABLED?.trim().toLowerCase() === "false") return null;

  // Must match XEDRION_COMPANY_API_KEY configured on the Xedrion AI Worker.
  const apiKey = process.env.XEDRION_COMPANY_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    companyAssistantUrl:
      process.env.XEDRION_COMPANY_ASSISTANT_URL?.trim() || DEFAULT_COMPANY_ASSISTANT_URL,
  };
}

export function isXedrionEnabled(): boolean {
  return getXedrionConfig() !== null;
}
