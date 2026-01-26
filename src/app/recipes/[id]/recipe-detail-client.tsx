"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  convertImperialToMetric,
  parseNumericValue,
} from "@/lib/units/metric";
import { normalizeUnit as normalizeCanonicalUnit } from "@/lib/ingredients/units";
import { canonicalizeName } from "@/lib/ingredients/canonicalize";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { splitStepContent } from "@/lib/steps";
import { addRecipeIngredientsToShoppingListV2 } from "@/lib/shopping/add-recipe-to-list";
import { ShoppingListSelector } from "@/components/shopping/shopping-list-selector";

interface RecipeDetailClientProps {
  recipe: {
    id: string;
    title: string;
    description: string | null;
    image_url: string | null;
    author: string | null;
    source_url: string | null;
    share_id?: string | null;
    is_shared?: boolean | null;
    servings: number | null;
    prep_time_minutes: number | null;
    cook_time_minutes: number | null;
    total_time_minutes: number | null;
  };
  ingredients: Array<{
    id: string;
    raw_text: string;
    original_text: string | null;
    name: string;
    quantity: number | null;
    unit: string | null;
    quantity_value: number | null;
    quantity_min: number | null;
    quantity_max: number | null;
    unit_norm: string | null;
    canonical_name: string | null;
    qualifiers_json: Record<string, string | boolean> | null;
    brand_candidate: string | null;
    parse_confidence: number | null;
  }>;
  steps: Array<{
    id: string;
    content: string;
  }>;
  unitPreference: "metric" | "imperial";
}

