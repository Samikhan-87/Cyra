import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface CyraPreloaderProps {
  triggerKey?: string | number;
  phaseLabel?: string;
  durationMs?: number;
}

export function CyraPreloader({
  triggerKey = 0,
  phaseLabel = 'COMPILER STUDIO',
  durationMs = 1150,
}: CyraPreloaderProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    const timer = setTimeout(() => {
      setVisible(false);
    }, durationMs);
    return () => clearTimeout(timer);
  }, [triggerKey, durationMs]);

  const barDurationSec = Math.max(0.32, (durationMs - 140) / 1000);

  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.div
          key={`cyra-preloader-${triggerKey}`}
          initial={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#08080C] overflow-hidden select-none"
        >
          {/* Ambient radial purple glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[460px] h-[460px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(139, 124, 255, 0.16) 0%, rgba(56, 189, 248, 0.05) 45%, transparent 72%)',
              filter: 'blur(24px)',
            }}
          />

          <div className="relative flex flex-col items-center">
            {/* Logo Reveal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.86 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex items-center justify-center"
            >
              <img
                src="/cyra-logo.png"
                alt="CYRA"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-[0_0_24px_rgba(167,155,255,0.4)]"
              />
            </motion.div>

            {/* Spaced Brand Wordmark */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08, ease: 'easeOut' }}
              className="mt-5 text-2xl sm:text-[26px] font-semibold text-white tracking-[0.55em] pl-[0.55em]"
            >
              CYRA
            </motion.div>

            {/* Active Phase / Studio Subtitle */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3, delay: 0.14 }}
              className="mt-2 text-[11px] font-mono uppercase tracking-[0.28em] text-[#8E90A2] text-center px-4"
            >
              {phaseLabel}
            </motion.div>

            {/* Sleek Thin Loading Bar */}
            <div className="mt-6 w-36 h-[2px] rounded-full bg-white/[0.08] overflow-hidden">
              <motion.div
                key={`bar-${triggerKey}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: barDurationSec, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: 'left center' }}
                className="h-full w-full rounded-full bg-gradient-to-r from-[#A79BFF] to-[#38BDF8]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
