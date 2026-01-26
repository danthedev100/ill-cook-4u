import { convertQuantity, type UnitConversion } from "../ingredients/conversions";
import { qualifiersHash } from "../ingredients/hash";
import { levenshteinSimilarity } from "../ingredients/similarity";
import type { Qualifiers } from "../ingredients/types";

export type IngredientSynonym = {
  synonym_text: string;
  canonical_name: string;
};

export type IngredientCanonical = {
  canonical_name: string;
  default_unit_norm: string | null;
};

export type AisleMapping = {
  canonical_name: string;
  aisle_id: string;
  user_id: string | null;
  source?: string | null;
};

export type RecipeIngredientRow = {
  id: string;
  recipe_id: string;
  original_text: string | null;
  quantity_value: number | null;
  quantity_min: number | null;
  quantity_max: number | null;
  unit_norm: string | null;
  canonical_name: string | null;
  qualifiers_json: Qualifiers | null;
};

export type RecipeSelection = {
  recipe_id: string;
  servings_multiplier: number;
  ingredients: RecipeIngredientRow[];
};

export type ShoppingItemRow = {
  shopping_list_id: string;
  canonical_name: string;
  qualifiers_hash: string;
  qualifiers_json: Qualifiers;
  unit_norm: string | null;
  quantity_total: number | null;
  quantity_display: string | null;
  aisle_id: string | null;
  status: "needed" | "have" | "optional" | "bought";
  item_key: string;
};

export type ShoppingItemSourceRow = {
  shopping_item_key: string;
  recipe_id: string;
  recipe_ingredient_id: string;
  quantity_value: number | null;
  unit_norm: string | null;
  original_text: string | null;
};

export type MergeReviewQueueRow = {
  user_id: string;
  shopping_list_id: string;
  type: "synonym" | "merge" | "unit";
  payload_json: Record<string, unknown>;
  status: "open" | "approved" | "rejected";
};

export type BuildShoppingListParams = {
  shopping_list_id: string;
  user_id: string;
  recipes: RecipeSelection[];
  unit_conversions: UnitConversion[];
  ingredient_synonyms: IngredientSynonym[];
  ingredient_canonicals: IngredientCanonical[];
  aisle_mappings: AisleMapping[];
  similarity_threshold?: number;
};

export type BuildShoppingListResult = {
  shopping_items: ShoppingItemRow[];
  shopping_item_sources: ShoppingItemSourceRow[];
  merge_review_queue: MergeReviewQueueRow[];
};

const DEFAULT_SIMILARITY_THRESHOLD = 0.88;

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function convertQuantityFlexible(
  value: number,
  fromUnit: string,
  toUnit: string,
  conversionsTable: UnitConversion[]
) {
  const direct = convertQuantity(value, fromUnit, toUnit, conversionsTable);
  if (direct !== null) return direct;
  const reverse = convertQuantity(value, toUnit, fromUnit, conversionsTable);
  if (reverse === null) return null;
  return Number((value / (reverse === 0 ? 1 : reverse)).toFixed(4));
}

function isOptional(qualifiers: Qualifiers, originalText: string | null) {
  if (qualifiers.optional === true) return true;
  if (typeof qualifiers.optional === "string") return true;
  if (!originalText) return false;
  return /\boptional\b|\bto taste\b/i.test(originalText);
}

function selectSynonym(
  canonicalName: string | null,
  originalText: string | null,
  synonymsMap: Map<string, string>
) {
  const canonicalKey = canonicalName ? normalizeText(canonicalName) : "";
  if (canonicalKey && synonymsMap.has(canonicalKey)) {
    return synonymsMap.get(canonicalKey) ?? canonicalName ?? canonicalKey;
  }
  if (!originalText) return canonicalName;

  const normalizedOriginal = normalizeText(originalText);
  if (synonymsMap.has(normalizedOriginal)) {
    return synonymsMap.get(normalizedOriginal) ?? canonicalName ?? normalizedOriginal;
  }

  for (const [synonymText, mappedCanonical] of synonymsMap.entries()) {
    const pattern = new RegExp(`\\b${synonymText}\\b`, "i");
    if (pattern.test(normalizedOriginal)) return mappedCanonical;
  }

  return canonicalName;
}

