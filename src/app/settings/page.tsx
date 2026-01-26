import { requireUser } from "@/lib/supabase/server";
import { SettingsClient } from "@/app/settings/settings-client";

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("preferences")
    .eq("id", user.id)
    .single();

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="font-display text-4xl text-amber-950">Settings</h1>
      <p className="text-sm text-amber-700">Keep the kitchen feeling familiar.</p>
      <div className="mt-8">
        <SettingsClient preferences={profile?.preferences ?? {}} />
      </div>
    </main>
  );
}
