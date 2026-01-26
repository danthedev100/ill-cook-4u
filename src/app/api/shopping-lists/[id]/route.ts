import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: listId } = await params;
  const { data: list, error: listError } = await supabase
    .from("shopping_lists")
    .select("id, title, created_at, updated_at, archived_at")
    .eq("id", listId)
    .single();

  if (listError) {
    return NextResponse.json({ error: listError.message }, { status: 404 });
  }

  const { data: items, error: itemsError } = await supabase
    .from("shopping_items")
    .select(
      "id, canonical_name, qualifiers_hash, qualifiers_json, unit_norm, quantity_total, quantity_display, status, aisle_id, created_at, updated_at, aisles(name, sort_order)"
    )
    .eq("shopping_list_id", listId)
    .order("canonical_name", { ascending: true });

  if (itemsError) {
    return NextResponse.json({ error: itemsError.message }, { status: 500 });
  }

  const { data: listRecipes } = await supabase
    .from("shopping_list_recipes")
    .select("recipe_id, servings_multiplier, recipes:recipes(title)")
    .eq("shopping_list_id", listId);

  const itemIds = (items ?? []).map((item) => item.id);
  const { data: sources } =
    itemIds.length > 0
      ? await supabase
          .from("shopping_item_sources")
          .select("shopping_item_id, recipe_id, original_text, recipes:recipes(title)")
          .in("shopping_item_id", itemIds)
      : { data: [] };

  const { data: aisles } = await supabase
    .from("aisles")
    .select("id, name, sort_order, user_id")
    .or(`user_id.is.null,user_id.eq.${user.id}`)
    .order("sort_order", { ascending: true });

  const grouped: Record<string, Record<string, unknown[]>> = {};
  (items ?? []).forEach((item) => {
    const aisleName = (item.aisles as { name?: string } | null)?.name ?? "Other";
    const status = item.status ?? "needed";
    if (!grouped[aisleName]) grouped[aisleName] = {};
    if (!grouped[aisleName][status]) grouped[aisleName][status] = [];
    grouped[aisleName][status].push(item);
  });

  return NextResponse.json({
    shopping_list: list,
    items: items ?? [],
    list_recipes: listRecipes ?? [],
    sources: sources ?? [],
    aisles: aisles ?? [],
    grouped,
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const { error } = await supabase.from("shopping_lists").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(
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
  const archivedAt =
    body && Object.prototype.hasOwnProperty.call(body, "archived_at")
      ? body.archived_at
      : undefined;

  if (archivedAt === undefined) {
    return NextResponse.json({ error: "No fields provided" }, { status: 400 });
  }

  const { id } = await params;
  const { error } = await supabase
    .from("shopping_lists")
    .update({ archived_at: archivedAt })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
