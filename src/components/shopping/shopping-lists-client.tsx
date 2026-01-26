"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ShoppingList = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export function ShoppingListsClient() {
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [title, setTitle] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const router = useRouter();

  const fetchLists = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `/api/shopping-lists?include_archived=${showArchived ? "1" : "0"}`
      );
      const payload = await response.json();
      setLists(payload.shopping_lists ?? []);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLists();
  }, [showArchived]);

  const activeLists = lists.filter((list) => !list.archived_at);
  const archivedLists = lists.filter((list) => list.archived_at);

  const handleCreate = async () => {
    if (!title.trim()) return;
    setIsSubmitting(true);
    try {
      await fetch("/api/shopping-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      setTitle("");
      await fetchLists();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-amber-100 bg-white/70 p-6 shadow-sm">
        <h2 className="font-display text-2xl text-amber-950">Create a list</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Input
            className="h-12 min-w-[240px] flex-1"
            placeholder="Weekend groceries"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Button
            className="h-12 px-6"
            onClick={handleCreate}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Creating..." : "Create list"}
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl text-amber-950">Your lists</h2>
        <button
          type="button"
          className="text-xs text-amber-700 hover:underline"
          onClick={() => setShowArchived((prev) => !prev)}
        >
          {showArchived ? "Hide archived" : "Show archived"}
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {isLoading ? (
          <div className="col-span-full rounded-3xl border border-amber-100 bg-white/70 p-8 text-center text-sm text-amber-700">
            Loading lists...
          </div>
        ) : activeLists.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-amber-100 bg-white/70 p-8 text-center">
            <p className="text-sm text-amber-700">No shopping lists yet.</p>
          </div>
        ) : (
          activeLists.map((list) => (
            <div
              key={list.id}
              className="rounded-3xl border border-amber-100 bg-white/70 p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-200"
            >
              <button
                type="button"
                onClick={() => router.push(`/shopping-lists/${list.id}`)}
                className="w-full text-left"
              >
                <h3 className="font-display text-xl text-amber-950">{list.title}</h3>
                <p className="mt-2 text-xs text-amber-700">
                  Updated {new Date(list.updated_at).toLocaleString()}
                </p>
              </button>
              <div className="mt-3 flex justify-end gap-3">
                <button
                  type="button"
                  className="text-xs text-amber-700 hover:underline"
                  onClick={async () => {
                    await fetch(`/api/shopping-lists/${list.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ archived_at: new Date().toISOString() }),
                    });
                    await fetchLists();
                  }}
                >
                  Archive
                </button>
                <button
                  type="button"
                  className="text-xs text-rose-600 hover:underline"
                  onClick={async () => {
                    const confirmed = window.confirm(
                      "Delete this shopping list? This cannot be undone."
                    );
                    if (!confirmed) return;
                    await fetch(`/api/shopping-lists/${list.id}`, { method: "DELETE" });
                    await fetchLists();
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {showArchived && archivedLists.length > 0 ? (
        <div className="space-y-3">
          <h3 className="font-display text-xl text-amber-950">Archived</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {archivedLists.map((list) => (
              <div
                key={list.id}
                className="rounded-3xl border border-amber-100 bg-white/50 p-5 shadow-sm"
              >
                <h4 className="font-display text-lg text-amber-950">{list.title}</h4>
                <p className="mt-2 text-xs text-amber-700">
                  Archived {list.archived_at ? new Date(list.archived_at).toLocaleString() : ""}
                </p>
                <div className="mt-3 flex justify-end gap-3">
                  <button
                    type="button"
                    className="text-xs text-amber-700 hover:underline"
                    onClick={async () => {
                      await fetch(`/api/shopping-lists/${list.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ archived_at: null }),
                      });
                      await fetchLists();
                    }}
                  >
                    Unarchive
                  </button>
                  <button
                    type="button"
                    className="text-xs text-rose-600 hover:underline"
                    onClick={async () => {
                      const confirmed = window.confirm(
                        "Delete this shopping list? This cannot be undone."
                      );
                      if (!confirmed) return;
                      await fetch(`/api/shopping-lists/${list.id}`, { method: "DELETE" });
                      await fetchLists();
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
