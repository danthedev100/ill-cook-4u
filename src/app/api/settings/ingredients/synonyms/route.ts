import { NextResponse } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const createSchema = z.object({
  synonym_text: z.string().min(1),
  canonical_name: z.string().min(1),
  confidence: z.number().min(0).max(1).optional(),
});

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("ingredient_synonyms")
    .select("id, synonym_text, canonical_name, confidence, source")
    .order("synonym_text", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ synonyms: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("ingredient_synonyms")
    .insert({
      synonym_text: parsed.data.synonym_text,
      canonical_name: parsed.data.canonical_name,
      confidence: parsed.data.confidence ?? 1,
      source: "user",
    })
    .select("id, synonym_text, canonical_name, confidence, source")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ synonym: data });
}
