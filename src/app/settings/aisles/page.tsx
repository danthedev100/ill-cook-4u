import { AisleSettingsClient } from "@/components/settings/aisle-settings-client";

export default function AisleSettingsPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="space-y-2">
        <h1 className="font-display text-4xl text-amber-950">Aisle settings</h1>
        <p className="text-sm text-amber-700">
          Manage aisle overrides for your ingredients.
        </p>
      </div>
      <div className="mt-8">
        <AisleSettingsClient />
      </div>
    </main>
  );
}
