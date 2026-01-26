"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

interface RecipeCardProps {
  id: string;
  title: string;
  description?: string | null;
  servings?: number | null;
  image_url?: string | null;
  prep_time_minutes?: number | null;
  cook_time_minutes?: number | null;
  total_time_minutes?: number | null;
  source_url?: string | null;
  selected?: boolean;
  onToggleSelect?: () => void;
  onDelete?: () => void;
  onAddToList?: () => void;
  onOpen?: () => void;
  onCook?: () => void;
  onEdit?: () => void;
}

export function RecipeCard({
  title,
  description,
  image_url,
  prep_time_minutes,
  cook_time_minutes,
  total_time_minutes,
  source_url,
  selected,
  onToggleSelect,
  onDelete,
  onAddToList,
  onOpen,
  onCook,
  onEdit,
}: RecipeCardProps) {
  const [canHover, setCanHover] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(media.matches);
    update();
    if (media.addEventListener) {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
    media.addListener(update);
    return () => media.removeListener(update);
  }, []);

  const timePills = useMemo(() => {
    const pills: { label: string; value: number }[] = [];
    if (prep_time_minutes) pills.push({ label: "Prep", value: prep_time_minutes });
    if (cook_time_minutes) pills.push({ label: "Cook", value: cook_time_minutes });
    if (total_time_minutes) pills.push({ label: "Total", value: total_time_minutes });
    return pills;
  }, [prep_time_minutes, cook_time_minutes, total_time_minutes]);

  const fallbackDescription =
    description && description.trim().length > 0
      ? description
      : source_url
        ? "Imported recipe"
        : "Homemade recipe";

  const sourceDomain = useMemo(() => {
    if (!source_url) return null;
    try {
      return new URL(source_url).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  }, [source_url]);

  return (
    <div className="mb-4 break-inside-avoid">
      <div
        className={`group relative overflow-hidden rounded-3xl border border-amber-100 bg-white/90 shadow-sm transition ${
          canHover ? "hover:-translate-y-1 hover:shadow-md hover:scale-[1.01]" : ""
        }`}
        onClick={() => {
          if (!canHover) setExpanded((prev) => !prev);
        }}
      >
        <div className="relative">
          {image_url ? (
            <img
              src={image_url}
              alt={title}
              className="h-48 w-full object-cover sm:h-56"
              loading="lazy"
            />
          ) : (
            <div className="flex h-40 w-full items-center justify-center bg-amber-100/60 text-amber-600">
              <span className="text-xs font-semibold uppercase tracking-[0.3em]">
                No image
              </span>
            </div>
          )}
          {onToggleSelect && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggleSelect();
              }}
              aria-label="Select recipe"
              className={`absolute left-3 top-3 h-6 w-6 rounded-full border-2 bg-white/90 shadow ${
                selected ? "border-amber-500 bg-amber-500" : "border-amber-300"
              }`}
            />
          )}
          {sourceDomain && (
            <div className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
              {sourceDomain}
            </div>
          )}
          {canHover && (
            <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-amber-950/70 via-amber-950/10 to-transparent opacity-0 transition duration-200 group-hover:opacity-100">
              <div className="pointer-events-auto w-full origin-bottom scale-95 p-4 transition duration-200 group-hover:scale-100">
                <p className="line-clamp-1 text-sm text-amber-50">{fallbackDescription}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={onOpen}>
                    Open
                  </Button>
                  <Button size="sm" variant="secondary" onClick={onCook}>
                    Cook
                  </Button>
                  <Button size="sm" variant="secondary" onClick={onAddToList}>
                    Add to list
                  </Button>
                  {(onEdit || onDelete) && (
                    <details className="relative">
                      <summary
                        onClick={(event) => event.stopPropagation()}
                        className="cursor-pointer list-none rounded-full border border-white/30 px-3 py-1 text-xs font-semibold text-white"
                      >
                        ⋯
                      </summary>
                      <div className="absolute right-0 z-10 mt-2 w-32 rounded-2xl border border-amber-100 bg-white p-2 text-xs text-amber-900 shadow-lg">
                        {onEdit && (
                          <button
                            type="button"
                            className="block w-full rounded px-2 py-1 text-left hover:bg-amber-50"
                            onClick={(event) => {
                              event.stopPropagation();
                              onEdit();
                            }}
                          >
                            Edit
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            className="block w-full rounded px-2 py-1 text-left text-rose-700 hover:bg-rose-50"
                            onClick={(event) => {
                              event.stopPropagation();
                              onDelete();
                            }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          <h3 className="font-display text-xl text-amber-950">{title}</h3>
          <div className="flex flex-wrap gap-2">
            {timePills.map((pill) => (
              <span
                key={pill.label}
                className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs text-amber-800"
              >
                {pill.label} {pill.value}m
              </span>
            ))}
          </div>
          <p className="line-clamp-1 text-sm text-amber-700">{fallbackDescription}</p>
        </div>

        {!canHover && expanded && (
          <div className="border-t border-amber-100 px-4 pb-4">
            <p className="pt-3 text-sm text-amber-700">{fallbackDescription}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={onOpen}>
                Open
              </Button>
              <Button size="sm" variant="secondary" onClick={onCook}>
                Cook
              </Button>
              <Button size="sm" variant="secondary" onClick={onEdit}>
                Edit
              </Button>
              <Button size="sm" variant="secondary" onClick={onAddToList}>
                Add to list
              </Button>
              <Button size="sm" variant="destructive" onClick={onDelete}>
                Delete
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
