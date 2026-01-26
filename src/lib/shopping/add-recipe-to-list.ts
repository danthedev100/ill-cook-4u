export type AddRecipeToListResult = {
  added: number;
  deduped: number;
};

export async function addRecipeIngredientsToShoppingListV2(params: {
  recipeId: string;
  listId: string;
  ingredientIds?: string[];
  ingredientsCount?: number;
}) {
  const { recipeId, listId, ingredientIds, ingredientsCount } = params;

  if (ingredientIds && ingredientIds.length > 0) {
    const addResponse = await fetch(`/api/shopping-lists/${listId}/add-ingredients`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ingredient_ids: ingredientIds }),
    });

    if (!addResponse.ok) {
      const payload = await addResponse.json().catch(() => ({}));
      throw new Error(payload.error ?? "Failed to add ingredients to list.");
    }

    const payload = await addResponse.json().catch(() => ({}));
    return {
      added: payload.added ?? ingredientIds.length,
      deduped: 0,
    } satisfies AddRecipeToListResult;
  }
  const addResponse = await fetch(`/api/shopping-lists/${listId}/add-recipes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipes: [{ recipe_id: recipeId, servings_multiplier: 1 }] }),
  });

  if (!addResponse.ok) {
    const payload = await addResponse.json().catch(() => ({}));
    throw new Error(payload.error ?? "Failed to attach recipe to list.");
  }

  const rebuildResponse = await fetch(`/api/shopping-lists/${listId}/rebuild`, {
    method: "POST",
  });

  if (!rebuildResponse.ok) {
    const payload = await rebuildResponse.json().catch(() => ({}));
    throw new Error(payload.error ?? "Failed to rebuild shopping list.");
  }

  return {
    added: ingredientsCount ?? 0,
    deduped: 0,
  } satisfies AddRecipeToListResult;
}
