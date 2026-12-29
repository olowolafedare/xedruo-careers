/**
 * Adds data for search engines to a page. The text comes from employers, so "<"
 * is escaped: otherwise a description holding a script tag would run as code.
 */
export function toSafeJson(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toSafeJson(data) }} />;
}
