import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, ChevronDown, FileCode2 } from 'lucide-react';
import type { SampleProgram } from '../samples/samples';

interface SampleDropdownProps {
  samples: SampleProgram[];
  selectedId: string;
  onSelect: (sample: SampleProgram) => void;
}

export function SampleDropdown({ samples, selectedId, onSelect }: SampleDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = samples.find((s) => s.id === selectedId) ?? samples[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative z-30">
      {/* Pill Trigger */}
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select Sample Program"
        onClick={() => setOpen((prev) => !prev)}
        className="rounded-full glass-dropdown-trigger px-3 py-1.5 flex items-center gap-3 cursor-pointer text-left"
      >
        <span className="w-8 h-8 rounded-full bg-white/[0.07] border border-white/10 flex items-center justify-center text-[#D8D2FF] shrink-0">
          {selected.category === 'Error Demos' ? (
            <AlertTriangle className="w-4 h-4 text-amber-300" />
          ) : (
            <FileCode2 className="w-4 h-4" />
          )}
        </span>

        <span className="min-w-0 pr-1">
          <span className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-white truncate max-w-[170px]">
              {selected.title}
            </span>
            <span className="bg-[#8B7CFF]/30 border border-[#A79BFF]/40 text-white text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0">
              {selected.category}
            </span>
          </span>
          <span className="block text-[11px] text-[#9A9BB0] font-mono truncate">
            {selected.fileName}
          </span>
        </span>

        <ChevronDown
          className={`w-4 h-4 text-[#9A9BB0] transition-transform duration-200 shrink-0 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {/* Frosted Liquid Glass Menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            role="listbox"
            className="absolute right-0 mt-2.5 w-80 rounded-[24px] glass-dropdown-menu p-2.5 z-50"
          >
            <div className="max-h-[340px] overflow-y-auto space-y-1 pr-0.5">
              {samples.map((sample) => {
                const isSelected = sample.id === selected.id;
                const isErrorDemo = sample.category === 'Error Demos';
                return (
                  <button
                    key={sample.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(sample);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full text-[13.5px] transition-all cursor-pointer border border-transparent text-left ${
                      isSelected
                        ? 'glass-dropdown-item-active text-white font-medium'
                        : 'text-zinc-300 hover:text-white hover:bg-white/[0.09] hover:border-white/[0.15] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {isErrorDemo ? (
                        <AlertTriangle className="w-4 h-4 text-amber-300/90 shrink-0" />
                      ) : (
                        <FileCode2
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-[#D8D2FF]' : 'text-[#9A9BB0]'
                          }`}
                        />
                      )}
                      <span className="truncate">{sample.title}</span>
                    </span>

                    <span className="flex items-center gap-1.5 shrink-0">
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 text-[#D8D2FF]" />
                      ) : (
                        <span className="text-[10px] font-mono text-[#7D7F94]">
                          {sample.category}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
