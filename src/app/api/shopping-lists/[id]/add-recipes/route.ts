import { NextResponse } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  recipes: z
    .array(
      z.object({
        recipe_id: z.string().uuid(),
        servings_multiplier: z.number().positive().optional().default(1),
      })
    )
    .min(1),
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
  const insertRows = parsed.data.recipes.map((recipe) => ({
    shopping_list_id: listId,
    recipe_id: recipe.recipe_id,
    servings_multiplier: recipe.servings_multiplier ?? 1,
  }));

  const { data: existing } = await supabase
    .from("shopping_list_recipes")
    .select("id, recipe_id")
    .eq("shopping_list_id", listId);

  const existingMap = new Map(
    (existing ?? []).map((row) => [row.recipe_id, row.id])
  );

  const toInsert = insertRows.filter((row) => !existingMap.has(row.recipe_id));
  const toUpdate = insertRows.filter((row) => existingMap.has(row.recipe_id));

  if (toInsert.length > 0) {
    const { error } = await supabase.from("shopping_list_recipes").insert(toInsert);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  for (const row of toUpdate) {
    await supabase
      .from("shopping_list_recipes")
      .update({ servings_multiplier: row.servings_multiplier })
      .eq("shopping_list_id", listId)
      .eq("recipe_id", row.recipe_id);
  }

  return NextResponse.json({ ok: true });
}
