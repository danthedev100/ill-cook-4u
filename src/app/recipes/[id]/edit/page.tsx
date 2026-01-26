import { notFound } from "next/navigation";

import { requireUser } from "@/lib/supabase/server";
import { EditRecipeClient } from "@/app/recipes/[id]/edit/recipe-edit-client";

interface RecipeEditPageProps {
  params: Promise<{ id: string }>;
}

export default async function RecipeEditPage({ params }: RecipeEditPageProps) {
  const { id } = await params;
  const { supabase } = await requireUser();

  const { data: recipe, error } = await supabase
    .from("recipes")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-display text-3xl text-amber-950">Recipe lookup failed</h1>
        <p className="mt-3 text-sm text-amber-700">
          Supabase error: {error.code ?? "unknown"} — {error.message}
        </p>
        <p className="mt-2 text-xs text-amber-600">Recipe id: {id}</p>
      </main>
    );
  }

  if (!recipe) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-display text-3xl text-amber-950">Recipe not found</h1>
        <p className="mt-3 text-sm text-amber-700">
          No recipe matched this id in the current session.
        </p>
        <p className="mt-2 text-xs text-amber-600">Recipe id: {id}</p>
      </main>
    );
  }

  const { data: ingredients } = await supabase
    .from("recipe_ingredients")
    .select("*")
    .eq("recipe_id", id)
    .order("order_index");

  const { data: steps } = await supabase
    .from("recipe_steps")
    .select("*")
    .eq("recipe_id", id)
    .order("order_index");

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="font-display text-4xl text-amber-950">Edit recipe</h1>
      <p className="text-sm text-amber-700">Update anything, then save.</p>
      <div className="mt-8">
        <EditRecipeClient
          recipe={recipe}
          ingredients={ingredients ?? []}
          steps={steps ?? []}
        />
      </div>
    </main>
  );
}
