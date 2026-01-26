import { NextResponse } from "next/server";

import { rebuildShoppingList } from "@/lib/shopping/rebuild";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: entry, error } = await supabase
    .from("merge_review_queue")
    .select("*")
    .eq("id", id)
    .eq("user_id", session.user.id)
    .single();

  if (error || !entry) {
    return NextResponse.json({ error: error?.message ?? "Not found" }, { status: 404 });
  }

  if (entry.type === "synonym") {
    const payload = entry.payload_json as Record<string, unknown>;
    const synonym_text = typeof payload.candidate_a === "string" ? payload.candidate_a : null;
    const canonical_name = typeof payload.candidate_b === "string" ? payload.candidate_b : null;
    const confidence = typeof payload.similarity === "number" ? payload.similarity : 1;
    if (synonym_text && canonical_name) {
      await supabase.from("ingredient_synonyms").insert({
        synonym_text,
        canonical_name,
        confidence,
        source: "learned",
      });
    }
  }

  if (entry.type === "merge") {
    const payload = entry.payload_json as Record<string, unknown>;
    const canonical_a = typeof payload.canonical_a === "string" ? payload.canonical_a : null;
    const canonical_b = typeof payload.canonical_b === "string" ? payload.canonical_b : null;
    if (canonical_a && canonical_b) {
      await supabase.from("ingredient_equivalences").insert({
        user_id: session.user.id,
        canonical_a,
        canonical_b,
        approved: true,
      });
    }
  }

  await supabase
    .from("merge_review_queue")
    .update({ status: "approved", resolved_at: new Date().toISOString() })
    .eq("id", entry.id);

  if (entry.shopping_list_id) {
    try {
      await rebuildShoppingList(supabase, entry.shopping_list_id, session.user.id);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Rebuild failed" },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ ok: true });
}
