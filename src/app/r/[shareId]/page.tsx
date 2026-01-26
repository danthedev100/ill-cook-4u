import Link from "next/link";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";

interface SharePageProps {
  params: Promise<{ shareId: string }>;
}

export default async function SharedRecipePage({ params }: SharePageProps) {
  const { shareId } = await params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: recipe } = await supabase
    .from("recipes")
    .select(
      "id, title, description, author, servings, prep_time_minutes, cook_time_minutes, total_time_minutes, source_url, image_url, share_id, is_shared"
    )
    .eq("share_id", shareId)
    .eq("is_shared", true)
    .single();

  if (!recipe) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-display text-3xl text-amber-950">Share link not found</h1>
        <p className="mt-3 text-sm text-amber-700">
          This recipe is either private or the link is invalid.
        </p>
      </main>
    );
  }

  const recipeId = recipe.id;
  const { data: ingredients } = await supabase
    .from("recipe_ingredients")
    .select("id, raw_text, original_text, name, quantity, unit, order_index")
    .eq("recipe_id", recipeId)
    .order("order_index");

  const { data: steps } = await supabase
    .from("recipe_steps")
    .select("id, content, order_index")
    .eq("recipe_id", recipe.id)
    .order("order_index");

  async function saveToMyRecipes() {
    "use server";
    const client = await createSupabaseServerClient();
    const {
      data: { user: currentUser },
    } = await client.auth.getUser();
    if (!currentUser) return;

    const { data: sourceRecipe } = await client
      .from("recipes")
      .select(
        "title, description, author, servings, prep_time_minutes, cook_time_minutes, total_time_minutes, source_url, image_url"
      )
      .eq("share_id", shareId)
      .eq("is_shared", true)
      .single();

    if (!sourceRecipe) return;

    const { data: newRecipe, error } = await client
      .from("recipes")
      .insert({
        user_id: currentUser.id,
        title: sourceRecipe.title,
        description: sourceRecipe.description,
        author: sourceRecipe.author,
        servings: sourceRecipe.servings,
        prep_time_minutes: sourceRecipe.prep_time_minutes,
        cook_time_minutes: sourceRecipe.cook_time_minutes,
        total_time_minutes: sourceRecipe.total_time_minutes,
        source_url: sourceRecipe.source_url,
        image_url: sourceRecipe.image_url,
        is_shared: false,
        share_id: null,
      })
      .select("id")
      .single();

    if (error || !newRecipe) return;

    const { data: sourceIngredients } = await client
      .from("recipe_ingredients")
      .select(
        "raw_text, original_text, name, quantity, unit, section, order_index, quantity_value, quantity_min, quantity_max, unit_norm, canonical_name, qualifiers_json, brand_candidate, parse_confidence"
      )
      .eq("recipe_id", recipeId);

    if (sourceIngredients && sourceIngredients.length > 0) {
      await client.from("recipe_ingredients").insert(
        sourceIngredients.map((row) => ({
          ...row,
          recipe_id: newRecipe.id,
        }))
      );
    }

    const { data: sourceSteps } = await client
      .from("recipe_steps")
      .select("content, timer_seconds, order_index")
      .eq("recipe_id", recipeId);

    if (sourceSteps && sourceSteps.length > 0) {
      await client.from("recipe_steps").insert(
        sourceSteps.map((row) => ({
          ...row,
          recipe_id: newRecipe.id,
        }))
      );
    }

    redirect(`/recipes/${newRecipe.id}`);
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="overflow-hidden rounded-[32px] border border-amber-100 bg-white/80 shadow-sm">
          {recipe.image_url ? (
            <img
              src={recipe.image_url}
              alt={recipe.title}
              className="h-72 w-full object-cover"
              loading="lazy"
            />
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
            </div>
            {user ? (
              <form action={saveToMyRecipes}>
                <button
                  type="submit"
                  className="rounded-full bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow"
                >
                  Save to my recipes
                </button>
              </form>
            ) : (
              <Link className="text-sm text-amber-700 underline" href="/login">
                Sign in to save
              </Link>
            )}
          </div>
        </div>
        <div className="rounded-3xl border border-amber-100 bg-white/80 p-6 shadow-sm">
          <h2 className="font-display text-2xl text-amber-950">Ingredients</h2>
          <ul className="mt-4 space-y-2 text-sm text-amber-800">
            {(ingredients ?? []).map((ingredient) => (
              <li key={ingredient.id}>
                {ingredient.quantity ?? ""} {ingredient.unit ?? ""}{" "}
                {ingredient.original_text || ingredient.raw_text || ingredient.name}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-8 rounded-3xl border border-amber-100 bg-white/80 p-6 shadow-sm">
        <h2 className="font-display text-2xl text-amber-950">Steps</h2>
        <ol className="mt-4 space-y-3 text-sm text-amber-800">
          {(steps ?? []).map((step, index) => (
            <li key={step.id} className="rounded-2xl bg-white/70 p-4">
              <span className="mr-2 font-semibold text-amber-900">{index + 1}.</span>
              {step.content}
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
