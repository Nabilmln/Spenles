"use client";

import { Check } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { cn } from "@/lib/utils";
import {
  CATEGORY_ICON_LABELS,
  CATEGORY_ICON_LIBRARY,
  CATEGORY_ICON_NAMES,
} from "@/modules/categories/constants/category-icons";

export function PayplanIconSheet({
  open,
  onClose,
  selectedIcon,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  selectedIcon: string;
  onSelect: (icon: string) => void;
}) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Saving icon"
      ariaLabel="Choose saving icon"
      zIndex="z-[85]"
    >
      <div className="grid max-h-[60vh] grid-cols-3 gap-[.5rem] overflow-y-auto">
        {CATEGORY_ICON_NAMES.map((iconName) => {
          const Icon = CATEGORY_ICON_LIBRARY[iconName];
          const selected = iconName === selectedIcon;
          const label =
            CATEGORY_ICON_LABELS[iconName]?.replace(" icon", "") ?? iconName;
          return (
            <button
              key={iconName}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                onSelect(iconName);
                onClose();
              }}
              className={cn(
                "flex min-h-[3rem] cursor-pointer items-center gap-[.5rem] rounded-[1.12rem] border px-[.65rem] py-[.55rem] text-left text-[.8rem] font-medium text-foreground transition-colors",
                selected
                  ? "border-primary-600 bg-primary-50 text-primary-700"
                  : "border-border bg-surface hover:bg-surface-subtle",
              )}
            >
              <Icon size={17} aria-hidden="true" className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {selected ? (
                <Check size={14} aria-hidden="true" className="shrink-0" />
              ) : null}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}
