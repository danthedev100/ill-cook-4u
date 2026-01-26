import { normalizeUnit } from "@/lib/units/normalize";

const IMPERIAL_TO_METRIC: Record<
  string,
  { unit: "g" | "ml"; multiplier: number }
> = {
  oz: { unit: "g", multiplier: 28.3495 },
  lb: { unit: "g", multiplier: 453.592 },
  cup: { unit: "ml", multiplier: 240 },
  tbsp: { unit: "ml", multiplier: 15 },
  tsp: { unit: "ml", multiplier: 5 },
};

const FRACTION_MAP: Record<string, string> = {
  "½": "1/2",
  "¼": "1/4",
  "¾": "3/4",
  "⅓": "1/3",
  "⅔": "2/3",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

function normalizeFractionChars(value: string) {
  let next = value;
  Object.entries(FRACTION_MAP).forEach(([char, replacement]) => {
    next = next.replaceAll(char, replacement);
  });
  next = next.replace(/(\d)(\d\/\d)/g, "$1 $2");
  return next;
}

export function stripLeadingMarkers(value: string) {
  return value
    .replace(
      /^\s*(?:[\u25A1\u25A0\u25A2\u25A3\u25AA\u25AB\u25CF\u25CB\u25EF]|[-*•]|—|–|\d+\.|\d+\)|[a-zA-Z]\.|[a-zA-Z]\))\s+/,
      ""
    )
    .trim();
}

export function parseQuantity(input: string) {
  const cleaned = normalizeFractionChars(input).trim();
  if (!cleaned) return null;

  const fractionMatch = cleaned.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (fractionMatch) {
    const whole = Number(fractionMatch[1]);
    const numerator = Number(fractionMatch[2]);
    const denominator = Number(fractionMatch[3]);
    return whole + numerator / denominator;
  }

  const simpleFraction = cleaned.match(/^(\d+)\/(\d+)$/);
  if (simpleFraction) {
    return Number(simpleFraction[1]) / Number(simpleFraction[2]);
  }

  const numeric = Number(cleaned.replace(",", "."));
  return Number.isFinite(numeric) ? numeric : null;
}

export function parseNumericValue(value: number | string | null | undefined) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return parseQuantity(value);
  return null;
}

export function convertImperialToMetric(quantity: number, unit: string) {
  const normalized = normalizeUnit(unit);
  if (!normalized) return { quantity, unit };
  const conversion = IMPERIAL_TO_METRIC[normalized];
  if (!conversion) return { quantity, unit: normalized };

  const metricQuantity = Number((quantity * conversion.multiplier).toFixed(2));
  return { quantity: metricQuantity, unit: conversion.unit };
}

function isQuantityToken(token: string) {
  return /^[\d/.,]+$/.test(token) || /[¼½¾⅓⅔⅛⅜⅝⅞]/.test(token);
}

function isUnitToken(token: string) {
  return /^[a-zA-Z]+\.?$/.test(token);
}

export function parseIngredientLineRaw(line: string) {
  const trimmed = stripLeadingMarkers(line.replace(/\s+/g, " ").trim());
  if (!trimmed) {
    return { raw_text: line, name: "", quantity: null, unit: null };
  }

  const tokens = trimmed.split(" ");
  const quantityTokens: string[] = [];
  let cursor = 0;

  while (cursor < tokens.length && isQuantityToken(tokens[cursor])) {
    quantityTokens.push(tokens[cursor]);
    cursor += 1;
  }

  const quantityText = quantityTokens.join(" ");
  const quantity = parseQuantity(quantityText);
  if (quantityTokens.length === 0 || quantity === null) {
    return { raw_text: line, name: trimmed, quantity: null, unit: null };
  }

  const unitTokens: string[] = [];
  if (cursor < tokens.length && isUnitToken(tokens[cursor])) {
    unitTokens.push(tokens[cursor]);
    cursor += 1;
    if (
      unitTokens[0].toLowerCase().replace(".", "") === "fl" &&
      cursor < tokens.length &&
      isUnitToken(tokens[cursor])
    ) {
      unitTokens.push(tokens[cursor]);
      cursor += 1;
    }
  }

  const unit = unitTokens.join(" ").toLowerCase().replace(/\.$/, "") || null;
  const name = tokens.slice(cursor).join(" ").trim() || trimmed;

  return { raw_text: line, name, quantity, unit };
}

export function parseIngredientLine(line: string) {
  const parsed = parseIngredientLineRaw(line);
  if (parsed.quantity === null || !parsed.unit) {
    return parsed;
  }

  const converted = convertImperialToMetric(parsed.quantity, parsed.unit);
  return {
    ...parsed,
    quantity: converted.quantity,
    unit: converted.unit,
  };
}
