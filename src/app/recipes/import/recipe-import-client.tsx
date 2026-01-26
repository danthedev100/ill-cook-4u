"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { RecipeForm } from "@/components/recipe-form";
import type { RecipeFormValues } from "@/lib/recipe-schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { buildIngredientInsertPayload } from "@/lib/ingredients/ingest";

interface ImportDraft {
  title: string;
  description: string | null;
  author: string | null;
  servings: number | null;
  prep_time_minutes: number | null;
  cook_time_minutes: number | null;
  total_time_minutes: number | null;
  source_url: string;
  image_url: string | null;
  ingredients: Array<{
    raw_text: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    section: string | null;
  }>;
  steps: Array<{
    content: string;
    timer_seconds: number | null;
  }>;
}

export function ImportRecipeClient() {
  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<RecipeFormValues | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleImport = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Import failed.");
      }

      const draftData = data.draft as ImportDraft;
      setDraft({
        title: draftData.title ?? "",
        description: draftData.description ?? "",
        author: draftData.author ?? "",
        servings: draftData.servings ?? 4,
        prep_time_minutes: draftData.prep_time_minutes ?? null,
        cook_time_minutes: draftData.cook_time_minutes ?? null,
        total_time_minutes: draftData.total_time_minutes ?? null,
        source_url: draftData.source_url ?? url,
        image_url: draftData.image_url ?? "",
        ingredients: draftData.ingredients.length
          ? draftData.ingredients.map((ingredient) => ({
              raw_text: ingredient.raw_text,
              name: ingredient.name ?? "",
              quantity: ingredient.quantity,
              unit: ingredient.unit ?? "",
              section: ingredient.section ?? "",
            }))
          : [{ raw_text: "", name: "", quantity: null, unit: "", section: "" }],
        steps: draftData.steps.length
          ? draftData.steps.map((step) => ({
              content: step.content,
              timer_seconds: step.timer_seconds,
            }))
          : [{ content: "", timer_seconds: null }],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (values: RecipeFormValues) => {
    const supabase = createSupabaseBrowserClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("You must be signed in.");
    }

    const { data: recipe, error: recipeError } = await supabase
      .from("recipes")
      .insert({
        user_id: user.id,
        title: values.title,
        description: values.description || null,
        author: values.author || null,
        servings: values.servings,
        servings_default: values.servings ?? 2,
        prep_time_minutes: values.prep_time_minutes,
        cook_time_minutes: values.cook_time_minutes,
        total_time_minutes: values.total_time_minutes,
        source_url: values.source_url || null,
        image_url: values.image_url || null,
      })
      .select()
      .single();

    if (recipeError || !recipe) {
      throw new Error(recipeError?.message ?? "Failed to save recipe.");
    }

    const ingredientsPayload = buildIngredientInsertPayload(recipe.id, values.ingredients);

    const stepsPayload = values.steps.map((step, index) => ({
      recipe_id: recipe.id,
      content: step.content,
      timer_seconds: step.timer_seconds,
      order_index: index,
    }));

    await supabase.from("recipe_ingredients").insert(ingredientsPayload);
    await supabase.from("recipe_steps").insert(stepsPayload);

    router.push(`/recipes/${recipe.id}`);
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-3 rounded-3xl border border-amber-100 bg-white/80 p-6 shadow-sm md:grid-cols-[1fr_auto] md:items-end">
        <div className="space-y-2">
          <Label htmlFor="import-url">Recipe URL</Label>
          <Input
            id="import-url"
            placeholder="https://example.com/recipe"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </div>
        <Button onClick={handleImport} disabled={loading || !url}>
          {loading ? "Importing..." : "Import"}
        </Button>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {draft && (
        <div className="space-y-4">
          <h2 className="font-display text-3xl text-amber-950">Review &amp; Save</h2>
          <RecipeForm initialValues={draft} submitLabel="Save recipe" onSubmit={handleSave} />
        </div>
      )}
    </div>
  );
}
