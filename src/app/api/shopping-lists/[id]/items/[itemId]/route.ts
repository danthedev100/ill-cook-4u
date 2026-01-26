import { NextResponse } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  status: z.enum(["needed", "have", "optional", "bought"]).optional(),
  aisle_id: z.string().uuid().nullable().optional(),
  sync_to_pantry: z.boolean().optional(),
  pantry_quantity_on_hand: z.number().nullable().optional(),
});

export async function PATCH(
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

  const { data, error } = await supabase
    .from("shopping_items")
    .update(parsed.data)
    .eq("id", itemId)
    .eq("shopping_list_id", id)
    .select("id, status, aisle_id, canonical_name")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (parsed.data.sync_to_pantry && parsed.data.status === "have") {
    const { data: itemDetails } = await supabase
      .from("shopping_items")
      .select("canonical_name, qualifiers_hash, qualifiers_json, unit_norm, quantity_total")
      .eq("id", itemId)
      .single();

    if (itemDetails) {
      const { data: existing } = await supabase
        .from("pantry_items")
        .select("id, quantity_on_hand")
        .eq("user_id", user.id)
        .eq("canonical_name", itemDetails.canonical_name)
        .eq("qualifiers_hash", itemDetails.qualifiers_hash)
        .maybeSingle();

      const quantityOnHand =
        parsed.data.pantry_quantity_on_hand ??
        itemDetails.quantity_total ??
        existing?.quantity_on_hand ??
        null;

      if (existing?.id) {
        await supabase
          .from("pantry_items")
          .update({ quantity_on_hand: quantityOnHand })
          .eq("id", existing.id);
      } else {
        await supabase.from("pantry_items").insert({
          user_id: user.id,
          canonical_name: itemDetails.canonical_name,
          qualifiers_hash: itemDetails.qualifiers_hash,
          qualifiers_json: itemDetails.qualifiers_json,
          unit_norm: itemDetails.unit_norm,
          quantity_on_hand: quantityOnHand,
        });
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed.data, "aisle_id")) {
    const canonicalName = data?.canonical_name ?? null;
    if (canonicalName) {
      if (parsed.data.aisle_id) {
        await supabase
          .from("aisle_mappings")
          .delete()
          .eq("user_id", user.id)
          .eq("canonical_name", canonicalName);
        await supabase.from("aisle_mappings").insert({
          user_id: user.id,
          canonical_name: canonicalName,
          aisle_id: parsed.data.aisle_id,
          confidence: 1,
          source: "manual",
        });
      } else {
        await supabase
          .from("aisle_mappings")
          .delete()
          .eq("user_id", user.id)
          .eq("canonical_name", canonicalName);
      }
    }
  }

  return NextResponse.json({ item: data });
}
