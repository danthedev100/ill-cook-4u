import type { SupabaseClient } from "@supabase/supabase-js";

import { mergeKeyFromItem } from "./consolidate";
import type { BuildShoppingListResult, ShoppingItemSourceRow } from "./consolidate";

export async function applyShoppingListItems(
  supabase: SupabaseClient,
  result: BuildShoppingListResult
) {
  if (result.shopping_items.length === 0) {
    if (result.merge_review_queue.length > 0) {
      const { error } = await supabase
        .from("merge_review_queue")
        .insert(result.merge_review_queue);
      if (error) throw error;
    }
    return;
  }
  if (result.shopping_items.length > 0) {
    const { error } = await supabase.from("shopping_items").upsert(
      result.shopping_items.map(({ item_key, ...row }) => row),
      {
        onConflict: "shopping_list_id,canonical_name,qualifiers_hash,unit_norm",
      }
    );
    if (error) throw error;
  }

  const { data: items, error: itemsError } = await supabase
    .from("shopping_items")
    .select("id, canonical_name, qualifiers_hash, unit_norm")
    .in(
      "canonical_name",
      result.shopping_items.map((item) => item.canonical_name)
    )
    .eq("shopping_list_id", result.shopping_items[0]?.shopping_list_id ?? "");
  if (itemsError) throw itemsError;

  const itemIdMap = new Map<string, string>();
  (items ?? []).forEach((item) => {
    const key = mergeKeyFromItem(item);
    itemIdMap.set(key, item.id);
  });

  const sourcesToInsert: ShoppingItemSourceRow[] = result.shopping_item_sources.filter(
    (source) => itemIdMap.has(source.shopping_item_key)
  );

  if (sourcesToInsert.length > 0) {
    const { error } = await supabase.from("shopping_item_sources").insert(
      sourcesToInsert.map((source) => ({
        shopping_item_id: itemIdMap.get(source.shopping_item_key)!,
        recipe_id: source.recipe_id,
        recipe_ingredient_id: source.recipe_ingredient_id,
        quantity_value: source.quantity_value,
        unit_norm: source.unit_norm,
        original_text: source.original_text,
      }))
    );
    if (error) throw error;
  }

  if (result.merge_review_queue.length > 0) {
    const { error } = await supabase
      .from("merge_review_queue")
      .insert(result.merge_review_queue);
    if (error) throw error;
  }
}
