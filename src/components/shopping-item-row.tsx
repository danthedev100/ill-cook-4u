"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ShoppingItemRowProps {
  id: string;
  name: string;
  unit: string | null;
  quantity: number | null;
  isChecked: boolean;
}

export function ShoppingItemRow({
  id,
  name,
  unit,
  quantity,
  isChecked,
}: ShoppingItemRowProps) {
  const [checked, setChecked] = useState(isChecked);
  const [loading, setLoading] = useState(false);

  const toggleChecked = async () => {
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase
      .from("shopping_list_items")
      .update({ is_checked: !checked })
      .eq("id", id);

    if (!error) {
      setChecked((prev) => !prev);
    }
    setLoading(false);
  };

  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-amber-100 bg-white/80 px-4 py-3 shadow-sm">
      <div className="flex items-center gap-4">
        <button
          onClick={toggleChecked}
          className={`h-6 w-6 rounded-full border-2 ${
            checked ? "border-amber-500 bg-amber-500" : "border-amber-300"
          }`}
          aria-label="Toggle item"
          disabled={loading}
        />
        <div>
          <p className={`text-base font-semibold ${checked ? "line-through text-amber-400" : ""}`}>
            {name}
          </p>
          <p className="text-xs text-amber-700">
            {quantity ?? "-"} {unit ?? ""}
          </p>
        </div>
      </div>
      <Button variant="ghost" onClick={toggleChecked} disabled={loading}>
        {checked ? "Undo" : "Done"}
      </Button>
    </div>
  );
}
