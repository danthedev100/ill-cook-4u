"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  applyStatusChange,
  filterShoppingItems,
  popUndo,
  recordUndo,
  sortShoppingItems,
  type StatusUndoAction,
} from "@/lib/shopping/shopping-mode";

const STATUSES = ["needed", "optional", "have", "bought"] as const;

type ShoppingStatus = (typeof STATUSES)[number];

type ShoppingItem = {
  id: string;
  canonical_name: string;
  qualifiers_hash: string;
  qualifiers_json: Record<string, string | boolean>;
  unit_norm: string | null;
  quantity_total: number | null;
  quantity_display: string | null;
  status: ShoppingStatus;
  aisle_id: string | null;
  updated_at: string;
};

type ShoppingList = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

type ShoppingListRecipe = {
  recipe_id: string;
  servings_multiplier: number | null;
  recipes?: { title?: string | null } | null;
};

type SourceRow = {
  shopping_item_id: string;
  recipe_id: string;
  original_text: string | null;
  recipes?: { title?: string | null } | null;
};

type Aisle = {
  id: string;
  name: string;
  sort_order: number | null;
};

type ReviewQueueItem = {
  id: string;
  type: string;
  payload_json: Record<string, unknown>;
  status: string;
};

export function ShoppingListDetailClient({ listId }: { listId: string }) {
  const router = useRouter();
  const [shoppingList, setShoppingList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [listRecipes, setListRecipes] = useState<ShoppingListRecipe[]>([]);
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [aisles, setAisles] = useState<Aisle[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ReviewQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOptional, setShowOptional] = useState(true);
  const [hidePantry, setHidePantry] = useState(false);
  const [shoppingMode, setShoppingMode] = useState(false);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [undoStack, setUndoStack] = useState<StatusUndoAction[]>([]);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [lastFocusedId, setLastFocusedId] = useState<string | null>(null);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/shopping-lists/${listId}`);
      const payload = await response.json();
      setShoppingList(payload.shopping_list ?? null);
      setItems(payload.items ?? []);
      setListRecipes(payload.list_recipes ?? []);
      setSources(payload.sources ?? []);
      setAisles(payload.aisles ?? []);

      const reviewResponse = await fetch(`/api/review-queue?shopping_list_id=${listId}`);
      const reviewPayload = await reviewResponse.json();
      setReviewQueue(reviewPayload.review_queue ?? []);
    } finally {
      setLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (shoppingMode) {
      setHidePantry(true);
      setShowOptional(false);
    }
  }, [shoppingMode]);

  const aisleMap = useMemo(() => {
    const map = new Map<string, string>();
    aisles.forEach((aisle) => map.set(aisle.id, aisle.name));
    return map;
  }, [aisles]);

  const sourcesByItem = useMemo(() => {
    const map = new Map<string, SourceRow[]>();
    sources.forEach((source) => {
      const existing = map.get(source.shopping_item_id) ?? [];
      existing.push(source);
      map.set(source.shopping_item_id, existing);
    });
    return map;
  }, [sources]);

  const filteredItems = useMemo(
    () =>
      filterShoppingItems(items, {
        hidePantry,
        showOptional,
        shoppingMode,
      }),
    [items, hidePantry, showOptional, shoppingMode]
  );

  const sortedItems = useMemo(
    () => sortShoppingItems(filteredItems, aisles),
    [filteredItems, aisles]
  );

  const grouped = useMemo(() => {
    const result = new Map<string, Record<ShoppingStatus, ShoppingItem[]>>();
    sortedItems.forEach((item) => {
      const aisleName = item.aisle_id ? aisleMap.get(item.aisle_id) ?? "Other" : "Other";
      if (!result.has(aisleName)) {
        result.set(aisleName, {
          needed: [],
          optional: [],
          have: [],
          bought: [],
        });
      }
      result.get(aisleName)![item.status].push(item);
    });
    return result;
  }, [sortedItems, aisleMap]);

  const orderedAisles = useMemo(() => {
    const sortedAisles = [...aisles].sort((a, b) => {
      const orderA = a.sort_order ?? 9999;
      const orderB = b.sort_order ?? 9999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
    const names = sortedAisles.map((aisle) => aisle.name);
    if (grouped.has("Other") && !names.includes("Other")) {
      names.push("Other");
    }
    grouped.forEach((_value, key) => {
      if (!names.includes(key)) names.push(key);
    });
    return names;
  }, [aisles, grouped]);

  const lastRebuilt = useMemo(() => {
    if (items.length === 0) return null;
    const timestamps = items.map((item) => new Date(item.updated_at).getTime());
    return new Date(Math.max(...timestamps)).toLocaleString();
  }, [items]);

  const neededIds = useMemo(
    () => sortedItems.filter((item) => item.status === "needed").map((item) => item.id),
    [sortedItems]
  );
  const neededCount = neededIds.length;

  const handleRebuild = async () => {
    setIsRebuilding(true);
    try {
      await fetch(`/api/shopping-lists/${listId}/rebuild`, { method: "POST" });
      await fetchData();
    } finally {
      setIsRebuilding(false);
    }
  };

  const handleStatusToggle = async (
    item: ShoppingItem,
    nextStatus: ShoppingStatus,
    options: { recordUndo?: boolean; focusNext?: boolean } = {}
  ) => {
    const { recordUndo: shouldRecordUndo = true, focusNext = false } = options;
    setItems((prev) => applyStatusChange(prev, item.id, nextStatus));
    if (shouldRecordUndo) {
      setUndoStack((prev) =>
        recordUndo(prev, {
          id: item.id,
          previousStatus: item.status,
          nextStatus,
        })
      );
    }
    const response = await fetch(`/api/shopping-lists/${listId}/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!response.ok) {
      setItems((prev) => applyStatusChange(prev, item.id, item.status));
      if (shouldRecordUndo) {
        setUndoStack((prev) => prev.slice(0, -1));
      }
      return;
    }
    setLastFocusedId(item.id);
    if (shoppingMode && autoAdvance && nextStatus === "bought") {
      requestAnimationFrame(() => {
        if (focusNext) {
          handleNextNeeded(item.id);
        }
      });
    }
  };

  const handleAisleChange = async (item: ShoppingItem, aisleId: string | null) => {
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, aisle_id: aisleId } : row))
    );
    await fetch(`/api/shopping-lists/${listId}/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aisle_id: aisleId }),
    });
  };

  const handleSplit = async (item: ShoppingItem) => {
    const value = window.prompt("Split quantity:", "1");
    if (!value) return;
    const quantity = Number(value);
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    await fetch(`/api/shopping-lists/${listId}/items/${item.id}/split`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
    await fetchData();
  };

  const handleMerge = async (item: ShoppingItem) => {
    const targetId = window.prompt("Enter target item id to merge into:");
    if (!targetId) return;
    await fetch(`/api/shopping-lists/${listId}/items/${item.id}/merge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_item_id: targetId }),
    });
    await fetchData();
  };

  const handleMoveToPantry = async (item: ShoppingItem) => {
    await fetch(`/api/shopping-lists/${listId}/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "have", sync_to_pantry: true }),
    });
    await fetchData();
  };

  const handleReviewAction = async (id: string, action: "approve" | "reject") => {
    await fetch(`/api/review-queue/${id}/${action}`, { method: "POST" });
    await fetchData();
  };

  const handleNextNeeded = useCallback(
    (fromId?: string) => {
      if (neededIds.length === 0) return;
      const baseId = fromId ?? lastFocusedId ?? null;
      const baseIndex = baseId ? neededIds.indexOf(baseId) : -1;
      const nextIndex = baseIndex >= 0 ? (baseIndex + 1) % neededIds.length : 0;
      const nextId = neededIds[nextIndex];
      setLastFocusedId(nextId);
      const el = itemRefs.current.get(nextId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    },
    [neededIds, lastFocusedId]
  );

  const handleUndo = useCallback(async () => {
    const { action, stack } = popUndo(undoStack);
    if (!action) return;
    setUndoStack(stack);
    setItems((prev) => applyStatusChange(prev, action.id, action.previousStatus));
    const response = await fetch(`/api/shopping-lists/${listId}/items/${action.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: action.previousStatus }),
    });
    if (!response.ok) {
      setItems((prev) => applyStatusChange(prev, action.id, action.nextStatus));
      setUndoStack((prev) => recordUndo(prev, action));
    }
  }, [undoStack, listId]);

  const handleMultiplierChange = async (
    recipeId: string,
    nextMultiplier: number
  ) => {
    await fetch(`/api/shopping-lists/${listId}/add-recipes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipes: [{ recipe_id: recipeId, servings_multiplier: nextMultiplier }],
      }),
    });
    await handleRebuild();
  };

  if (loading) {
    return (
      <div className="rounded-3xl border border-amber-100 bg-white/70 p-8 text-sm text-amber-700">
        Loading shopping list...
      </div>
    );
  }

  if (!shoppingList) {
    return (
      <div className="rounded-3xl border border-amber-100 bg-white/70 p-8 text-sm text-amber-700">
        Shopping list not found.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-amber-100 bg-white/70 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl text-amber-950">{shoppingList.title}</h1>
            <p className="mt-2 text-xs text-amber-700">
              {lastRebuilt ? `Last rebuilt ${lastRebuilt}` : "Not rebuilt yet"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleRebuild} disabled={isRebuilding}>
              {isRebuilding ? "Rebuilding..." : "Rebuild"}
            </Button>
            <Button
              variant="secondary"
              disabled={shoppingMode}
              onClick={async () => {
                await fetch(`/api/shopping-lists/${listId}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    archived_at: shoppingList.archived_at ? null : new Date().toISOString(),
                  }),
                });
                router.push("/shopping-lists");
              }}
            >
              {shoppingList.archived_at ? "Unarchive" : "Archive"}
            </Button>
            <Button
              variant="destructive"
              disabled={shoppingMode}
              onClick={async () => {
                const confirmed = window.confirm(
                  "Delete this shopping list? This cannot be undone."
                );
                if (!confirmed) return;
                await fetch(`/api/shopping-lists/${listId}`, { method: "DELETE" });
                router.push("/shopping-lists");
              }}
            >
              Delete
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div
            ref={filterRef}
            className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4"
          >
            <p className="text-xs uppercase tracking-wide text-amber-700">Filters</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setHidePantry((prev) => !prev)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  hidePantry
                    ? "border-amber-400 bg-amber-100 text-amber-900"
                    : "border-amber-200 bg-white text-amber-700"
                }`}
              >
                {hidePantry ? "Show pantry" : "Hide pantry"}
              </button>
              <button
                type="button"
                onClick={() => setShowOptional((prev) => !prev)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  showOptional
                    ? "border-amber-400 bg-amber-100 text-amber-900"
                    : "border-amber-200 bg-white text-amber-700"
                }`}
              >
                {showOptional ? "Hide optional" : "Show optional"}
              </button>
              <button
                type="button"
                onClick={() => setShoppingMode((prev) => !prev)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  shoppingMode
                    ? "border-amber-400 bg-amber-100 text-amber-900"
                    : "border-amber-200 bg-white text-amber-700"
                }`}
              >
                {shoppingMode ? "Exit shopping mode" : "Shopping mode"}
              </button>
            </div>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
            <p className="text-xs uppercase tracking-wide text-amber-700">Recipe scaling</p>
            <div className="mt-3 space-y-3">
              {listRecipes.length === 0 ? (
                <p className="text-xs text-amber-700">No recipes attached yet.</p>
              ) : (
                listRecipes.map((recipe, index) => {
                  const multiplier = recipe.servings_multiplier ?? 1;
                  return (
                    <div
                      key={`${recipe.recipe_id}-${index}`}
                      className="flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm text-amber-900">
                          {recipe.recipes?.title ?? "Untitled recipe"}
                        </p>
                        <p className="text-xs text-amber-600">Multiplier: {multiplier}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleMultiplierChange(recipe.recipe_id, Math.max(0.25, multiplier - 0.25))
                          }
                          className="h-9 w-9 rounded-full border border-amber-200 bg-white text-amber-900"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMultiplierChange(recipe.recipe_id, multiplier + 0.25)}
                          className="h-9 w-9 rounded-full border border-amber-200 bg-white text-amber-900"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        {grouped.size === 0 ? (
          <div className="rounded-3xl border border-amber-100 bg-white/70 p-8 text-center text-sm text-amber-700">
            No items yet. Add recipes and rebuild to see items.
          </div>
        ) : (
          orderedAisles.map((aisleName) => {
            const statusGroups = grouped.get(aisleName);
            if (!statusGroups) return null;
            return (
            <details
              key={aisleName}
              className="rounded-3xl border border-amber-100 bg-white/70 p-4 shadow-sm"
              open
            >
              <summary className="cursor-pointer list-none font-display text-xl text-amber-950">
                {aisleName}
              </summary>
              <div className="mt-4 space-y-4">
                {STATUSES.map((status) => {
                  const groupItems = statusGroups[status];
                  if (!groupItems || groupItems.length === 0) return null;
                  return (
                    <div key={status} className="space-y-2">
                      <h4 className="text-xs uppercase tracking-wide text-amber-700">{status}</h4>
                      <div className="space-y-2">
                        {groupItems.map((item) => (
                          <div
                            key={item.id}
                            ref={(el) => {
                              if (el) {
                                itemRefs.current.set(item.id, el);
                              } else {
                                itemRefs.current.delete(item.id);
                              }
                            }}
                            className={`rounded-2xl border border-amber-100 bg-white p-4 shadow-sm ${
                              shoppingMode ? "text-lg" : "text-sm"
                            }`}
                            role={shoppingMode ? "button" : undefined}
                            tabIndex={shoppingMode ? 0 : undefined}
                            onClick={(event) => {
                              if (!shoppingMode) return;
                              const target = event.target as HTMLElement;
                              if (target.closest("button, a, input, select, summary, details")) {
                                return;
                              }
                              const nextStatus =
                                item.status === "bought" ? "needed" : "bought";
                              handleStatusToggle(item, nextStatus, { focusNext: true });
                            }}
                            onKeyDown={(event) => {
                              if (!shoppingMode) return;
                              if (event.key !== "Enter" && event.key !== " ") return;
                              event.preventDefault();
                              const nextStatus =
                                item.status === "bought" ? "needed" : "bought";
                              handleStatusToggle(item, nextStatus, { focusNext: true });
                            }}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-4">
                              <label className="flex items-start gap-3">
                                <input
                                  type="checkbox"
                                  className="mt-1 h-5 w-5"
                                  checked={item.status === "bought"}
                                  onChange={(event) =>
                                    handleStatusToggle(
                                      item,
                                      event.target.checked ? "bought" : "needed",
                                      { focusNext: true }
                                    )
                                  }
                                />
                                <div>
                                  <p className="font-medium text-amber-950">
                                    {item.quantity_total ?? ""} {item.unit_norm ?? ""} {item.canonical_name}
                                  </p>
                                  <div className="mt-1 flex flex-wrap gap-2">
                                    {Object.entries(item.qualifiers_json ?? {}).map(([key, value]) => (
                                      <span
                                        key={key}
                                        className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800"
                                      >
                                        {key}{typeof value === "string" ? `: ${value}` : ""}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </label>
                              <div className="flex flex-wrap items-center gap-3">
                                {shoppingMode ? (
                                  <button
                                    type="button"
                                    className="rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-700"
                                    onClick={() => {
                                      setExpandedItems((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(item.id)) {
                                          next.delete(item.id);
                                        } else {
                                          next.add(item.id);
                                        }
                                        return next;
                                      });
                                    }}
                                  >
                                    {expandedItems.has(item.id) ? "Hide" : "More"}
                                  </button>
                                ) : null}
                                {!shoppingMode || expandedItems.has(item.id) ? (
                                  <>
                                    <button
                                      type="button"
                                      className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs text-amber-700"
                                      onClick={() => {
                                        const count = sourcesByItem.get(item.id)?.length ?? 0;
                                        if (count === 0) return;
                                        const detail = sourcesByItem
                                          .get(item.id)
                                          ?.map((source) =>
                                            `${source.recipes?.title ?? "Recipe"}: ${
                                              source.original_text ?? ""
                                            }`
                                          )
                                          .join("\n");
                                        window.alert(detail ?? "No sources");
                                      }}
                                    >
                                      Sources {sourcesByItem.get(item.id)?.length ?? 0}
                                    </button>
                                    <select
                                      className="rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-700"
                                      value={item.aisle_id ?? ""}
                                      onChange={(event) =>
                                        handleAisleChange(item, event.target.value || null)
                                      }
                                    >
                                      <option value="">Other</option>
                                      {aisles.map((aisle) => (
                                        <option key={aisle.id} value={aisle.id}>
                                          {aisle.name}
                                        </option>
                                      ))}
                                    </select>
                                    <details className="relative">
                                      <summary className="cursor-pointer rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-700">
                                        ⋯
                                      </summary>
                                      <div className="absolute right-0 z-10 mt-2 w-40 rounded-2xl border border-amber-100 bg-white p-2 text-xs shadow-lg">
                                        <button
                                          type="button"
                                          className="block w-full rounded px-2 py-1 text-left hover:bg-amber-50"
                                          onClick={() => handleSplit(item)}
                                        >
                                          Split
                                        </button>
                                        <button
                                          type="button"
                                          className="block w-full rounded px-2 py-1 text-left hover:bg-amber-50"
                                          onClick={() => handleMerge(item)}
                                        >
                                          Merge
                                        </button>
                                        <button
                                          type="button"
                                          className="block w-full rounded px-2 py-1 text-left hover:bg-amber-50"
                                          onClick={() => handleMoveToPantry(item)}
                                        >
                                          Move to pantry
                                        </button>
                                      </div>
                                    </details>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          );
          })
        )}
      </section>

      <section className="rounded-3xl border border-amber-100 bg-white/70 p-6 shadow-sm">
        <h2 className="font-display text-2xl text-amber-950">Needs review</h2>
        <div className="mt-4 space-y-3">
          {reviewQueue.length === 0 ? (
            <p className="text-sm text-amber-700">All clear for now.</p>
          ) : (
            reviewQueue.map((item) => (
              <div key={item.id} className="rounded-2xl border border-amber-100 bg-white p-4">
                <p className="text-sm text-amber-900">
                  {item.type} review
                </p>
                <pre className="mt-2 whitespace-pre-wrap text-xs text-amber-700">
                  {JSON.stringify(item.payload_json, null, 2)}
                </pre>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => handleReviewAction(item.id, "approve")}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleReviewAction(item.id, "reject")}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {shoppingMode ? (
        <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-200 bg-white/90 px-4 py-3 shadow-lg">
          <p className="text-sm text-amber-900">Needed remaining: {neededCount}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => handleNextNeeded()}>
              Next needed
            </Button>
            <Button size="sm" variant="secondary" disabled={undoStack.length === 0} onClick={handleUndo}>
              Undo
            </Button>
            <Button
              size="sm"
              variant={autoAdvance ? "default" : "secondary"}
              onClick={() => setAutoAdvance((prev) => !prev)}
            >
              {autoAdvance ? "Auto-advance on" : "Auto-advance off"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                filterRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            >
              Filters
            </Button>
            <Button size="sm" onClick={() => setShoppingMode(false)}>
              Exit
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
