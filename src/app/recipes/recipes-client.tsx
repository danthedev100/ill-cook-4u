"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { RecipeCard } from "@/components/recipe-card";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ShoppingListSelector } from "@/components/shopping/shopping-list-selector";
import { addRecipeIngredientsToShoppingListV2 } from "@/lib/shopping/add-recipe-to-list";

interface RecipeSummary {
  id: string;
  title: string;
  description: string | null;
  servings: number | null;
  image_url?: string | null;
  prep_time_minutes?: number | null;
  cook_time_minutes?: number | null;
  total_time_minutes?: number | null;
  source_url?: string | null;
}

interface RecipesClientProps {
  recipes: RecipeSummary[];
}

export function RecipesClient({ recipes }: RecipesClientProps) {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [showListPicker, setShowListPicker] = useState(false);
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    setIsInitialLoading(false);
  }, []);

  const selectedCount = selectedIds.length;
  const allSelected = useMemo(
    () => recipes.length > 0 && selectedIds.length === recipes.length,
    [recipes.length, selectedIds.length]
  );

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(recipes.map((recipe) => recipe.id));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDelete = async (id: string) => {
    const confirmed = window.confirm("Delete this recipe? This cannot be undone.");
    if (!confirmed) return;
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    await supabase.from("recipes").delete().eq("id", id);
    setSelectedIds((prev) => prev.filter((item) => item !== id));
    setLoading(false);
    router.refresh();
  };

  const handleBulkDelete = async () => {
    const confirmed = window.confirm(
      `Delete ${selectedCount} recipe${selectedCount === 1 ? "" : "s"}? This cannot be undone.`
    );
    if (!confirmed) return;
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    await supabase.from("recipes").delete().in("id", selectedIds);
    setSelectedIds([]);
    setLoading(false);
    router.refresh();
  };

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={view === "grid" ? "default" : "secondary"}
          size="sm"
          onClick={() => setView("grid")}
        >
          Grid
        </Button>
        <Button
          variant={view === "list" ? "default" : "secondary"}
          size="sm"
          onClick={() => setView("list")}
        >
          List
        </Button>
        <Button variant="secondary" size="sm" onClick={toggleSelectAll}>
          {allSelected ? "Clear selection" : "Select all"}
        </Button>
        {selectedCount > 0 && (
          <Button variant="destructive" size="sm" onClick={handleBulkDelete} disabled={loading}>
            Delete selected ({selectedCount})
          </Button>
        )}
      </div>
      {isInitialLoading ? (
        <div className="columns-2 gap-4 sm:columns-2 md:columns-3 lg:columns-4 xl:columns-5 2xl:columns-6">
          {Array.from({ length: 10 }).map((_, index) => (
            <div
              key={`skeleton-${index}`}
              className="mb-4 break-inside-avoid rounded-3xl border border-amber-100 bg-white/70 p-4"
            >
              <div className="h-40 w-full rounded-2xl bg-amber-100/60" />
              <div className="mt-4 h-4 w-3/4 rounded-full bg-amber-100/60" />
              <div className="mt-2 h-3 w-1/2 rounded-full bg-amber-100/60" />
            </div>
          ))}
        </div>
      ) : recipes.length === 0 ? (
        <div className="mt-12 rounded-3xl border border-amber-100 bg-white/70 p-10 text-center shadow-sm">
          <h2 className="font-display text-2xl text-amber-950">No recipes yet</h2>
          <p className="mt-2 text-sm text-amber-700">
            Import your first recipe or create one from scratch.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="secondary" onClick={() => router.push("/recipes/import")}>
              Import recipe
            </Button>
            <Button onClick={() => router.push("/recipes/new")}>Create recipe</Button>
          </div>
        </div>
      ) : (
        <div
          className={
            view === "grid"
              ? "columns-2 gap-4 sm:columns-2 md:columns-3 lg:columns-4 xl:columns-5 2xl:columns-6"
              : "flex flex-col gap-4"
          }
        >
          {recipes.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              {...recipe}
              selected={selectedIds.includes(recipe.id)}
              onToggleSelect={() => toggleSelect(recipe.id)}
              onDelete={() => handleDelete(recipe.id)}
              onAddToList={() => {
                setActiveRecipeId(recipe.id);
                setShowListPicker(true);
              }}
              onOpen={() => router.push(`/recipes/${recipe.id}`)}
              onCook={() => router.push(`/recipes/${recipe.id}/cook`)}
              onEdit={() => router.push(`/recipes/${recipe.id}/edit`)}
            />
          ))}
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-amber-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      <ShoppingListSelector
        open={showListPicker}
        onClose={() => setShowListPicker(false)}
        onSelect={async (list) => {
          if (!activeRecipeId) return;
          if (loading) return;
          try {
            setLoading(true);
            await addRecipeIngredientsToShoppingListV2({
              recipeId: activeRecipeId,
              listId: list.id,
            });
            setToast(`Added recipe to ${list.title}`);
          } catch (error) {
            setToast(
              error instanceof Error ? error.message : "Failed to add to shopping list"
            );
          } finally {
            setLoading(false);
            setShowListPicker(false);
            setTimeout(() => setToast(null), 2400);
          }
        }}
      />
    </div>
  );
}
