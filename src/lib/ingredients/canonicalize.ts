import type { CanonicalizedName, Qualifiers } from "./types";
import { BRAND_CANDIDATES } from "./brands";

const KEY_QUALIFIERS = [
  "low-fat",
  "low fat",
  "spicy",
  "gluten-free",
  "gluten free",
  "fresh",
  "dried",
  "smoked",
];

function stripPunctuation(value: string) {
  return value.replace(/[^\w\s-]/g, "").replace(/\s+/g, " ").trim();
}

function removeLeadingBrand(name: string) {
  const lower = name.toLowerCase();
  for (const brand of BRAND_CANDIDATES) {
    if (lower.startsWith(brand)) {
      return name.slice(brand.length).trim();
    }
  }
  return name;
}

export function canonicalizeName(nameSegment: string): CanonicalizedName {
  let cleaned = stripPunctuation(nameSegment.toLowerCase());
  cleaned = removeLeadingBrand(cleaned);

  const qualifiers: Qualifiers = {};
  KEY_QUALIFIERS.forEach((qualifier) => {
    if (cleaned.includes(qualifier)) {
      qualifiers[qualifier.replace(/\s+/g, "-")] = true;
      cleaned = cleaned.replace(qualifier, "").trim();
    }
  });

  cleaned = cleaned.replace(/\s+/g, " ").trim();
  return {
    canonical_name: cleaned,
    qualifiers_json: qualifiers,
  };
}

export interface ICanonicalizer {
  canonicalize(nameSegment: string): CanonicalizedName;
}

export class StubCanonicalizer implements ICanonicalizer {
  canonicalize(nameSegment: string): CanonicalizedName {
    return canonicalizeName(nameSegment);
  }
}
