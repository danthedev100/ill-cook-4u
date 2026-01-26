import crypto from "crypto";

import type { Qualifiers } from "./types";

export function qualifiersHash(qualifiers: Qualifiers) {
  const keys = Object.keys(qualifiers).sort();
  const normalized: Record<string, string | boolean> = {};
  keys.forEach((key) => {
    normalized[key] = qualifiers[key] as string | boolean;
  });
  const json = JSON.stringify(normalized);
  return crypto.createHash("sha1").update(json).digest("hex");
}

export function mergeKey(
  canonicalName: string,
  qualifiersHashValue: string,
  unitNorm: string | null
) {
  return `${canonicalName}::${qualifiersHashValue}::${unitNorm ?? ""}`;
}
