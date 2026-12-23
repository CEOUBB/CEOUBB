"use client";
// beui.dev/components/blocks/expandable-action-bar

import {
  type FocusEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useIsMobileApp } from "@/lib/mobile-bridge";
import { useDismiss } from "@/lib/hooks/use-dismiss";
import { useHoverGesture } from "@/lib/hooks/use-hover-gesture";
import { useTapGesture } from "@/lib/hooks/use-tap-gesture";

export type ExpandableActionBarSize = "sm" | "md";

export type ExpandableActionBarItem = {
  id: string;
  label: ReactNode;
  icon: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  badge?: ReactNode;
  shortcut?: ReactNode;
};

export type ExpandableActionBarClassNames = {
  root?: string;
  track?: string;
  item?: string;
  activeItem?: string;
  icon?: string;
  label?: string;
  badge?: string;
  shortcut?: string;
};

export interface ExpandableActionBarProps {
  items: ExpandableActionBarItem[];
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  activeId?: string;
  onAction?: (item: ExpandableActionBarItem) => void;
  size?: ExpandableActionBarSize;
  /**
   * Expand when a pointer that hovers rests on the bar. Default true.
   */
  expandOnHover?: boolean;
  expandOnFocus?: boolean;
  collapseDelay?: number;
  className?: string;
  classNames?: ExpandableActionBarClassNames;
  renderItem?: (
    item: ExpandableActionBarItem,
    state: { expanded: boolean; active: boolean }
  ) => ReactNode;
}

const SIZE_CLASS: Record<ExpandableActionBarSize, string> = {
  sm: "min-h-9 gap-1 p-1 text-xs",
  md: "min-h-11 gap-1.5 p-1.5 text-sm",
};

const ITEM_SIZE_CLASS: Record<ExpandableActionBarSize, string> = {
  sm: "h-7 min-w-7 px-1.5",
  md: "h-8 min-w-8 px-2.5",
};

const ICON_SIZE_CLASS: Record<ExpandableActionBarSize, string> = {
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
};

function useControllableExpanded({
  expanded,
  defaultExpanded,
  onExpandedChange,
}: {
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded ?? false);
  const isControlled = expanded !== undefined;
  const value = expanded ?? internalExpanded;

  const setValue = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalExpanded(next);
      onExpandedChange?.(next);
    },
    [isControlled, onExpandedChange]
  );

  return [value, setValue] as const;
}

