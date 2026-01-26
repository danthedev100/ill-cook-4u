import { NextResponse } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  quantity: z.number().positive(),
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

  const { data: item, error } = await supabase
    .from("shopping_items")
    .select(
      "id, shopping_list_id, canonical_name, qualifiers_hash, qualifiers_json, unit_norm, quantity_total, status, aisle_id"
    )
    .eq("id", itemId)
    .eq("shopping_list_id", id)
    .single();

  if (error || !item) {
    return NextResponse.json({ error: error?.message ?? "Not found" }, { status: 404 });
  }

  if (item.quantity_total === null || item.quantity_total <= 0) {
    return NextResponse.json({ error: "Item has no quantity to split" }, { status: 400 });
  }

  if (parsed.data.quantity >= item.quantity_total) {
    return NextResponse.json({ error: "Split quantity must be less than total" }, { status: 400 });
  }

  const remaining = Number((item.quantity_total - parsed.data.quantity).toFixed(4));

  const { data: newItem, error: insertError } = await supabase
    .from("shopping_items")
    .insert({
      shopping_list_id: item.shopping_list_id,
      canonical_name: item.canonical_name,
      qualifiers_hash: item.qualifiers_hash,
      qualifiers_json: item.qualifiers_json,
      unit_norm: item.unit_norm,
      quantity_total: parsed.data.quantity,
      status: item.status,
      aisle_id: item.aisle_id,
    })
    .select("id")
    .single();

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  const { error: updateError } = await supabase
    .from("shopping_items")
    .update({ quantity_total: remaining })
    .eq("id", item.id);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, new_item_id: newItem?.id });
}
