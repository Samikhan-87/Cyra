import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface CyraPreloaderProps {
  triggerKey?: string | number;
  phaseLabel?: string;
  durationMs?: number;
}

function GlassCubeBody({ isReflection = false }: { isReflection?: boolean }) {
  return (
    <div className="cyra-3d-scene">
      <div className="relative flex items-center justify-center w-44 h-44">
        {!isReflection && (
          <div className="cyra-3d-orbit">
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white shadow-[0_0_12px_3px_rgba(255,255,255,0.85)]" />
          </div>
        )}

        <div className="cyra-3d-cube">
          {/* Glowing inner crystal core */}
          <div
            aria-hidden="true"
            className="absolute inset-5 rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(216, 210, 255, 0.55) 0%, rgba(139, 124, 255, 0.25) 55%, transparent 80%)',
              filter: 'blur(6px)',
              transform: 'translateZ(0)',
            }}
          />

          <div className="cyra-3d-face cyra-face-front">
            <img
              src="/cyra-logo.png"
              alt={isReflection ? '' : 'CYRA'}
              className="w-9 h-9 object-contain opacity-95 drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)]"
            />
          </div>
          <div className="cyra-3d-face cyra-face-back">
            <img
              src="/cyra-logo.png"
              alt=""
              className="w-9 h-9 object-contain opacity-90 drop-shadow-[0_2px_10px_rgba(255,255,255,0.3)]"
            />
          </div>
          <div className="cyra-3d-face cyra-face-right">
            <img
              src="/cyra-logo.png"
              alt=""
              className="w-9 h-9 object-contain opacity-90 drop-shadow-[0_2px_10px_rgba(255,255,255,0.3)]"
            />
          </div>
          <div className="cyra-3d-face cyra-face-left">
            <img
              src="/cyra-logo.png"
              alt=""
              className="w-9 h-9 object-contain opacity-90 drop-shadow-[0_2px_10px_rgba(255,255,255,0.3)]"
            />
          </div>
          <div className="cyra-3d-face cyra-face-top">
            <div className="w-5 h-5 rounded-full border border-white/30 bg-white/10" />
          </div>
          <div className="cyra-3d-face cyra-face-bottom">
            <div className="w-6 h-6 rounded-full bg-[#A79BFF]/25 blur-[2px]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function CyraPreloader({
  triggerKey = 0,
  phaseLabel = 'COMPILER STUDIO',
  durationMs = 2400,
}: CyraPreloaderProps) {
  const [visible, setVisible] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setVisible(true);
    setProgress(0);

    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / Math.max(200, durationMs - 140));
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const nextPct = Math.min(100, Math.round(eased * 100));
      setProgress((prev) => (prev === nextPct ? prev : nextPct));
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    const timer = setTimeout(() => {
      setVisible(false);
    }, durationMs);

    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(rafId);
    };
  }, [triggerKey, durationMs]);

  const barDurationSec = Math.max(0.45, (durationMs - 180) / 1000);

  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.div
          key={`cyra-preloader-${triggerKey}`}
          initial={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.025 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#07070B] overflow-hidden select-none"
        >
          {/* Ambient studio radial purple atmosphere */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[560px] h-[560px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(139, 124, 255, 0.2) 0%, rgba(88, 76, 168, 0.08) 46%, transparent 72%)',
              filter: 'blur(42px)',
            }}
          />

          <div className="relative flex flex-col items-center">
            {/* Floating 3D Obsidian-Glass Cube + Orbital Ring */}
            <motion.div
              initial={{ opacity: 0, scale: 0.86, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10"
            >
              <GlassCubeBody />
            </motion.div>

            {/* Glossy Reflective Floor Pool + Mirrored Live 3D Cube Reflection */}
            <div className="relative w-72 flex flex-col items-center -mt-3">
              {/* Reflective surface horizon line */}
              <div
                aria-hidden="true"
                className="w-64 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />
              {/* Specular light pool on glossy floor */}
              <div
                aria-hidden="true"
                className="cyra-floor-pool absolute -top-3 w-48 h-8 rounded-full pointer-events-none"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(216, 210, 255, 0.36) 0%, rgba(139, 124, 255, 0.14) 55%, transparent 78%)',
                  filter: 'blur(9px)',
                }}
              />
              {/* Mirrored 3D reflection */}
              <div
                aria-hidden="true"
                className="cyra-floor-reflection h-16 overflow-hidden flex items-start justify-center"
              >
                <div className="-mt-6">
                  <GlassCubeBody isReflection />
                </div>
              </div>
            </div>

            {/* Metallic Specular-Sweeping DM Sans Brand Wordmark */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1, ease: 'easeOut' }}
              className="mt-2 text-2xl sm:text-[28px] font-bold tracking-[0.52em] pl-[0.52em] cyra-sheen-text"
            >
              CYRA
            </motion.div>

            {/* Active Phase Label + Live Percentage in DM Sans */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.16 }}
              className="mt-2 flex items-center gap-2.5 text-xs font-medium tracking-[0.18em] uppercase text-zinc-400 text-center px-4"
            >
              <span>{phaseLabel}</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-200 font-semibold tabular-nums">{progress}%</span>
            </motion.div>

            {/* Center-Outward Light-Reflection Horizon Line */}
            <div className="mt-5 relative w-48 h-[1.5px] rounded-full bg-white/[0.08] overflow-hidden">
              <motion.div
                key={`horizon-${triggerKey}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: barDurationSec, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: 'center center' }}
                className="h-full w-full rounded-full bg-gradient-to-r from-transparent via-white to-[#A79BFF] shadow-[0_0_12px_rgba(255,255,255,0.65)]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
