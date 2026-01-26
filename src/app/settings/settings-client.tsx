"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface SettingsClientProps {
  preferences: Record<string, unknown>;
}

export function SettingsClient({ preferences }: SettingsClientProps) {
  const [unitPreference, setUnitPreference] = useState<string>(
    (preferences.unit_preference as string) ?? "metric"
  );
  const [saving, setSaving] = useState(false);

  const handleToggle = async () => {
    const next = unitPreference === "metric" ? "imperial" : "metric";
    setSaving(true);
    const supabase = createSupabaseBrowserClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSaving(false);
      return;
    }
    await supabase
      .from("profiles")
      .update({ preferences: { ...preferences, unit_preference: next } })
      .eq("id", user.id);
    setUnitPreference(next);
    setSaving(false);
  };

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-display text-2xl text-amber-950">Default units</h2>
        <p className="text-sm text-amber-700">
          Metric is the default, but you can switch anytime.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button variant="secondary" onClick={handleToggle} disabled={saving}>
          {saving ? "Saving..." : `Switch to ${unitPreference === "metric" ? "imperial" : "metric"}`}
        </Button>
        <span className="text-sm font-semibold text-amber-900">
          Current: {unitPreference}
        </span>
      </div>
    </Card>
  );
}