export function RecipeDetailClient({
  recipe,
  ingredients,
  steps,
  unitPreference,
}: RecipeDetailClientProps) {
  const router = useRouter();
  const baseServings = recipe.servings ?? 4;
  const [servings, setServings] = useState(baseServings);
  const [useMetric, setUseMetric] = useState(unitPreference === "metric");
  const [saving, setSaving] = useState(false);
  const [checkedIngredientIds, setCheckedIngredientIds] = useState<string[]>([]);
  const [checkedStepIds, setCheckedStepIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [compactSteps, setCompactSteps] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [showListPicker, setShowListPicker] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [shareId, setShareId] = useState<string | null>(recipe.share_id ?? null);
  const [shareUrl, setShareUrl] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);
  const [editRows, setEditRows] = useState(
    ingredients.map((ingredient) => ({
      id: ingredient.id,
      original_text: ingredient.original_text ?? ingredient.raw_text,
      quantity_value: ingredient.quantity_value ?? ingredient.quantity ?? null,
      quantity_min: ingredient.quantity_min ?? null,
      quantity_max: ingredient.quantity_max ?? null,
      unit_norm: ingredient.unit_norm ?? ingredient.unit ?? null,
      canonical_name: ingredient.canonical_name ?? ingredient.name ?? "",
      qualifiers_json: ingredient.qualifiers_json ?? {},
      qualifiers_text: JSON.stringify(ingredient.qualifiers_json ?? {}, null, 2),
    }))
  );
  const scale = servings / baseServings;
  const ingredientStorageKey = `recipe:${recipe.id}:ingredients`;
  const stepStorageKey = `recipe:${recipe.id}:steps`;
  const notesStorageKey = `recipe:${recipe.id}:notes`;
  const compactStorageKey = `recipe:${recipe.id}:steps-compact`;
  const sourceDomain = useMemo(() => {
    if (!recipe.source_url) return null;
    try {
      return new URL(recipe.source_url).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  }, [recipe.source_url]);

  const scaledIngredients = useMemo(
    () =>
      ingredients.map((ingredient) => {
        const baseQuantity =
          parseNumericValue(ingredient.quantity_value) ??
          parseNumericValue(ingredient.quantity) ??
          (ingredient.quantity_min ?? null);
        const baseUnit = ingredient.unit_norm ?? ingredient.unit ?? null;
        const scaledQuantity =
          baseQuantity !== null ? Number((baseQuantity * scale).toFixed(2)) : null;
        const normalizedUnit = baseUnit ? normalizeCanonicalUnit(baseUnit) : null;

        if (!useMetric || scaledQuantity === null || !normalizedUnit) {
          return {
            ...ingredient,
            displayQuantity: scaledQuantity,
            displayUnit: baseUnit,
            displayName: ingredient.canonical_name || ingredient.name,
          };
        }

        const converted = convertImperialToMetric(scaledQuantity, normalizedUnit);
        const convertedQuantity =
          converted.unit !== normalizedUnit
            ? converted.quantity
            : scaledQuantity;

        return {
          ...ingredient,
          displayQuantity: convertedQuantity,
          displayUnit: converted.unit,
          displayName: ingredient.canonical_name || ingredient.name,
        };
      }),
    [ingredients, scale, useMetric]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const storedIngredients = window.localStorage.getItem(ingredientStorageKey);
    const storedSteps = window.localStorage.getItem(stepStorageKey);
    const storedNotes = window.localStorage.getItem(notesStorageKey);
    const storedCompact = window.localStorage.getItem(compactStorageKey);

    if (storedIngredients) {
      try {
        const parsed = JSON.parse(storedIngredients);
        if (Array.isArray(parsed)) setCheckedIngredientIds(parsed);
      } catch {
        setCheckedIngredientIds([]);
      }
    } else {
      setCheckedIngredientIds([]);
    }

    if (storedSteps) {
      try {
        const parsed = JSON.parse(storedSteps);
        if (Array.isArray(parsed)) setCheckedStepIds(parsed);
      } catch {
        setCheckedStepIds([]);
      }
    } else {
      setCheckedStepIds([]);
    }

    if (storedNotes) {
      setNotes(storedNotes);
    } else {
      setNotes("");
    }

    if (storedCompact) {
      setCompactSteps(storedCompact === "1");
    } else {
      setCompactSteps(false);
    }
  }, [ingredientStorageKey, stepStorageKey, notesStorageKey, compactStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ingredientStorageKey, JSON.stringify(checkedIngredientIds));
  }, [checkedIngredientIds, ingredientStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(stepStorageKey, JSON.stringify(checkedStepIds));
  }, [checkedStepIds, stepStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(notesStorageKey, notes);
  }, [notes, notesStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(compactStorageKey, compactSteps ? "1" : "0");
  }, [compactSteps, compactStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!shareId) return;
    const origin = window.location.origin;
    setShareUrl(`${origin}/r/${shareId}`);
  }, [shareId]);

  const toggleIngredient = (id: string) => {
    setCheckedIngredientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const missingIngredients = ingredients.filter(
    (ingredient) => !checkedIngredientIds.includes(ingredient.id)
  );

  return (
    <div className="mt-6 space-y-8">
      <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="overflow-hidden rounded-[32px] border border-amber-100 bg-white/80 shadow-sm">
          {recipe.image_url ? (
            <div className="relative">
              <img
                src={recipe.image_url}
                alt={recipe.title}
                className="h-72 w-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-amber-950/40 via-transparent to-transparent" />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center bg-amber-100/60 text-amber-600">
              <span className="text-xs font-semibold uppercase tracking-[0.35em]">
                No image
              </span>
            </div>
          )}
          <div className="space-y-4 p-6">
            <div>
              <h1 className="font-display text-4xl text-amber-950">{recipe.title}</h1>
              {recipe.description && (
                <p className="mt-2 text-sm text-amber-700">{recipe.description}</p>
              )}
              <div className="mt-2 text-sm text-amber-700">
                {recipe.author && <span>By {recipe.author}</span>}
                {recipe.source_url && (
                  <span className="ml-2 inline-flex items-center gap-2">
                    •
                    <a
                      href={recipe.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      {(() => {
                        try {
                          return new URL(recipe.source_url).hostname.replace(/^www\./, "");
                        } catch {
                          return "Source";
                        }
                      })()}
                    </a>
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {recipe.total_time_minutes ? (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                  Total {recipe.total_time_minutes} min
                </span>
              ) : null}
              {recipe.prep_time_minutes ? (
                <span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-800">
                  Prep {recipe.prep_time_minutes} min
                </span>
              ) : null}
              {recipe.cook_time_minutes ? (
                <span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-800">
                  Cook {recipe.cook_time_minutes} min
                </span>
              ) : null}
              {recipe.servings ? (
                <span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-800">
                  {recipe.servings} servings
                </span>
              ) : null}
              {sourceDomain ? (
                <span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-xs text-amber-800">
                  {sourceDomain}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => router.push(`/recipes/${recipe.id}/cook`)}>
                Cook mode
              </Button>
              <Button variant="secondary" onClick={() => setShowListPicker(true)}>
                Add ingredients
              </Button>
              <Button variant="secondary" onClick={() => router.push(`/recipes/${recipe.id}/edit`)}>
                Edit
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    const supabase = createSupabaseBrowserClient();
                    const nextShareId = shareId ?? crypto.randomUUID();
                    const { error } = await supabase
                      .from("recipes")
                      .update({ share_id: nextShareId, is_shared: true })
                      .eq("id", recipe.id);
                    if (error) {
                      setToast(error.message);
                      return;
                    }
                    setShareId(nextShareId);
                    setShowShare(true);
                  } catch (err) {
                    setToast(
                      err instanceof Error ? err.message : "Failed to enable sharing."
                    );
                  }
                }}
              >
                Share
              </Button>
            </div>
          </div>
        </div>
        <Card className="space-y-3 border border-amber-100 bg-white/80 p-6">
          <h3 className="font-display text-xl text-amber-950">At a glance</h3>
          <div className="grid gap-3 text-sm text-amber-700">
            <div className="flex items-center justify-between">
              <span>Total time</span>
              <span className="font-semibold text-amber-900">
                {recipe.total_time_minutes ?? "-"} min
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Prep</span>
              <span>{recipe.prep_time_minutes ?? "-"} min</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Cook</span>
              <span>{recipe.cook_time_minutes ?? "-"} min</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Servings</span>
              <span>{recipe.servings ?? "-"}</span>
            </div>
          </div>
        </Card>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-display text-2xl text-amber-950">Ingredients</h2>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditMode((prev) => !prev)}
                >
                  {editMode ? "Close editor" : "Edit ingredients"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCheckedIngredientIds([])}
                >
                  Clear checked
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setUseMetric((prev) => !prev)}
                >
                  {useMetric ? "Show imperial" : "Show metric"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                >
                  -
                </Button>
                <span className="text-sm font-semibold text-amber-900">
                  {servings} servings
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setServings((prev) => prev + 1)}
                >
                  +
                </Button>
              </div>
            </div>
            <ul className="space-y-2">
              {scaledIngredients.map((ingredient) => (
                <li key={ingredient.id} className="flex items-center gap-3 text-sm text-amber-800">
                  <button
                    type="button"
                    aria-label="Mark ingredient as already have"
                    onClick={() => toggleIngredient(ingredient.id)}
                    className={`h-5 w-5 rounded-full border-2 ${
                      checkedIngredientIds.includes(ingredient.id)
                        ? "border-amber-500 bg-amber-500"
                        : "border-amber-300"
                    }`}
                  />
                  <span className="font-semibold text-amber-950">
                    {ingredient.displayQuantity ?? "-"} {ingredient.displayUnit ?? ""}
                  </span>{" "}
                  {ingredient.displayName}
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <Button
                onClick={() => setShowListPicker(true)}
                disabled={saving || missingIngredients.length === 0}
              >
                {saving
                  ? "Adding..."
                  : `Add missing (${missingIngredients.length}) to shopping list`}
              </Button>
            </div>
          </Card>

          {editMode && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-xl text-amber-950">Edit parsed ingredients</h3>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const supabase = createSupabaseBrowserClient();
                    await Promise.all(
                      editRows.map((row) => {
                        const canonicalized = canonicalizeName(
                          row.canonical_name || row.original_text
                        );
                        let qualifiers = row.qualifiers_json;
                        try {
                          qualifiers = JSON.parse(row.qualifiers_text || "{}");
                        } catch {
                          qualifiers = row.qualifiers_json;
                        }

                        return supabase
                          .from("recipe_ingredients")
                          .update({
                            raw_text: row.original_text,
                            original_text: row.original_text,
                            name: canonicalized.canonical_name || row.canonical_name,
                            quantity: row.quantity_value ?? null,
                            unit: row.unit_norm ?? null,
                            quantity_value: row.quantity_value ?? null,
                            quantity_min: row.quantity_min ?? null,
                            quantity_max: row.quantity_max ?? null,
                            unit_norm: row.unit_norm ?? null,
                            canonical_name:
                              canonicalized.canonical_name || row.canonical_name || null,
                            qualifiers_json: qualifiers ?? {},
                            parse_confidence: 1,
                          })
                          .eq("id", row.id);
                      })
                    );
                    router.refresh();
                  }}
                >
                  Save edits
                </Button>
              </div>
              <div className="space-y-4">
                {editRows.map((row, index) => (
                  <div
                    key={row.id}
                    className="rounded-2xl border border-amber-100 bg-white p-4 text-sm text-amber-800"
                  >
                    <p className="text-xs uppercase text-amber-600">
                      Line {index + 1}
                    </p>
                    <p className="mt-1 text-sm text-amber-950">
                      {row.original_text}
                    </p>
                    <div className="mt-3 grid gap-3 md:grid-cols-4">
                      <label className="space-y-1">
                        <span className="text-xs text-amber-700">Qty</span>
                        <input
                          type="number"
                          className="w-full rounded-full border border-amber-200 px-3 py-2 text-sm"
                          value={row.quantity_value ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            setEditRows((prev) =>
                              prev.map((item) =>
                                item.id === row.id
                                  ? {
                                      ...item,
                                      quantity_value: value === "" ? null : Number(value),
                                    }
                                  : item
                              )
                            );
                          }}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-amber-700">Unit</span>
                        <input
                          type="text"
                          className="w-full rounded-full border border-amber-200 px-3 py-2 text-sm"
                          value={row.unit_norm ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            setEditRows((prev) =>
                              prev.map((item) =>
                                item.id === row.id
                                  ? { ...item, unit_norm: value || null }
                                  : item
                              )
                            );
                          }}
                        />
                      </label>
                      <label className="space-y-1 md:col-span-2">
                        <span className="text-xs text-amber-700">Canonical name</span>
                        <input
                          type="text"
                          className="w-full rounded-full border border-amber-200 px-3 py-2 text-sm"
                          value={row.canonical_name ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            setEditRows((prev) =>
                              prev.map((item) =>
                                item.id === row.id
                                  ? { ...item, canonical_name: value }
                                  : item
                              )
                            );
                          }}
                        />
                      </label>
                      <label className="space-y-1 md:col-span-2">
                        <span className="text-xs text-amber-700">Qualifiers (JSON)</span>
                        <textarea
                          className="min-h-[72px] w-full rounded-2xl border border-amber-200 px-3 py-2 text-xs"
                          value={row.qualifiers_text}
                          onChange={(event) => {
                            const value = event.target.value;
                            setEditRows((prev) =>
                              prev.map((item) =>
                                item.id === row.id
                                  ? { ...item, qualifiers_text: value }
                                  : item
                              )
                            );
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl text-amber-950">Steps</h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCompactSteps((prev) => !prev)}
              >
                {compactSteps ? "Comfortable view" : "Compact view"}
              </Button>
            </div>
            <ol className="space-y-3">
              {steps.map((step, index) => (
                <li
                  key={step.id}
                  className={`rounded-2xl bg-white/70 ${
                    compactSteps ? "p-3 text-sm" : "p-5 text-base"
                  } text-amber-800`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      aria-label="Mark step complete"
                      onClick={() =>
                        setCheckedStepIds((prev) =>
                          prev.includes(step.id)
                            ? prev.filter((item) => item !== step.id)
                            : [...prev, step.id]
                        )
                      }
                      className={`mt-1 h-5 w-5 rounded-full border-2 ${
                        checkedStepIds.includes(step.id)
                          ? "border-amber-500 bg-amber-500"
                          : "border-amber-300"
                      }`}
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between text-xs uppercase tracking-wide text-amber-600">
                        <span>Step {index + 1}</span>
                        <span className="rounded-full border border-amber-200 bg-white px-2 py-1">
                          Timer hint
                        </span>
                      </div>
                      <div className="space-y-2">
                        {splitStepContent(step.content).map((part, partIndex) => (
                          <div key={`${step.id}-${partIndex}`} className="flex gap-2">
                            <span className="text-amber-500">•</span>
                            <span>{part}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-display text-2xl text-amber-950">My Notes</h2>
            <textarea
              className="min-h-[140px] w-full rounded-2xl border border-amber-200 bg-white/90 px-4 py-3 text-sm text-amber-900"
              placeholder="Add notes, tips, or substitutions..."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Card>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-amber-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      {showShare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
          <div className="w-full max-w-md rounded-3xl border border-amber-100 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl text-amber-950">Share this recipe</h3>
                <p className="mt-1 text-sm text-amber-700">
                  Anyone with the link can view it.
                </p>
              </div>
              <button
                type="button"
                className="text-sm text-amber-700"
                onClick={() => setShowShare(false)}
              >
                Close
              </button>
            </div>
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {shareUrl || "Generating link..."}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={async () => {
                  if (!shareUrl) return;
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    setToast("Link copied!");
                    setShowShare(false);
                  } catch {
                    setToast("Copy failed. Select and copy manually.");
                  }
                }}
              >
                Copy link
              </Button>
            </div>
          </div>
        </div>
      )}

      <ShoppingListSelector
        open={showListPicker}
        onClose={() => setShowListPicker(false)}
        onSelect={async (list) => {
          if (saving) return;
          try {
            setSaving(true);
            const selected = ingredients.filter(
              (ingredient) => !checkedIngredientIds.includes(ingredient.id)
            );
            if (selected.length === 0) {
              setToast("All ingredients are marked as already have.");
              return;
            }
            const result = await addRecipeIngredientsToShoppingListV2({
              recipeId: recipe.id,
              listId: list.id,
              ingredientIds: selected.map((ingredient) => ingredient.id),
              ingredientsCount: selected.length,
            });
            setToast(`Added ${result.added} items to ${list.title}`);
          } catch (error) {
            setToast(
              error instanceof Error ? error.message : "Failed to add to shopping list"
            );
          } finally {
            setSaving(false);
            setShowListPicker(false);
            setTimeout(() => setToast(null), 2400);
          }
        }}
      />
    </div>
  );
}
