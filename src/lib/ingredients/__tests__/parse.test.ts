import { describe, expect, it } from "vitest";

import {
  parseIngredientLine,
  normalizeUnit,
  qualifiersHash,
  mergeKey,
  convertQuantity,
} from "../index";

describe("parseIngredientLine", () => {
  it("parses simple quantity + name", () => {
    const result = parseIngredientLine("2 eggs");
    expect(result.quantity_value).toBe(2);
    expect(result.unit_norm).toBe(null);
    expect(result.name_segment).toContain("eggs");
  });

  it("parses mixed number", () => {
    const result = parseIngredientLine("1 1/2 cups flour");
    expect(result.quantity_value).toBeCloseTo(1.5);
    expect(result.unit_norm).toBe("cup");
  });

  it("parses range", () => {
    const result = parseIngredientLine("1-2 tbsp olive oil");
    expect(result.quantity_min).toBe(1);
    expect(result.quantity_max).toBe(2);
    expect(result.unit_norm).toBe("tbsp");
  });

  it("parses trailing quantity", () => {
    const result = parseIngredientLine("Hellmann’s mayonnaise 2 tbsp");
    expect(result.quantity_value).toBe(2);
    expect(result.unit_norm).toBe("tbsp");
  });

  it("parses range with 'to'", () => {
    const result = parseIngredientLine("1 to 2 cups milk");
    expect(result.quantity_min).toBe(1);
    expect(result.quantity_max).toBe(2);
    expect(result.unit_norm).toBe("cup");
  });

  it("parses fractional teaspoon", () => {
    const result = parseIngredientLine("1/4 tsp salt");
    expect(result.quantity_value).toBeCloseTo(0.25);
    expect(result.unit_norm).toBe("tsp");
  });

  it("parses weight units", () => {
    const result = parseIngredientLine("2-3 lb chicken thighs");
    expect(result.quantity_min).toBe(2);
    expect(result.quantity_max).toBe(3);
    expect(result.unit_norm).toBe("lb");
  });

  it("detects brand at start with punctuation", () => {
    const result = parseIngredientLine("Heinz® ketchup 1 tbsp");
    expect(result.brand_candidate).toBe("heinz");
    expect(result.unit_norm).toBe("tbsp");
  });

  it("detects qualifiers", () => {
    const result = parseIngredientLine("low-fat mayo 200 g");
    expect(result.qualifiers_json["low-fat"]).toBe(true);
    expect(result.unit_norm).toBe("g");
  });

  it("detects optional marker", () => {
    const result = parseIngredientLine("salt to taste");
    expect(result.qualifiers_json["to_taste"]).toBe(true);
  });

  it("handles unicode fraction", () => {
    const result = parseIngredientLine("½ cup sugar");
    expect(result.quantity_value).toBeCloseTo(0.5);
    expect(result.unit_norm).toBe("cup");
  });
});

describe("normalizeUnit", () => {
  it("normalizes tbsp variants", () => {
    expect(normalizeUnit("Tablespoons")).toBe("tbsp");
  });
});

describe("hash + mergeKey", () => {
  it("builds stable hash and merge key", () => {
    const hash = qualifiersHash({ fresh: true, chopped: true });
    const key = mergeKey("onion", hash, "g");
    expect(key).toContain("onion");
  });
});

describe("convertQuantity", () => {
  it("converts known units", () => {
    const value = convertQuantity(1, "tbsp", "tsp", [
      { from_unit: "tbsp", to_unit: "tsp", multiplier: 3 },
    ]);
    expect(value).toBe(3);
  });

  it("returns null when conversion missing", () => {
    const value = convertQuantity(1, "cup", "g", []);
    expect(value).toBe(null);
  });
});
