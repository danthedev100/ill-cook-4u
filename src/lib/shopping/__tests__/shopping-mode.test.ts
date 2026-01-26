import { describe, expect, it } from "vitest";

import {
  applyStatusChange,
  filterShoppingItems,
  popUndo,
  recordUndo,
  sortShoppingItems,
} from "../shopping-mode";

describe("shopping mode helpers", () => {
  it("sorts by aisle order then canonical name", () => {
    const items = [
      { id: "2", canonical_name: "apples", aisle_id: "b", status: "needed" as const },
      { id: "1", canonical_name: "bananas", aisle_id: "a", status: "needed" as const },
      { id: "3", canonical_name: "almonds", aisle_id: "a", status: "needed" as const },
    ];
    const aisles = [
      { id: "a", sort_order: 1 },
      { id: "b", sort_order: 2 },
    ];
    const sorted = sortShoppingItems(items, aisles);
    expect(sorted.map((item) => item.id)).toEqual(["3", "1", "2"]);
  });

  it("filters to needed-only in shopping mode and supports undo", () => {
    const items = [
      { id: "1", canonical_name: "milk", aisle_id: null, status: "needed" as const },
      { id: "2", canonical_name: "eggs", aisle_id: null, status: "bought" as const },
      { id: "3", canonical_name: "salt", aisle_id: null, status: "optional" as const },
    ];
    const filtered = filterShoppingItems(items, {
      hidePantry: true,
      showOptional: false,
      shoppingMode: true,
    });
    expect(filtered.map((item) => item.id)).toEqual(["1"]);

    const stack = recordUndo([], {
      id: "1",
      previousStatus: "needed",
      nextStatus: "bought",
    });
    const { action } = popUndo(stack);
    expect(action?.id).toBe("1");
    const reverted = applyStatusChange(items, action!.id, action!.previousStatus);
    expect(reverted.find((item) => item.id === "1")?.status).toBe("needed");
  });
});
