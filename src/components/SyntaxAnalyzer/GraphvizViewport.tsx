import { useEffect, useRef, useState } from 'react';
import { instance } from '@viz-js/viz';
import { Download, Image as ImageIcon, Maximize2, Minus, Plus } from 'lucide-react';

interface GraphvizViewportProps {
  dot: string;
  fileNamePrefix: string;
  heightClass?: string;
  emptyMessage?: string;
  onSelectNodeId?: (nodeId: string) => void;
}

export function GraphvizViewport({
  dot,
  fileNamePrefix,
  heightClass = 'h-[440px]',
  emptyMessage = 'Run syntax analysis to generate diagram.',
  onSelectNodeId,
}: GraphvizViewportProps) {
  const [svg, setSvg] = useState('');
  const [renderErr, setRenderErr] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dot) {
      setSvg('');
      setRenderErr(null);
      return;
    }
    let cancelled = false;
    instance()
      .then((viz) => {
        if (cancelled) return;
        const out = viz.renderString(dot, { format: 'svg' });
        setSvg(out);
        setRenderErr(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setRenderErr(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [dot]);

  // Attach click handler to SVG <g class="node"> elements so clicking states inspects them
  useEffect(() => {
    const host = svgHostRef.current;
    if (!host || !svg || !onSelectNodeId) return;
    const nodes = host.querySelectorAll('g.node');
    const cleanups: (() => void)[] = [];
    nodes.forEach((g) => {
      const titleEl = g.querySelector('title');
      const nodeId = titleEl?.textContent?.trim();
      if (!nodeId || nodeId === '__start') return;
      (g as HTMLElement).style.cursor = 'pointer';
      const handler = (e: Event) => {
        e.stopPropagation();
        onSelectNodeId(nodeId);
      };
      g.addEventListener('click', handler);
      cleanups.push(() => g.removeEventListener('click', handler));
    });
    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [svg, onSelectNodeId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setZoom((z) => Math.min(3.5, Math.max(0.25, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [svg]);

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleExportSVG = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileNamePrefix}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPNG = () => {
    const host = svgHostRef.current;
    const svgEl = host?.querySelector('svg');
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const img = new Image();
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const scale = 2;
      const w = Math.max(400, img.naturalWidth || svgEl.clientWidth || 800);
      const h = Math.max(300, img.naturalHeight || svgEl.clientHeight || 500);
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0A0B10';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${fileNamePrefix}.png`;
          a.click();
          URL.revokeObjectURL(pngUrl);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="space-y-2.5">
      <div
        ref={containerRef}
        onMouseDown={(e) => {
          if (!svg) return;
          setIsPanning(true);
          panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onMouseMove={(e) => {
          if (!isPanning) return;
          setPan({
            x: e.clientX - panStartRef.current.x,
            y: e.clientY - panStartRef.current.y,
          });
        }}
        onMouseUp={() => setIsPanning(false)}
        onMouseLeave={() => setIsPanning(false)}
        className={`relative rounded-xl dfa-canvas-grid border border-white/[0.08] ${heightClass} flex items-center justify-center overflow-hidden select-none ${
          svg ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {svg && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#111118]/85 border border-white/10 backdrop-blur-md shadow-lg"
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.2).toFixed(2))))}
              title="Zoom Out"
              className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono text-zinc-300 min-w-[46px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.2).toFixed(2))))}
              title="Zoom In"
              className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Fit / Reset Zoom"
              className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {svg && (
          <div className="absolute bottom-3 left-3 z-10 text-[11px] font-mono text-[#7D7F94] bg-[#0A0B10]/85 px-2.5 py-1 rounded-lg border border-white/[0.06] pointer-events-none">
            Scroll to zoom · Drag to pan{onSelectNodeId ? ' · Click state to inspect' : ''}
          </div>
        )}

        {renderErr ? (
          <p className="text-xs font-mono text-red-400 p-4">{renderErr}</p>
        ) : !dot ? (
          <p className="text-[13px] text-[#7D7F94]">{emptyMessage}</p>
        ) : svg ? (
          <div
            ref={svgHostRef}
            className="dfa-svg-host w-full p-4"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: isPanning ? 'none' : 'transform 120ms ease-out',
            }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <p className="text-[13px] text-[#7D7F94]">Rendering Graphviz diagram...</p>
        )}
      </div>

      {svg && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleExportSVG}
            className="glass-btn-dark flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-zinc-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#A79BFF]" />
            <span>Export SVG</span>
          </button>
          <button
            type="button"
            onClick={handleExportPNG}
            className="glass-btn-dark flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-zinc-200 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
            <span>Export PNG</span>
          </button>
        </div>
      )}
    </div>
  );
}
