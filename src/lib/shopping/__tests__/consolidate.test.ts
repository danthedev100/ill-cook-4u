import { describe, expect, it } from "vitest";

import type { UnitConversion } from "../../ingredients/conversions";
import { buildShoppingListItems } from "../consolidate";

const baseParams = {
  shopping_list_id: "list-1",
  user_id: "user-1",
  unit_conversions: [] as UnitConversion[],
  ingredient_synonyms: [],
  ingredient_canonicals: [],
  aisle_mappings: [],
};

describe("buildShoppingListItems", () => {
  it("merges identical items and sums quantities", () => {
    const result = buildShoppingListItems({
      ...baseParams,
      recipes: [
        {
          recipe_id: "r1",
          servings_multiplier: 1,
          ingredients: [
            {
              id: "i1",
              recipe_id: "r1",
              original_text: "2 eggs",
              quantity_value: 2,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "pcs",
              canonical_name: "egg",
              qualifiers_json: {},
            },
          ],
        },
        {
          recipe_id: "r2",
          servings_multiplier: 1,
          ingredients: [
            {
              id: "i2",
              recipe_id: "r2",
              original_text: "2 eggs",
              quantity_value: 2,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "pcs",
              canonical_name: "egg",
              qualifiers_json: {},
            },
          ],
        },
      ],
    });

    expect(result.shopping_items).toHaveLength(1);
    expect(result.shopping_items[0].quantity_total).toBe(4);
  });

  it("remaps synonyms and merges", () => {
    const result = buildShoppingListItems({
      ...baseParams,
      ingredient_synonyms: [
        { synonym_text: "hellmanns mayo", canonical_name: "mayonnaise" },
      ],
      recipes: [
        {
          recipe_id: "r1",
          servings_multiplier: 1,
          ingredients: [
            {
              id: "i1",
              recipe_id: "r1",
              original_text: "Hellmann's mayo 2 tbsp",
              quantity_value: 2,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "tbsp",
              canonical_name: "hellmanns mayo",
              qualifiers_json: {},
            },
            {
              id: "i2",
              recipe_id: "r1",
              original_text: "2 tbsp mayonnaise",
              quantity_value: 2,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "tbsp",
              canonical_name: "mayonnaise",
              qualifiers_json: {},
            },
          ],
        },
      ],
    });

    expect(result.shopping_items).toHaveLength(1);
    expect(result.shopping_items[0].canonical_name).toBe("mayonnaise");
    expect(result.shopping_items[0].quantity_total).toBe(4);
  });

  it("converts units when preferred unit is available", () => {
    const result = buildShoppingListItems({
      ...baseParams,
      unit_conversions: [{ from_unit: "cup", to_unit: "ml", multiplier: 240 }],
      ingredient_canonicals: [
        { canonical_name: "milk", default_unit_norm: "ml" },
      ],
      recipes: [
        {
          recipe_id: "r1",
          servings_multiplier: 1,
          ingredients: [
            {
              id: "i1",
              recipe_id: "r1",
              original_text: "1 cup milk",
              quantity_value: 1,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "cup",
              canonical_name: "milk",
              qualifiers_json: {},
            },
            {
              id: "i2",
              recipe_id: "r1",
              original_text: "240 ml milk",
              quantity_value: 240,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "ml",
              canonical_name: "milk",
              qualifiers_json: {},
            },
          ],
        },
      ],
    });

    expect(result.shopping_items).toHaveLength(1);
    expect(result.shopping_items[0].unit_norm).toBe("ml");
    expect(result.shopping_items[0].quantity_total).toBe(480);
  });

  it("creates review queue for non-convertible units", () => {
    const result = buildShoppingListItems({
      ...baseParams,
      recipes: [
        {
          recipe_id: "r1",
          servings_multiplier: 1,
          ingredients: [
            {
              id: "i1",
              recipe_id: "r1",
              original_text: "2 apples",
              quantity_value: 2,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "pcs",
              canonical_name: "apple",
              qualifiers_json: {},
            },
            {
              id: "i2",
              recipe_id: "r1",
              original_text: "200 g apple",
              quantity_value: 200,
              quantity_min: null,
              quantity_max: null,
              unit_norm: "g",
              canonical_name: "apple",
              qualifiers_json: {},
            },
          ],
        },
      ],
    });

    expect(result.shopping_items).toHaveLength(2);
    expect(result.merge_review_queue.some((entry) => entry.type === "unit")).toBe(
      true
    );
  });
});
