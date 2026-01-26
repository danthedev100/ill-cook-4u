"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ShoppingList = {
  id: string;
  title: string;
};

interface ShoppingListSelectorProps {
  open: boolean;
  onClose: () => void;
  onSelect: (list: ShoppingList) => Promise<void> | void;
}

export function ShoppingListSelector({ open, onClose, onSelect }: ShoppingListSelectorProps) {
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoCreatedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const load = async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/shopping-lists");
        const payload = await response.json();
        const fetched = payload.shopping_lists ?? [];
        setLists(fetched);
        if (fetched.length === 0 && !autoCreatedRef.current) {
          autoCreatedRef.current = true;
          const created = await createDefaultList();
          if (created) {
            await onSelect(created);
            onClose();
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load lists");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, onClose, onSelect]);

  const createDefaultList = async () => {
    const response = await fetch("/api/shopping-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Default" }),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload.shopping_list as ShoppingList;
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    setLoading(true);
    try {
      const response = await fetch("/api/shopping-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to create list");
      }
      const list = payload.shopping_list as ShoppingList;
      setLists((prev) => [list, ...prev]);
      setTitle("");
      await onSelect(list);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create list");
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 md:items-center">
      <div className="w-full max-w-lg rounded-3xl border border-amber-100 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-amber-950">Select a shopping list</h2>
          <button
            type="button"
            className="text-amber-600"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}

        <div className="mt-4 space-y-3">
          {loading ? (
            <p className="text-sm text-amber-700">Loading...</p>
          ) : lists.length === 0 ? (
            <p className="text-sm text-amber-700">No lists found. Creating default…</p>
          ) : (
            lists.map((list) => (
              <button
                key={list.id}
                type="button"
                onClick={async () => {
                  if (loading) return;
                  await onSelect(list);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
              >
                <span>{list.title}</span>
                <span className="text-xs text-amber-600">Select</span>
              </button>
            ))
          )}
        </div>

        <div className="mt-5 rounded-2xl border border-amber-100 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-amber-600">Create new list</p>
          <div className="mt-2 flex gap-2">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="New list name"
            />
            <Button onClick={handleCreate} disabled={loading}>
              Create
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
