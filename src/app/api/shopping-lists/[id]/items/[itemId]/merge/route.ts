import { NextResponse } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  target_item_id: z.string().uuid(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, itemId } = await params;
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (parsed.data.target_item_id === itemId) {
    return NextResponse.json({ error: "Target must be different" }, { status: 400 });
  }

  const { data: items, error } = await supabase
    .from("shopping_items")
    .select(
      "id, shopping_list_id, canonical_name, qualifiers_hash, qualifiers_json, unit_norm, quantity_total, status, aisle_id"
    )
    .in("id", [params.itemId, parsed.data.target_item_id])
    .eq("shopping_list_id", id);

  if (error || !items || items.length !== 2) {
    return NextResponse.json({ error: "Items not found" }, { status: 404 });
  }

  const source = items.find((item) => item.id === itemId)!;
  const target = items.find((item) => item.id === parsed.data.target_item_id)!;

  if (source.unit_norm !== target.unit_norm) {
    return NextResponse.json({ error: "Units must match to merge" }, { status: 400 });
  }

  const mergedQuantity =
    source.quantity_total !== null && target.quantity_total !== null
      ? Number((source.quantity_total + target.quantity_total).toFixed(4))
      : null;

  await supabase
    .from("shopping_items")
    .update({
      quantity_total: mergedQuantity,
      status: target.status,
      aisle_id: target.aisle_id,
    })
    .eq("id", target.id);

  await supabase
    .from("shopping_item_sources")
    .update({ shopping_item_id: target.id })
    .eq("shopping_item_id", source.id);

  await supabase.from("shopping_items").delete().eq("id", source.id);

  if (source.canonical_name !== target.canonical_name) {
    await supabase.from("ingredient_equivalences").insert({
      user_id: user.id,
      canonical_a: source.canonical_name,
      canonical_b: target.canonical_name,
      approved: true,
    });
  }

  return NextResponse.json({ ok: true, merged_into: target.id });
}
