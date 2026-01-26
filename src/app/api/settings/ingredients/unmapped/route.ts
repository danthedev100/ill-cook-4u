import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? 10);
  const take = Number.isFinite(limit) ? limit : 10;

  const { data: lists } = await supabase
    .from("shopping_lists")
    .select("id")
    .eq("user_id", session.user.id);

  const listIds = (lists ?? []).map((row) => row.id);
  if (listIds.length === 0) {
    return NextResponse.json({ unmapped: [] });
  }

  const { data: items, error } = await supabase
    .from("shopping_items")
    .select("canonical_name, shopping_list_id")
    .in("shopping_list_id", listIds)
    .is("aisle_id", null);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const counts = new Map<string, number>();
  (items ?? []).forEach((item) => {
    const key = item.canonical_name ?? "unknown";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });

  const unmapped = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, take)
    .map(([canonical_name, count]) => ({ canonical_name, count }));

  return NextResponse.json({ unmapped });
}
