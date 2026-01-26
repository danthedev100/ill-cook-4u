import { notFound } from "next/navigation";

import { RecipeDetailClient } from "@/app/recipes/[id]/recipe-detail-client";
import { requireUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface RecipePageProps {
  params: Promise<{ id: string }>;
}

export default async function RecipePage({ params }: RecipePageProps) {
  const { id } = await params;
  const { supabase } = await requireUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("preferences")
    .single();
  const storedPreference = (
    profile?.preferences as { unit_preference?: unknown } | null
  )?.unit_preference;
  const unitPreference: "metric" | "imperial" =
    storedPreference === "imperial" ? "imperial" : "metric";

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
    notFound();
  }

  const { data: ingredients } = await supabase
    .from("recipe_ingredients")
    .select(
      "id, raw_text, original_text, name, quantity, unit, quantity_value, quantity_min, quantity_max, unit_norm, canonical_name, qualifiers_json, brand_candidate, parse_confidence, order_index"
    )
    .eq("recipe_id", id)
    .order("order_index");

  const { data: steps } = await supabase
    .from("recipe_steps")
    .select("*")
    .eq("recipe_id", id)
    .order("order_index");

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <RecipeDetailClient
        recipe={recipe}
        ingredients={ingredients ?? []}
        steps={steps ?? []}
        unitPreference={unitPreference}
      />
    </main>
  );
}
