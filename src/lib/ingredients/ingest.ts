import { parseIngredientLine } from "@/lib/ingredients/parse";
import { canonicalizeName } from "@/lib/ingredients/canonicalize";
import { normalizeUnit } from "@/lib/ingredients/units";
import { stripLeadingMarkers } from "@/lib/units/metric";

export type IngredientInput = {
  raw_text: string;
  name?: string | null;
  quantity?: number | null;
  unit?: string | null;
  section?: string | null;
};

export function buildIngredientInsertPayload(
  recipeId: string,
  ingredients: IngredientInput[]
) {
  return ingredients.map((ingredient, index) => {
    const cleanedRaw = stripLeadingMarkers(ingredient.raw_text);
    const parsed = parseIngredientLine(cleanedRaw || ingredient.raw_text);

    const manualName = ingredient.name?.trim() || "";
    const manualUnitRaw = ingredient.unit?.trim() || "";
    const manualQuantity = ingredient.quantity ?? null;

    const canonicalized = manualName ? canonicalizeName(manualName) : null;
    const canonicalName =
      canonicalized?.canonical_name || parsed.canonical_name || parsed.name_segment;
    const qualifiers = canonicalized?.qualifiers_json ?? parsed.qualifiers_json;

    const unitNorm = manualUnitRaw
      ? normalizeUnit(manualUnitRaw)
      : parsed.unit_norm;

    const quantityValue = manualQuantity ?? parsed.quantity_value ?? parsed.quantity_min ?? null;

    return {
      recipe_id: recipeId,
      raw_text: cleanedRaw || ingredient.raw_text,
      name: canonicalName || manualName || parsed.name_segment || cleanedRaw || ingredient.raw_text,
      quantity: quantityValue,
      unit: unitNorm ?? parsed.unit_raw ?? null,
      section: ingredient.section?.trim() || null,
      order_index: index,
      line_index: index,
      original_text: cleanedRaw || ingredient.raw_text,
      quantity_value: quantityValue,
      quantity_min: parsed.quantity_min,
      quantity_max: parsed.quantity_max,
      unit_raw: manualUnitRaw || parsed.unit_raw,
      unit_norm: unitNorm,
      canonical_name: canonicalName || null,
      qualifiers_json: qualifiers,
      brand_candidate: parsed.brand_candidate,
      parse_confidence: parsed.parse_confidence,
    };
  });
}
