export type ShoppingModeStatus = "needed" | "optional" | "have" | "bought";

export type ShoppingModeItem = {
  id: string;
  canonical_name: string;
  aisle_id: string | null;
  status: ShoppingModeStatus;
};

export type ShoppingModeAisle = {
  id: string;
  sort_order: number | null;
};

export type ShoppingModeFilters = {
  hidePantry: boolean;
  showOptional: boolean;
  shoppingMode: boolean;
};

export type StatusUndoAction = {
  id: string;
  previousStatus: ShoppingModeStatus;
  nextStatus: ShoppingModeStatus;
};

const OTHER_SORT = 9999;

export function filterShoppingItems<T extends ShoppingModeItem>(
  items: T[],
  filters: ShoppingModeFilters
): T[] {
  return items.filter((item) => {
    if (filters.hidePantry && item.status === "have") return false;
    if (!filters.showOptional && item.status === "optional") return false;
    if (filters.shoppingMode && item.status === "bought") return false;
    return true;
  });
}

export function sortShoppingItems<T extends ShoppingModeItem>(
  items: T[],
  aisles: ShoppingModeAisle[]
): T[] {
  const orderMap = new Map<string, number>();
  aisles.forEach((aisle) => {
    orderMap.set(aisle.id, aisle.sort_order ?? OTHER_SORT);
  });
  return [...items].sort((a, b) => {
    const orderA = a.aisle_id ? orderMap.get(a.aisle_id) ?? OTHER_SORT : OTHER_SORT;
    const orderB = b.aisle_id ? orderMap.get(b.aisle_id) ?? OTHER_SORT : OTHER_SORT;
    if (orderA !== orderB) return orderA - orderB;
    const nameCompare = a.canonical_name.localeCompare(b.canonical_name);
    if (nameCompare !== 0) return nameCompare;
    return a.id.localeCompare(b.id);
  });
}

export function recordUndo(
  stack: StatusUndoAction[],
  action: StatusUndoAction
): StatusUndoAction[] {
  return [...stack, action];
}

export function popUndo(stack: StatusUndoAction[]): {
  action: StatusUndoAction | null;
  stack: StatusUndoAction[];
} {
  if (stack.length === 0) {
    return { action: null, stack };
  }
  const nextStack = stack.slice(0, -1);
  return { action: stack[stack.length - 1], stack: nextStack };
}

export function applyStatusChange<T extends ShoppingModeItem>(
  items: T[],
  id: string,
  status: ShoppingModeStatus
): T[] {
  return items.map((item) => (item.id === id ? { ...item, status } : item));
}
