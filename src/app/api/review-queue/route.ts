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
  const shoppingListId = searchParams.get("shopping_list_id");

  let query = supabase
    .from("merge_review_queue")
    .select("*")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: false });

  if (shoppingListId) {
    query = query.eq("shopping_list_id", shoppingListId);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ review_queue: data ?? [] });
}
