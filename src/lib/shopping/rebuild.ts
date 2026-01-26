import type { SupabaseClient } from "@supabase/supabase-js";

import { buildShoppingListItems } from "./consolidate";
import { applyAisleMapping } from "./aisle-mapping";
import { applyShoppingListItems } from "./supabase";

export async function rebuildShoppingList(
  supabase: SupabaseClient,
  shoppingListId: string,
  userId: string
) {
  const { data: listRecipes, error: listRecipesError } = await supabase
    .from("shopping_list_recipes")
    .select("recipe_id, servings_multiplier")
    .eq("shopping_list_id", shoppingListId);

  if (listRecipesError) throw listRecipesError;

  const recipeIds = (listRecipes ?? []).map((row) => row.recipe_id);
  if (recipeIds.length === 0) {
    const { data: itemIds } = await supabase
      .from("shopping_items")
      .select("id")
      .eq("shopping_list_id", shoppingListId);

    const ids = (itemIds ?? []).map((row) => row.id);
    if (ids.length > 0) {
      await supabase.from("shopping_item_sources").delete().in("shopping_item_id", ids);
    }
    await supabase.from("shopping_items").delete().eq("shopping_list_id", shoppingListId);
    await supabase.from("merge_review_queue").delete().eq("shopping_list_id", shoppingListId);
    return {
      shopping_items: [],
      shopping_item_sources: [],
      merge_review_queue: [],
    };
  }

  const { data: ingredients, error: ingredientsError } = await supabase
    .from("recipe_ingredients")
    .select(
      "id, recipe_id, raw_text, name, original_text, quantity_value, quantity_min, quantity_max, unit_norm, canonical_name, qualifiers_json"
    )
    .in("recipe_id", recipeIds);

  if (ingredientsError) throw ingredientsError;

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
    .or(`user_id.is.null,user_id.eq.${userId}`);

  const normalizedIngredients = (ingredients ?? []).map((ingredient) => ({
    ...ingredient,
    original_text:
      ingredient.original_text ?? ingredient.raw_text ?? ingredient.name ?? null,
    canonical_name: ingredient.canonical_name ?? ingredient.name ?? null,
  }));

  const recipes = (listRecipes ?? []).map((row) => ({
    recipe_id: row.recipe_id,
    servings_multiplier: row.servings_multiplier ?? 1,
    ingredients: normalizedIngredients.filter(
      (ingredient) => ingredient.recipe_id === row.recipe_id
    ),
  }));

  const result = buildShoppingListItems({
    shopping_list_id: shoppingListId,
    user_id: userId,
    recipes,
    unit_conversions: conversions ?? [],
    ingredient_synonyms: synonyms ?? [],
    ingredient_canonicals: canonicals ?? [],
    aisle_mappings: aisleMappings ?? [],
  });

  if (aisleMappings && aisleMappings.length > 0) {
    result.shopping_items = applyAisleMapping(
      result.shopping_items,
      aisleMappings
        .filter((row) => row.canonical_name && row.aisle_id)
        .map((row) => ({ canonical_name: row.canonical_name, aisle_id: row.aisle_id }))
    );
  }

  const { data: existingItems } = await supabase
    .from("shopping_items")
    .select("id")
    .eq("shopping_list_id", shoppingListId);
  const existingIds = (existingItems ?? []).map((row) => row.id);
  if (existingIds.length > 0) {
    await supabase.from("shopping_item_sources").delete().in("shopping_item_id", existingIds);
  }
  await supabase.from("shopping_items").delete().eq("shopping_list_id", shoppingListId);
  await supabase.from("merge_review_queue").delete().eq("shopping_list_id", shoppingListId);

  await applyShoppingListItems(supabase, result);

  return result;
}
