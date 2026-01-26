"use client";

import { useRouter } from "next/navigation";

import { RecipeForm } from "@/components/recipe-form";
import type { RecipeFormValues } from "@/lib/recipe-schema";
import { parseNumericValue } from "@/lib/units/metric";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { buildIngredientInsertPayload } from "@/lib/ingredients/ingest";

interface EditRecipeClientProps {
  recipe: {
    id: string;
    title: string;
    description: string | null;
    author: string | null;
    servings: number | null;
    prep_time_minutes: number | null;
    cook_time_minutes: number | null;
    total_time_minutes: number | null;
    source_url: string | null;
    image_url: string | null;
  };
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

export function EditRecipeClient({ recipe, ingredients, steps }: EditRecipeClientProps) {
  const router = useRouter();

  const handleUpdate = async (values: RecipeFormValues) => {
    const supabase = createSupabaseBrowserClient();

    const { error: recipeError } = await supabase
      .from("recipes")
    .update({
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
      .eq("id", recipe.id);

    if (recipeError) {
      throw new Error(recipeError.message);
    }

    await supabase.from("recipe_ingredients").delete().eq("recipe_id", recipe.id);
    await supabase.from("recipe_steps").delete().eq("recipe_id", recipe.id);

    const ingredientsPayload = buildIngredientInsertPayload(recipe.id, values.ingredients);

    const stepsPayload = values.steps.map((step, index) => ({
      recipe_id: recipe.id,
      content: step.content,
      timer_seconds: step.timer_seconds,
      order_index: index,
    }));

    const { error: ingredientError } = await supabase
      .from("recipe_ingredients")
      .insert(ingredientsPayload);

    if (ingredientError) {
      throw new Error(ingredientError.message);
    }

    const { error: stepError } = await supabase.from("recipe_steps").insert(stepsPayload);

    if (stepError) {
      throw new Error(stepError.message);
    }

    router.push(`/recipes/${recipe.id}`);
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      "Delete this recipe? This cannot be undone."
    );
    if (!confirmed) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.from("recipes").delete().eq("id", recipe.id);
    router.push("/recipes");
  };

  return (
    <div className="space-y-6">
      <RecipeForm
        submitLabel="Save changes"
        onSubmit={handleUpdate}
        initialValues={{
          title: recipe.title,
          description: recipe.description ?? "",
          author: recipe.author ?? "",
          servings: recipe.servings ?? 4,
          prep_time_minutes: recipe.prep_time_minutes,
          cook_time_minutes: recipe.cook_time_minutes,
          total_time_minutes: recipe.total_time_minutes,
          source_url: recipe.source_url ?? "",
          image_url: recipe.image_url ?? "",
          ingredients: ingredients.map((ingredient) => ({
            raw_text: ingredient.raw_text,
            name: ingredient.name,
            quantity: parseNumericValue(ingredient.quantity),
            unit: ingredient.unit ?? "",
            section: ingredient.section ?? "",
          })),
          steps: steps.map((step) => ({
            content: step.content,
            timer_seconds: step.timer_seconds,
          })),
        }}
      />
      <Button variant="destructive" onClick={handleDelete}>
        Delete recipe
      </Button>
    </div>
  );
}
