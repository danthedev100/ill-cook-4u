import { NextResponse } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildShoppingListItems } from "@/lib/shopping/consolidate";
import { applyShoppingListItems } from "@/lib/shopping/supabase";

const schema = z.object({
  ingredient_ids: z.array(z.string().uuid()).min(1),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { id: listId } = await params;

  const { data: ingredients, error: ingredientsError } = await supabase
    .from("recipe_ingredients")
    .select(
      "id, recipe_id, raw_text, original_text, name, quantity_value, quantity_min, quantity_max, unit_norm, canonical_name, qualifiers_json"
    )
    .in("id", parsed.data.ingredient_ids);

  if (ingredientsError) {
    return NextResponse.json({ error: ingredientsError.message }, { status: 500 });
  }

  const { data: conversions } = await supabase
    .from("unit_conversions")
    .select("from_unit, to_unit, multiplier");

  const { data: synonyms } = await supabase
    .from("ingredient_synonyms")
    .select("synonym_text, canonical_name");

  const { data: canonicals } = await supabase
    .from("ingredient_canonicals")
    .select("canonical_name, default_unit_norm");

  const { data: aisleMappings } = await supabase
    .from("aisle_mappings")
    .select("canonical_name, aisle_id, user_id")
    .or(`user_id.is.null,user_id.eq.${user.id}`);

  const normalizedIngredients = (ingredients ?? []).map((ingredient) => ({
    ...ingredient,
    original_text:
      ingredient.original_text ?? ingredient.raw_text ?? ingredient.name ?? null,
    canonical_name: ingredient.canonical_name ?? ingredient.name ?? null,
  }));

  const recipesMap = new Map<
    string,
    {
      recipe_id: string;
      servings_multiplier: number;
      ingredients: typeof normalizedIngredients;
    }
  >();

  normalizedIngredients.forEach((ingredient) => {
    const existing = recipesMap.get(ingredient.recipe_id);
    if (existing) {
      existing.ingredients.push(ingredient);
      return;
    }
    recipesMap.set(ingredient.recipe_id, {
      recipe_id: ingredient.recipe_id,
      servings_multiplier: 1,
      ingredients: [ingredient],
    });
  });

  const result = buildShoppingListItems({
    shopping_list_id: listId,
    user_id: user.id,
    recipes: Array.from(recipesMap.values()),
    unit_conversions: conversions ?? [],
    ingredient_synonyms: synonyms ?? [],
    ingredient_canonicals: canonicals ?? [],
    aisle_mappings: aisleMappings ?? [],
  });

  try {
    await applyShoppingListItems(supabase, result);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to add items.",
        debug: {
          items: result.shopping_items.length,
          sources: result.shopping_item_sources.length,
          merge_review_queue: result.merge_review_queue.length,
        },
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    added: result.shopping_items.length,
    sources: result.shopping_item_sources.length,
  });
}
