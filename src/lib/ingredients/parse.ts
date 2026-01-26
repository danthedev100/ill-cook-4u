import { BRAND_CANDIDATES } from "./brands";
import { canonicalizeName } from "./canonicalize";
import { normalizeUnit } from "./units";
import type { ParsedIngredient, Qualifiers } from "./types";

const PREP_WORDS = [
  "chopped",
  "minced",
  "diced",
  "sliced",
  "grated",
  "crushed",
  "ground",
  "shredded",
  "finely",
  "roughly",
];

const OPTIONAL_MARKERS = ["optional", "to taste", "as needed"];

const FRACTIONS: Record<string, number> = {
  "1/2": 0.5,
  "1/3": 0.3333,
  "2/3": 0.6667,
  "1/4": 0.25,
  "3/4": 0.75,
  "1/8": 0.125,
  "3/8": 0.375,
  "5/8": 0.625,
  "7/8": 0.875,
};

function normalizeFractions(value: string) {
  return value
    .replace(/½/g, "1/2")
    .replace(/⅓/g, "1/3")
    .replace(/⅔/g, "2/3")
    .replace(/¼/g, "1/4")
    .replace(/¾/g, "3/4")
    .replace(/⅛/g, "1/8")
    .replace(/⅜/g, "3/8")
    .replace(/⅝/g, "5/8")
    .replace(/⅞/g, "7/8");
}

function parseNumber(token: string) {
  const normalized = normalizeFractions(token.trim());
  if (FRACTIONS[normalized]) return FRACTIONS[normalized];
  if (normalized.includes("/")) {
    const [num, den] = normalized.split("/").map(Number);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseQuantityRange(text: string) {
  const normalized = normalizeFractions(text.toLowerCase());
  const rangeMatch = normalized.match(/^(\d+(?:\s+\d\/\d|\.\d+|\/\d+)?)\s*(?:-|to)\s*(\d+(?:\s+\d\/\d|\.\d+|\/\d+)?)/);
  if (rangeMatch) {
    const min = parseMixedNumber(rangeMatch[1]);
    const max = parseMixedNumber(rangeMatch[2]);
    return { quantity_min: min, quantity_max: max, quantity_value: null };
  }
  const single = parseMixedNumber(normalized);
  return single !== null
    ? { quantity_min: null, quantity_max: null, quantity_value: single }
    : { quantity_min: null, quantity_max: null, quantity_value: null };
}

function parseMixedNumber(text: string) {
  const normalized = normalizeFractions(text.trim());
  const parts = normalized.split(" ").filter(Boolean);
  if (parts.length === 2) {
    const whole = parseNumber(parts[0]);
    const frac = parseNumber(parts[1]);
    if (whole !== null && frac !== null) return whole + frac;
  }
  return parseNumber(normalized);
}

function extractBrand(text: string) {
  const lower = text.toLowerCase();
  const match = BRAND_CANDIDATES.find((brand) => lower.startsWith(brand));
  return match ?? null;
}

function extractQualifiers(text: string, qualifiers: Qualifiers) {
  let remaining = text;
  PREP_WORDS.forEach((prep) => {
    if (remaining.includes(prep)) {
      qualifiers[prep] = true;
      remaining = remaining.replace(new RegExp(`\\b${prep}\\b`, "g"), "").trim();
    }
  });
  OPTIONAL_MARKERS.forEach((marker) => {
    if (remaining.includes(marker)) {
      qualifiers[marker.replace(/\s+/g, "_")] = true;
      remaining = remaining.replace(marker, "").trim();
    }
  });
  return remaining.replace(/\s+/g, " ").trim();
}

export function parseIngredientLine(text: string): ParsedIngredient {
  const original_text = text;
  let working = normalizeFractions(text.toLowerCase()).replace(/\s+/g, " ").trim();

  const qualifiers: Qualifiers = {};
  const brand_candidate = extractBrand(working);
  if (brand_candidate) {
    qualifiers.brand = brand_candidate;
  }

  let quantity_value: number | null = null;
  let quantity_min: number | null = null;
  let quantity_max: number | null = null;
  let unit_raw: string | null = null;
  let unit_norm: string | null = null;

  // Leading quantity pattern
  const leadingMatch = working.match(
    /^([\d/.\s]+(?:to|-)?[\d/.\s]*)\s+([a-zA-Z.]+)?\s*(.*)$/
  );
  if (leadingMatch) {
    const quantityPart = leadingMatch[1].trim();
    const unitPart = (leadingMatch[2] ?? "").trim();
    const remainder = leadingMatch[3].trim();
    const range = parseQuantityRange(quantityPart);
    quantity_value = range.quantity_value;
    quantity_min = range.quantity_min;
    quantity_max = range.quantity_max;
    const normalizedUnit = unitPart ? normalizeUnit(unitPart) : null;
    const allowedUnits = new Set([
      "tsp",
      "tbsp",
      "cup",
      "ml",
      "l",
      "g",
      "kg",
      "oz",
      "lb",
      "pcs",
    ]);
    if (normalizedUnit && allowedUnits.has(normalizedUnit)) {
      unit_raw = unitPart;
      unit_norm = normalizedUnit;
      working = remainder || working;
    } else {
      unit_raw = null;
      unit_norm = null;
      working = [unitPart, remainder].filter(Boolean).join(" ").trim();
    }
  } else {
    // Trailing quantity pattern (e.g., "Hellmann's mayonnaise 2 tbsp")
    const trailingMatch = working.match(/^(.*)\s+([\d/.\s]+(?:to|-)?[\d/.\s]*)\s+([a-zA-Z.]+)$/);
    if (trailingMatch) {
      working = trailingMatch[1].trim();
      const quantityPart = trailingMatch[2].trim();
      const unitPart = trailingMatch[3].trim();
      const range = parseQuantityRange(quantityPart);
      quantity_value = range.quantity_value;
      quantity_min = range.quantity_min;
      quantity_max = range.quantity_max;
      unit_raw = unitPart;
      unit_norm = normalizeUnit(unitPart);
    }
  }

  let name_segment = extractQualifiers(working, qualifiers);
  if (!name_segment) {
    name_segment = working;
  }

  const canonicalized = canonicalizeName(name_segment);
  Object.assign(qualifiers, canonicalized.qualifiers_json);

  const parse_confidence = Math.min(
    1,
    0.2 +
      (quantity_value !== null || quantity_min !== null ? 0.3 : 0) +
      (unit_norm ? 0.2 : 0) +
      (name_segment ? 0.3 : 0)
  );

  return {
    original_text,
    quantity_value,
    quantity_min,
    quantity_max,
    unit_raw,
    unit_norm,
    name_segment,
    canonical_name: canonicalized.canonical_name || null,
    qualifiers_json: qualifiers,
    brand_candidate: brand_candidate,
    parse_confidence,
  };
}