export function buildShoppingListItems(
  params: BuildShoppingListParams
): BuildShoppingListResult {
  const synonymsMap = new Map<string, string>();
  params.ingredient_synonyms.forEach((row) => {
    synonymsMap.set(normalizeText(row.synonym_text), row.canonical_name);
  });

  const defaultUnits = new Map<string, string>();
  params.ingredient_canonicals.forEach((row) => {
    if (row.default_unit_norm) {
      defaultUnits.set(normalizeText(row.canonical_name), row.default_unit_norm);
    }
  });

  const userAisles = new Map<string, string>();
  const globalAisles = new Map<string, string>();
  params.aisle_mappings.forEach((row) => {
    const key = normalizeText(row.canonical_name);
    if (row.user_id) userAisles.set(key, row.aisle_id);
    else globalAisles.set(key, row.aisle_id);
  });

  const mergeReviewQueue: MergeReviewQueueRow[] = [];
  const reviewKeys = new Set<string>();
  const synonymPairs = new Set<string>();

  const items = new Map<string, ShoppingItemRow>();
  const sources: ShoppingItemSourceRow[] = [];
  const canonicalSeen: string[] = [];
  const preferredUnitByGroup = new Map<string, string | null>();

  const similarityThreshold =
    params.similarity_threshold ?? DEFAULT_SIMILARITY_THRESHOLD;

  params.recipes.forEach((recipe) => {
    recipe.ingredients.forEach((ingredient) => {
      const multiplier =
        typeof recipe.servings_multiplier === "number" && recipe.servings_multiplier > 0
          ? recipe.servings_multiplier
          : 1;
      const qualifiers = ingredient.qualifiers_json ?? {};
      const canonicalFromRow = ingredient.canonical_name ?? "";
      const remappedCanonical = selectSynonym(
        canonicalFromRow || null,
        ingredient.original_text ?? null,
        synonymsMap
      );
      const canonicalName =
        remappedCanonical && remappedCanonical.length > 0
          ? remappedCanonical
          : normalizeText(ingredient.original_text ?? "");

      if (!canonicalName) return;

      const canonicalKey = normalizeText(canonicalName);
      const qualifiersHashValue = qualifiersHash(qualifiers);
      const unitNorm = ingredient.unit_norm ?? null;

      if (canonicalKey && !canonicalSeen.includes(canonicalKey)) {
        canonicalSeen.forEach((existing) => {
          const pairKey = [canonicalKey, existing].sort().join("::");
          if (synonymPairs.has(pairKey)) return;
          const similarity = levenshteinSimilarity(canonicalKey, existing);
          if (similarity >= similarityThreshold) {
            synonymPairs.add(pairKey);
            mergeReviewQueue.push({
              user_id: params.user_id,
              shopping_list_id: params.shopping_list_id,
              type: "synonym",
              payload_json: {
                candidate_a: canonicalKey,
                candidate_b: existing,
                similarity,
              },
              status: "open",
            });
          }
        });
        canonicalSeen.push(canonicalKey);
      }

      const groupKey = `${canonicalKey}::${qualifiersHashValue}`;
      const preferredUnit =
        defaultUnits.get(canonicalKey) ?? preferredUnitByGroup.get(groupKey) ?? unitNorm;
      if (!preferredUnitByGroup.has(groupKey)) {
        preferredUnitByGroup.set(groupKey, preferredUnit ?? null);
      }
      let targetUnit = preferredUnit ?? unitNorm;

      let quantityValue = ingredient.quantity_value;
      let quantityMin = ingredient.quantity_min;
      let quantityMax = ingredient.quantity_max;

      if (quantityValue !== null) {
        quantityValue = Number((quantityValue * multiplier).toFixed(4));
      }
      if (quantityMin !== null) {
        quantityMin = Number((quantityMin * multiplier).toFixed(4));
      }
      if (quantityMax !== null) {
        quantityMax = Number((quantityMax * multiplier).toFixed(4));
      }
      if (quantityValue === null) {
        quantityValue = quantityMin ?? null;
      }

      if (unitNorm && targetUnit && unitNorm !== targetUnit && quantityValue !== null) {
        const converted = convertQuantityFlexible(
          quantityValue,
          unitNorm,
          targetUnit,
          params.unit_conversions
        );
        if (converted === null) {
          const unitKey = `${canonicalKey}::${qualifiersHashValue}::${unitNorm}`;
          if (!reviewKeys.has(unitKey)) {
            reviewKeys.add(unitKey);
            mergeReviewQueue.push({
              user_id: params.user_id,
              shopping_list_id: params.shopping_list_id,
              type: "unit",
              payload_json: {
                canonical_name: canonicalName,
                qualifiers_hash: qualifiersHashValue,
                unit_a: targetUnit,
                unit_b: unitNorm,
              },
              status: "open",
            });
          }
          targetUnit = unitNorm;
        } else {
          quantityValue = converted;
        }
      }

      const itemKey = `${canonicalKey}::${qualifiersHashValue}::${targetUnit ?? ""}`;
      const existing = items.get(itemKey);

      const aisleId = userAisles.get(canonicalKey) ?? globalAisles.get(canonicalKey) ?? null;
      const optional = isOptional(qualifiers, ingredient.original_text ?? null);

      if (!existing) {
        items.set(itemKey, {
          shopping_list_id: params.shopping_list_id,
          canonical_name: canonicalName,
          qualifiers_hash: qualifiersHashValue,
          qualifiers_json: qualifiers,
          unit_norm: targetUnit ?? null,
          quantity_total: quantityValue,
          quantity_display: null,
          aisle_id: aisleId,
          status: optional ? "optional" : "needed",
          item_key: itemKey,
        });
      } else {
        if (existing.quantity_total !== null && quantityValue !== null) {
          existing.quantity_total = Number(
            (existing.quantity_total + quantityValue).toFixed(4)
          );
        } else {
          existing.quantity_total = null;
        }
        if (optional) existing.status = "optional";
      }

      sources.push({
        shopping_item_key: itemKey,
        recipe_id: recipe.recipe_id,
        recipe_ingredient_id: ingredient.id,
        quantity_value: quantityValue,
        unit_norm: targetUnit ?? null,
        original_text: ingredient.original_text ?? null,
      });
    });
  });

  return {
    shopping_items: Array.from(items.values()),
    shopping_item_sources: sources,
    merge_review_queue: mergeReviewQueue,
  };
}

export function mergeKeyFromItem(item: {
  canonical_name: string;
  qualifiers_hash: string;
  unit_norm: string | null;
}) {
  return `${normalizeText(item.canonical_name)}::${item.qualifiers_hash}::${
    item.unit_norm ?? ""
  }`;
}
