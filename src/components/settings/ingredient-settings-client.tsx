"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Synonym = {
  id: string;
  synonym_text: string;
  canonical_name: string;
  confidence: number | null;
  source: string;
};

type Canonical = {
  id: string;
  canonical_name: string;
  default_unit_norm: string | null;
  notes: string | null;
};

type Unmapped = {
  canonical_name: string;
  count: number;
};

export function IngredientSettingsClient() {
  const [synonyms, setSynonyms] = useState<Synonym[]>([]);
  const [canonicals, setCanonicals] = useState<Canonical[]>([]);
  const [unmapped, setUnmapped] = useState<Unmapped[]>([]);
  const [synonymText, setSynonymText] = useState("");
  const [canonicalName, setCanonicalName] = useState("");

  const fetchAll = async () => {
    const [synRes, canonRes, unmappedRes] = await Promise.all([
      fetch("/api/settings/ingredients/synonyms"),
      fetch("/api/settings/ingredients/canonicals"),
      fetch("/api/settings/ingredients/unmapped?limit=10"),
    ]);
    const synPayload = await synRes.json();
    const canonPayload = await canonRes.json();
    const unmappedPayload = await unmappedRes.json();
    setSynonyms(synPayload.synonyms ?? []);
    setCanonicals(canonPayload.canonicals ?? []);
    setUnmapped(unmappedPayload.unmapped ?? []);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleAdd = async () => {
    if (!synonymText.trim() || !canonicalName.trim()) return;
    await fetch("/api/settings/ingredients/synonyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        synonym_text: synonymText.trim(),
        canonical_name: canonicalName.trim(),
        confidence: 1,
      }),
    });
    setSynonymText("");
    setCanonicalName("");
    await fetchAll();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/settings/ingredients/synonyms/${id}`, { method: "DELETE" });
    await fetchAll();
  };

  return (
    <div className="space-y-8">
      <Card className="space-y-4">
        <h2 className="font-display text-2xl text-amber-950">Add synonym</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            placeholder="synonym (e.g., scallion)"
            value={synonymText}
            onChange={(event) => setSynonymText(event.target.value)}
          />
          <Input
            placeholder="canonical (e.g., green onion)"
            value={canonicalName}
            onChange={(event) => setCanonicalName(event.target.value)}
          />
        </div>
        <Button onClick={handleAdd}>Add synonym</Button>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-display text-2xl text-amber-950">Your synonyms</h2>
        <div className="space-y-2">
          {synonyms.length === 0 ? (
            <p className="text-sm text-amber-700">No synonyms yet.</p>
          ) : (
            synonyms.map((synonym) => (
              <div
                key={synonym.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-white p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-amber-950">{synonym.synonym_text}</p>
                  <p className="text-xs text-amber-600">→ {synonym.canonical_name}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleDelete(synonym.id)}
                >
                  Delete
                </Button>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-display text-2xl text-amber-950">Unmapped ingredients</h2>
        <div className="space-y-2 text-sm text-amber-700">
          {unmapped.length === 0 ? (
            <p>No unmapped ingredients.</p>
          ) : (
            unmapped.map((entry) => (
              <div
                key={entry.canonical_name}
                className="flex items-center justify-between rounded-2xl border border-amber-100 bg-white px-4 py-2"
              >
                <span>{entry.canonical_name}</span>
                <span className="text-xs text-amber-600">{entry.count}</span>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-display text-2xl text-amber-950">Canonical directory</h2>
        <div className="max-h-[420px] overflow-y-auto rounded-2xl border border-amber-100 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-amber-50 text-xs uppercase text-amber-700">
              <tr>
                <th className="px-4 py-2">Canonical</th>
                <th className="px-4 py-2">Default unit</th>
                <th className="px-4 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {canonicals.length === 0 ? (
                <tr>
                  <td className="px-4 py-3 text-amber-700" colSpan={3}>
                    No canonical records yet.
                  </td>
                </tr>
              ) : (
                canonicals.map((canonical) => (
                  <tr key={canonical.id} className="border-t border-amber-100">
                    <td className="px-4 py-2 font-medium text-amber-950">
                      {canonical.canonical_name}
                    </td>
                    <td className="px-4 py-2 text-amber-700">
                      {canonical.default_unit_norm ?? "-"}
                    </td>
                    <td className="px-4 py-2 text-amber-700">
                      {canonical.notes ?? ""}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
