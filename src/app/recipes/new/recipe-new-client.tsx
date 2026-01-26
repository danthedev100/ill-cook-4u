"use client";

import { useRouter } from "next/navigation";

import { RecipeForm } from "@/components/recipe-form";
import type { RecipeFormValues } from "@/lib/recipe-schema";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { buildIngredientInsertPayload } from "@/lib/ingredients/ingest";

export function NewRecipeClient() {
  const router = useRouter();

  const handleCreate = async (values: RecipeFormValues) => {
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
      throw new Error(recipeError?.message ?? "Failed to create recipe.");
    }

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

  return <RecipeForm submitLabel="Save recipe" onSubmit={handleCreate} />;
}
