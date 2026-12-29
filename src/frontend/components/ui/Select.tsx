"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/frontend/components/ui/Icon";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  options: readonly SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  size?: "compact" | "md";
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  menuClassName?: string;
  "aria-label"?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

/**
 * Reusable Select dropdown adapted from rc-ui/kit/Select & Menu (Option A),
 * styled with the Deep Burgundy (#5B0017 / #881237) & Neutral (#FFFFFF / #F5F5F5) palette.
 */
export function Select({
  options,
  value,
  onValueChange,
  placeholder = "Select...",
  size = "md",
  disabled = false,
  required = false,
  name,
  id,
  className = "",
  menuClassName = "",
  "aria-label": ariaLabel,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);
  const selectedIndex = options.findIndex((opt) => opt.value === value);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 34 + 12, 260);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    setCoords({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - 8),
      width: Math.max(rect.width, 160),
      openUpward,
    });
  };

  useEffect(() => {
    if (!open) return;

    updatePosition();
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleResize = () => setOpen(false);

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", handleResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSelect = (opt: SelectOption) => {
    if (opt.disabled) return;
    onValueChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const moveActive = (delta: number) => {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < options.length; i++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        setActiveIndex(next);
        break;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (e.key) {
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "ArrowDown":
        e.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        moveActive(-1);
        break;
      case "Home":
        e.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        e.preventDefault();
        setActiveIndex(Math.max(0, options.length - 1));
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (activeIndex >= 0 && options[activeIndex]) {
          handleSelect(options[activeIndex]);
        }
        break;
    }
  };

  const sizeClass = size === "compact" ? "h-8 px-2.5 text-xs" : "h-9 px-3 text-xs";

  return (
    <div className={`relative inline-block ${className}`.trim()}>
      {(name || required) && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          value={value}
          required={required}
          onChange={() => {}}
          className="sr-only"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full ${sizeClass} inline-flex items-center justify-between gap-2 rounded-lg border font-medium transition-colors duration-150 text-left ${
          disabled
            ? "bg-[#F5F5F5] border-[#E5E5E5] text-[#737373] opacity-60 cursor-not-allowed"
            : open
              ? "bg-white border-[#881237] ring-2 ring-[#5B0017]/15 text-[#171717] outline-none"
              : "bg-white border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15"
        }`}
      >
        <span className={`truncate ${selectedOption ? "text-[#171717]" : "text-[#737373]"}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <Icon
          name="chevron-down"
          size="xs"
          decorative
          className={`text-[#737373] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              minWidth: coords.width,
              maxWidth: "min(360px, calc(100vw - 16px))",
              transform: coords.openUpward ? "translateY(-100%)" : undefined,
              zIndex: 9999,
            }}
            className={`bg-white/95 backdrop-blur-md rounded-xl border border-[#E5E5E5] p-1 shadow-[0_8px_28px_rgba(0,0,0,0.12)] max-h-64 overflow-y-auto rc-menu-pop ${menuClassName}`.trim()}
          >
            {options.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-[#737373]">No options</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(opt)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors duration-100 ${
                      opt.disabled
                        ? "opacity-45 cursor-not-allowed text-[#737373]"
                        : isSelected
                          ? "bg-[#881237]/[0.08] text-[#5B0017] font-semibold"
                          : isHighlighted
                            ? "bg-[#F5F5F5] text-[#171717]"
                            : "text-[#171717] hover:bg-[#F5F5F5]"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Icon name="check" size="xs" decorative className="text-[#5B0017]" />
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