export function ExpandableActionBar({
  items,
  expanded,
  defaultExpanded = false,
  onExpandedChange,
  activeId,
  onAction,
  size = "md",
  expandOnHover = true,
  expandOnFocus = true,
  collapseDelay = 90,
  className = "",
  classNames,
  renderItem,
}: ExpandableActionBarProps) {
  const compact = useIsMobileApp();
  const [opened, setIsExpanded] = useControllableExpanded({
    expanded,
    defaultExpanded,
    onExpandedChange,
  });
  const isExpanded = compact || opened;
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [tapExpanded, setTapExpanded] = useState(false);
  const collapseTimer = useRef<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tap = useTapGesture<boolean>();
  const hover = useHoverGesture();

  const clearCollapseTimer = useCallback(() => {
    if (collapseTimer.current) window.clearTimeout(collapseTimer.current);
    collapseTimer.current = null;
  }, []);

  const open = useCallback(() => {
    clearCollapseTimer();
    setIsExpanded(true);
  }, [clearCollapseTimer, setIsExpanded]);

  const close = useCallback(() => {
    clearCollapseTimer();
    setIsExpanded(false);
    setHoveredId(null);
    setTapExpanded(false);
  }, [clearCollapseTimer, setIsExpanded]);

  useEffect(() => clearCollapseTimer, [clearCollapseTimer]);

  const isDismissActive = tapExpanded && isExpanded;

  useDismiss(isDismissActive, close, trackRef, {
    behavior: "consume",
  });

  const onRootPointerEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (hover.enter(event) && expandOnHover) open();
  };

  const onRootPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hover.leave(event)) return;
    setHoveredId(null);

    if (expandOnHover) {
      clearCollapseTimer();
      collapseTimer.current = window.setTimeout(close, collapseDelay);
    }
  };

  const onRootFocus = () => {
    if (expandOnFocus) open();
  };

  const onRootBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node) && expandOnFocus) {
      close();
    }
  };

  const activeItemId = activeId ?? items.find((item) => item.active)?.id;
  const highlightId = hoveredId ?? activeItemId;

  return (
    <div
      onPointerEnter={onRootPointerEnter}
      onPointerLeave={onRootPointerLeave}
      onFocus={onRootFocus}
      onBlur={onRootBlur}
      className={`inline-flex max-w-full ${compact ? "w-full" : ""} ${classNames?.root ?? ""} ${className}`.trim()}
    >
      <div
        ref={trackRef}
        className={`relative max-w-full overflow-hidden bg-(--surface-card) shadow-(--shadow-2) ${
          compact
            ? "flex w-full flex-wrap rounded-(--radius-xl) p-1.5"
            : `inline-flex items-center rounded-full ${SIZE_CLASS[size]}`
        } ${classNames?.track ?? ""}`.trim()}
      >
        {items.map((item) => {
          const isActive = item.active || activeId === item.id;
          const isHighlighted = highlightId === item.id;

          if (!item.onClick && !onAction) {
            return (
              <span
                key={item.id}
                className={`num inline-flex shrink-0 items-center gap-2 font-semibold whitespace-nowrap text-(--text-body) ${
                  compact ? "basis-full justify-center pt-1.5 pb-1 text-sm" : "px-3"
                }`}
              >
                {!compact && item.icon}
                {item.label}
              </span>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              aria-label={typeof item.label === "string" ? item.label : undefined}
              title={typeof item.label === "string" ? item.label : undefined}
              onPointerEnter={(event: ReactPointerEvent<HTMLButtonElement>) => {
                if (!hover.enter(event)) return;
                clearCollapseTimer();
                setHoveredId(item.id);
              }}
              onPointerDown={(event: ReactPointerEvent<HTMLButtonElement>) => {
                tap.start(event, isExpanded);
              }}
              onPointerCancel={tap.drop}
              onKeyDown={tap.drop}
              onClick={(event: MouseEvent<HTMLButtonElement>) => {
                if (event.detail > 0) event.currentTarget.blur();
                const gesture = tap.take();
                const firstTap =
                  gesture !== null &&
                  gesture.pointerType !== "mouse" &&
                  !gesture.state &&
                  !tapExpanded;
                if (firstTap && expandOnHover) {
                  setTapExpanded(true);
                  open();
                  setHoveredId(item.id);
                  return;
                }
                item.onClick?.();
                onAction?.(item);
              }}
              className={`relative isolate inline-flex items-center font-medium text-(--text-secondary) outline-none focus-visible:text-(--text-body) disabled:pointer-events-none disabled:opacity-40 ${
                isHighlighted ? "text-(--color-primary)" : ""
              } ${
                compact
                  ? "min-h-14 flex-1 flex-col justify-start gap-1 rounded-(--radius-md) px-0.5 py-2 text-[0.8125rem] leading-tight active:bg-(--fill-quiet)"
                  : `shrink-0 justify-center overflow-hidden rounded-full ${ITEM_SIZE_CLASS[size]}`
              } ${classNames?.item ?? ""} ${isActive ? (classNames?.activeItem ?? "") : ""}`.trim()}
            >
              {isHighlighted ? (
                <span className="absolute inset-0 -z-10 rounded-[inherit] bg-(--color-primary-wash)" />
              ) : null}

              {renderItem ? (
                renderItem(item, { expanded: isExpanded, active: isActive })
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className={`inline-flex shrink-0 items-center justify-center ${
                      ICON_SIZE_CLASS[size]
                    } ${classNames?.icon ?? ""}`.trim()}
                  >
                    {item.icon}
                  </span>

                  <span
                    aria-hidden={!isExpanded}
                    className={
                      compact
                        ? "text-center"
                        : `grid transition-[grid-template-columns,margin-inline-start,opacity] duration-220 ease-(--ease-out-quint) ${
                            isExpanded ? "ms-2 grid-cols-[1fr]" : "grid-cols-[0fr] opacity-0"
                          }`
                    }
                  >
                    <span
                      className={`${compact ? "" : "min-w-0 overflow-hidden whitespace-nowrap"} ${
                        classNames?.label ?? ""
                      }`.trim()}
                    >
                      {item.label}
                    </span>
                  </span>

                  {item.shortcut ? (
                    <span
                      aria-hidden={!isExpanded}
                      style={{ opacity: isExpanded ? 1 : 0 }}
                      className={`hidden overflow-hidden whitespace-nowrap text-[10px] text-(--text-faint) sm:inline-block font-mono ${
                        isExpanded ? "ml-1 max-w-[48px]" : "max-w-0"
                      } ${classNames?.shortcut ?? ""}`.trim()}
                    >
                      {item.shortcut}
                    </span>
                  ) : null}

                  {item.badge ? (
                    <span
                      className={`ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-(--color-primary) px-1.5 text-[10px] font-semibold leading-none text-white ${
                        !isExpanded ? "absolute right-0.5 top-0.5" : ""
                      } ${classNames?.badge ?? ""}`.trim()}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function useExpandableActionBar(items: ExpandableActionBarItem[]) {
  const [expanded, setExpanded] = useState(false);
  const [activeId, setActiveId] = useState(items[0]?.id);

  const activeItem = useMemo(() => items.find((item) => item.id === activeId), [activeId, items]);

  return useMemo(
    () => ({ expanded, setExpanded, activeId, setActiveId, activeItem }),
    [activeId, activeItem, expanded]
  );
}
