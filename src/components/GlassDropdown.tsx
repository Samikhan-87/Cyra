import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';

export interface GlassDropdownOption<T extends string = string> {
  value: T;
  label: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  accent?: 'default' | 'purple' | 'emerald' | 'amber' | 'red';
}

interface GlassDropdownProps<T extends string = string> {
  options: GlassDropdownOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  placeholder?: string;
  icon?: React.ReactNode;
  compact?: boolean;
  align?: 'left' | 'right';
  menuWidthClass?: string;
  triggerClassName?: string;
}

const BADGE_CLASSES: Record<NonNullable<GlassDropdownOption['accent']>, string> = {
  default: 'bg-white/[0.08] border-white/[0.14] text-zinc-200',
  purple: 'bg-[#8B7CFF]/30 border-[#A79BFF]/40 text-white',
  emerald: 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200',
  amber: 'bg-amber-500/20 border-amber-400/35 text-amber-200',
  red: 'bg-red-500/20 border-red-400/35 text-red-200',
};

export function GlassDropdown<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = 'Select option...',
  icon,
  compact = false,
  align = 'right',
  menuWidthClass = 'w-80',
  triggerClassName = '',
}: GlassDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    placement: 'bottom' | 'top';
  }>({ top: 0, left: 0, minWidth: 220, placement: 'bottom' });

  const selected = options.find((o) => o.value === value) ?? null;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuEl = menuRef.current;
    const measuredWidth = menuEl?.offsetWidth || (compact ? 180 : 320);
    const measuredHeight = menuEl?.offsetHeight || 280;

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const placement: 'bottom' | 'top' =
      spaceBelow < Math.min(240, measuredHeight + 16) && spaceAbove > spaceBelow
        ? 'top'
        : 'bottom';

    const top =
      placement === 'bottom'
        ? rect.bottom + 8
        : Math.max(12, rect.top - measuredHeight - 8);

    const rawLeft = align === 'left' ? rect.left : rect.right - measuredWidth;
    const maxLeft = Math.max(12, window.innerWidth - measuredWidth - 12);
    const left = Math.min(Math.max(12, rawLeft), maxLeft);

    setCoords({
      top,
      left,
      minWidth: Math.max(rect.width, compact ? 150 : 240),
      placement,
    });
  }, [align, compact]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, updatePosition, options.length]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleResize = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, updatePosition]);

  const activeIcon = selected?.icon ?? icon;
  const activeAccent = selected?.accent ?? 'purple';

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`rounded-full glass-dropdown-trigger flex items-center cursor-pointer text-left ${
          compact ? 'px-3 py-1.5 gap-2' : 'px-3 py-1.5 gap-3'
        } ${triggerClassName}`}
      >
        {!compact && activeIcon && (
          <span className="w-8 h-8 rounded-full bg-white/[0.07] border border-white/10 flex items-center justify-center text-[#D8D2FF] shrink-0">
            {activeIcon}
          </span>
        )}
        {compact && activeIcon && (
          <span className="text-[#D8D2FF] shrink-0 flex items-center">{activeIcon}</span>
        )}

        <span className="min-w-0 pr-0.5">
          <span className="flex items-center gap-2">
            <span
              className={`font-medium text-white truncate ${
                compact ? 'text-xs max-w-[140px]' : 'text-[13px] max-w-[190px]'
              }`}
            >
              {selected ? selected.label : placeholder}
            </span>
            {selected?.badge && (
              <span
                className={`border text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${BADGE_CLASSES[activeAccent]}`}
              >
                {selected.badge}
              </span>
            )}
          </span>
          {!compact && selected?.subtitle && (
            <span className="block text-[11px] text-[#9A9BB0] font-mono truncate max-w-[230px]">
              {selected.subtitle}
            </span>
          )}
        </span>

        <ChevronDown
          className={`text-[#9A9BB0] transition-transform duration-200 shrink-0 ${
            compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
          } ${open ? 'rotate-180 text-white' : ''}`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                initial={{
                  opacity: 0,
                  y: coords.placement === 'bottom' ? -6 : 6,
                  scale: 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: coords.placement === 'bottom' ? -6 : 6,
                  scale: 0.98,
                }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                role="listbox"
                aria-label={ariaLabel}
                style={{
                  position: 'fixed',
                  top: `${coords.top}px`,
                  left: `${coords.left}px`,
                  minWidth: `${coords.minWidth}px`,
                }}
                className={`${menuWidthClass} max-w-[calc(100vw-24px)] rounded-[24px] glass-dropdown-menu p-2.5 z-[90]`}
              >
                <div className="max-h-[340px] overflow-y-auto space-y-1 pr-0.5">
                  {options.map((option) => {
                    const isSelected = option.value === value;
                    const optAccent = option.accent ?? 'default';
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        disabled={option.disabled}
                        aria-selected={isSelected}
                        onClick={() => {
                          if (option.disabled) return;
                          onChange(option.value);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full text-[13px] transition-all border border-transparent text-left ${
                          option.disabled
                            ? 'opacity-45 cursor-not-allowed text-zinc-500'
                            : isSelected
                              ? 'glass-dropdown-item-active text-white font-medium cursor-pointer'
                              : 'text-zinc-300 hover:text-white hover:bg-white/[0.09] hover:border-white/[0.15] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {(option.icon ?? icon) && (
                            <span
                              className={`shrink-0 ${
                                isSelected ? 'text-[#D8D2FF]' : 'text-[#9A9BB0]'
                              }`}
                            >
                              {option.icon ?? icon}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block truncate">{option.label}</span>
                            {option.subtitle && (
                              <span className="block text-[10.5px] font-mono text-[#8E90A2] truncate">
                                {option.subtitle}
                              </span>
                            )}
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5 shrink-0">
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5 text-[#D8D2FF]" />
                          ) : option.badge ? (
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                                optAccent === 'default'
                                  ? 'border-white/[0.08] bg-white/[0.03] text-[#9A9BB0]'
                                  : BADGE_CLASSES[optAccent]
                              }`}
                            >
                              {option.badge}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
