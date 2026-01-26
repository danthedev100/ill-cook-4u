import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizeName, normalizeUnit } from "@/lib/units/normalize";

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const recipeId = body?.recipe_id as string | undefined;

  if (!recipeId) {
    return NextResponse.json({ error: "Missing recipe_id" }, { status: 400 });
  }

  const { data: ingredients, error } = await supabase
    .from("recipe_ingredients")
    .select("name, quantity, unit, raw_text")
    .eq("recipe_id", recipeId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  for (const ingredient of ingredients ?? []) {
    const baseName = ingredient.name || ingredient.raw_text;
    const normalizedName = normalizeName(baseName);
    const normalizedUnit = normalizeUnit(ingredient.unit) ?? "";

    const { data: existing } = await supabase
      .from("shopping_list_items")
      .select("id, quantity")
      .eq("user_id", session.user.id)
      .eq("normalized_name", normalizedName)
      .eq("normalized_unit", normalizedUnit)
      .maybeSingle();

    let nextQuantity: number | null = ingredient.quantity ?? null;
    if (existing && existing.quantity !== null && ingredient.quantity !== null) {
      nextQuantity = Number(existing.quantity) + Number(ingredient.quantity);
    } else if (existing && (existing.quantity === null || ingredient.quantity === null)) {
      nextQuantity = null;
    }

    await supabase.from("shopping_list_items").upsert(
      {
        user_id: session.user.id,
        normalized_name: normalizedName,
        normalized_unit: normalizedUnit,
        quantity: nextQuantity,
        is_checked: false,
      },
      {
        onConflict: "user_id,normalized_name,normalized_unit",
      }
    );
  }

  return NextResponse.json({ ok: true });
}
