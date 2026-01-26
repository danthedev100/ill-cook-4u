"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const DEFAULT_AISLES = ["Produce", "Dairy", "Meat", "Pantry", "Spices", "Frozen", "Bakery", "Household"];

type Aisle = {
  id: string;
  name: string;
};

type Mapping = {
  id: string;
  canonical_name: string;
  aisle_id: string;
  confidence: number | null;
  source: string;
};

export function AisleSettingsClient() {
  const [aisles, setAisles] = useState<Aisle[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [canonicalName, setCanonicalName] = useState("");
  const [aisleId, setAisleId] = useState("");

  const fetchAll = async () => {
    const [aislesRes, mappingsRes] = await Promise.all([
      fetch("/api/settings/aisles"),
      fetch("/api/settings/aisles/mappings"),
    ]);

    if (aislesRes.ok) {
      const payload = await aislesRes.json();
      setAisles(payload.aisles ?? []);
    } else {
      const list = DEFAULT_AISLES.map((name, index) => ({ id: String(index), name }));
      setAisles(list);
    }

    const mappingsPayload = await mappingsRes.json();
    setMappings(mappingsPayload.mappings ?? []);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleAdd = async () => {
    if (!canonicalName.trim() || !aisleId) return;
    await fetch("/api/settings/aisles/mappings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canonical_name: canonicalName.trim(), aisle_id: aisleId }),
    });
    setCanonicalName("");
    setAisleId("");
    await fetchAll();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/settings/aisles/mappings/${id}`, { method: "DELETE" });
    await fetchAll();
  };

  return (
    <div className="space-y-8">
      <Card className="space-y-4">
        <h2 className="font-display text-2xl text-amber-950">Add aisle override</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Input
            placeholder="canonical ingredient"
            value={canonicalName}
            onChange={(event) => setCanonicalName(event.target.value)}
          />
          <select
            className="h-11 rounded-full border border-amber-200 bg-white px-4 text-sm text-amber-800"
            value={aisleId}
            onChange={(event) => setAisleId(event.target.value)}
          >
            <option value="">Select aisle</option>
            {aisles.map((aisle) => (
              <option key={aisle.id} value={aisle.id}>
                {aisle.name}
              </option>
            ))}
          </select>
        </div>
        <Button onClick={handleAdd}>Add override</Button>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-display text-2xl text-amber-950">Your overrides</h2>
        <div className="space-y-2">
          {mappings.length === 0 ? (
            <p className="text-sm text-amber-700">No overrides yet.</p>
          ) : (
            mappings.map((mapping) => (
              <div
                key={mapping.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-white p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-amber-950">{mapping.canonical_name}</p>
                  <p className="text-xs text-amber-600">
                    → {aisles.find((aisle) => aisle.id === mapping.aisle_id)?.name ?? "Unknown"}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => handleDelete(mapping.id)}>
                  Delete
                </Button>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
