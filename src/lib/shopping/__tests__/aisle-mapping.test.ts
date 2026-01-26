import { describe, expect, it } from "vitest";

import { applyAisleMapping } from "../aisle-mapping";

describe("applyAisleMapping", () => {
  it("does not overwrite explicit aisle_id", () => {
    const items = [
      { canonical_name: "flour", aisle_id: "aisle-1" },
      { canonical_name: "sugar", aisle_id: null },
    ];
    const mappings = [{ canonical_name: "flour", aisle_id: "aisle-2" }];
    const result = applyAisleMapping(items, mappings);
    expect(result[0].aisle_id).toBe("aisle-1");
  });

  it("applies mapping when aisle_id missing", () => {
    const items = [{ canonical_name: "flour", aisle_id: null }];
    const mappings = [{ canonical_name: "flour", aisle_id: "aisle-3" }];
    const result = applyAisleMapping(items, mappings);
    expect(result[0].aisle_id).toBe("aisle-3");
  });
});
