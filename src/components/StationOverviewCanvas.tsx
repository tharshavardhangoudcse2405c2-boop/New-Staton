import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { ActiveTrain, RailwaySignal, SimulationState } from '../engine/types';

interface StationOverviewCanvasProps {
  state: SimulationState;
  onSelectSignal: (signalId: string) => void;
  onSelectTrain: (trainId: string) => void;
}

const WORLD_W = 1200;
const WORLD_H = 560;

export const StationOverviewCanvas: React.FC<StationOverviewCanvasProps> = ({
  state,
  onSelectSignal,
  onSelectTrain,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  // Transform screen coordinates into 1200x560 world coordinates
  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    const baseScale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H);
    const effScale = baseScale * zoom;
    const offsetX = (rect.width - WORLD_W * effScale) / 2 + pan.x;
    const offsetY = (rect.height - WORLD_H * effScale) / 2 + pan.y;

    return {
      wx: (sx - offsetX) / effScale,
      wy: (sy - offsetY) / effScale,
    };
  };

  const handlePointerClick = (clientX: number, clientY: number) => {
    const { wx, wy } = screenToWorld(clientX, clientY);
    const cur = stateRef.current;

    // Prioritize clickable signals (generous 28px world hit radius)
    let bestSig: RailwaySignal | null = null;
    let bestSigDist = 30;
    for (const sig of cur.signals) {
      const d = Math.hypot(sig.x - wx, sig.y - wy);
      if (d < bestSigDist) {
        bestSigDist = d;
        bestSig = sig;
      }
    }
    if (bestSig) {
      onSelectSignal(bestSig.id);
      return;
    }

    // Check clickable trains
    let bestTrain: ActiveTrain | null = null;
    let bestTrainDist = 42;
    for (const tr of cur.trains) {
      const d = Math.hypot(tr.x - wx, tr.y - wy);
      if (d < bestTrainDist) {
        bestTrainDist = d;
        bestTrain = tr;
      }
    }
    if (bestTrain) {
      onSelectTrain(bestTrain.id);
    }
  };

  useEffect(() => {
    let rafId = 0;
    let animTick = 0;

    const render = () => {
      animTick += 0.04;
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w > 0 && h > 0) {
          if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
            canvas.width = Math.floor(w * dpr);
            canvas.height = Math.floor(h * dpr);
          }

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);

            // Ground yard background
            ctx.fillStyle = '#0D1520';
            ctx.fillRect(0, 0, w, h);

            const baseScale = Math.min(w / WORLD_W, h / WORLD_H);
            const effScale = baseScale * zoom;
            const offsetX = (w - WORLD_W * effScale) / 2 + pan.x;
            const offsetY = (h - WORLD_H * effScale) / 2 + pan.y;

            ctx.translate(offsetX, offsetY);
            ctx.scale(effScale, effScale);

            drawStationWorld(ctx, stateRef.current, animTick);

            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [zoom, pan]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[340px] bg-[#0D1520] overflow-hidden select-none touch-none"
      onPointerDown={(e) => {
        dragRef.current = {
          active: true,
          startX: e.clientX,
          startY: e.clientY,
          origX: pan.x,
          origY: pan.y,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.hypot(dx, dy) > 6) {
          dragRef.current.moved = true;
          setPan({
            x: dragRef.current.origX + dx,
            y: dragRef.current.origY + dy,
          });
        }
      }}
      onPointerUp={(e) => {
        const wasMoved = dragRef.current.moved;
        dragRef.current.active = false;
        if (!wasMoved) {
          handlePointerClick(e.clientX, e.clientY);
        }
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block cursor-pointer" />

      {/* Camera Overlay Controls (Top Right) */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-[#0B111A]/85 backdrop-blur border border-slate-700/80 rounded-lg p-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(1))))}
          aria-label="Zoom in station overview"
          className="p-2 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(1))))}
          aria-label="Zoom out station overview"
          className="p-2 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          aria-label="Reset camera view"
          className="p-2 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Interactive Legend Bar (Bottom Left) */}
      <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-300 bg-[#0B111A]/85 backdrop-blur border border-slate-800 rounded-lg px-3 py-1.5 pointer-events-none">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1 bg-amber-400 rounded-full" />
          AI Proposed Route
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1 bg-emerald-400 rounded-full" />
          Locked Route
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1 bg-red-500 rounded-full" />
          Occupied Track
        </span>
        <span className="hidden sm:inline text-slate-400">
          · Click any signal or train to inspect & control
        </span>
      </div>
    </div>
  );
};

function drawStationWorld(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  animTick: number
) {
  // 1. Subtle terrain & ballast bed texture across yard
  const bgGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  bgGrad.addColorStop(0, '#131D2A');
  bgGrad.addColorStop(0.5, '#182230');
  bgGrad.addColorStop(1, '#111A26');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Crushed stone yard ballast band
  ctx.fillStyle = '#1E2734';
  ctx.fillRect(10, 52, WORLD_W - 20, WORLD_H - 104);

  // 2. Main Station Building (Top Left-Center elevated diorama roof)
  ctx.save();
  ctx.fillStyle = '#7C2D12'; // Indian railway heritage terracotta roof
  ctx.strokeStyle = '#9A3412';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(455, 8, 290, 38, 4);
  ctx.fill();
  ctx.stroke();

  // Iconic Indian Railway Yellow Station Nameboard
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(485, 13, 230, 28, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 11px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.station.hindiName} · ${state.station.code}`, 600, 26);
  ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(state.station.name.toUpperCase(), 600, 37);
  ctx.restore();

  // 3. Draw Platforms (with elevated 2.5D bevel, yellow tactile safety line, & shelters)
  for (const pf of state.platforms) {
    const pfH = 26;
    const py = pf.y - pfH / 2;

    // Concrete platform body + slight drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(pf.x1 + 3, py + 4, pf.x2 - pf.x1, pfH);

    ctx.fillStyle = pf.occupiedByTrainId ? '#475569' : '#334155';
    ctx.fillRect(pf.x1, py, pf.x2 - pf.x1, pfH);

    // Tactile yellow platform edge line
    ctx.fillStyle = '#EAB308';
    const edgeY = pf.side === 'BOTTOM' ? py : py + pfH - 2.5;
    ctx.fillRect(pf.x1, edgeY, pf.x2 - pf.x1, 2.5);

    // Platform roof canopy segments
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(pf.x1 + 55, py + 4, 110, pfH - 8);
    ctx.fillRect(pf.x1 + 215, py + 4, 110, pfH - 8);

    // Platform label
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(pf.label, pf.x1 + 8, py + 16);
  }

  // 4. Draw Track Sleepers & Steel Rails + Route/Occupancy Highlights
  for (const seg of state.segments) {
    drawTrackSegment(ctx, seg, animTick);
  }

  // 5. Foot Overbridge (FOB) spanning all platforms cleanly at x=600
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.fillRect(588, 50, 24, WORLD_H - 100);
  ctx.strokeRect(588, 50, 24, WORLD_H - 100);
  ctx.restore();

  // 6. OHE Overhead Electrification Gantries (masts at intervals)
  if (state.station.electrified) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.2;
    [220, 420, 780, 980].forEach((mx) => {
      ctx.beginPath();
      ctx.moveTo(mx, 60);
      ctx.lineTo(mx, WORLD_H - 60);
      ctx.stroke();
    });
  }

  // 7. Point Switches (with Normal/Reverse & Lock indicators)
  for (const pt of state.points) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = pt.faulted
      ? '#EF4444'
      : pt.locked
      ? '#10B981'
      : pt.position === 'REVERSE'
      ? '#F59E0B'
      : '#475569';
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pt.position === 'NORMAL' ? 'N' : 'R', pt.x, pt.y - 11);
    ctx.restore();
  }

  // 8. Trains (rendered with loco + coaches along angleRad)
  for (const train of state.trains) {
    const isSelected = train.id === state.selectedTrainId;
    drawIndianTrain(ctx, train, isSelected);
  }

  // 9. Colour-Light Indian Railway Signals
  for (const sig of state.signals) {
    const isSelected = sig.id === state.selectedSignalId;
    drawRailwaySignal(ctx, sig, isSelected, animTick);
  }

  // 10. Corridor Direction Markers (Left & Right)
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`◀ WEST / ${state.station.upCorridor.split('/')[0].trim()}`, 22, 34);
  ctx.textAlign = 'right';
  ctx.fillText(`${state.station.downCorridor.split('/')[0].trim()} / EAST ▶`, WORLD_W - 22, 34);

  // 11. Weather Visual Atmosphere
  if (state.weather === 'MONSOON_RAIN') {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 95; i++) {
      const rx = ((i * 137 + animTick * 240) % (WORLD_W + 80)) - 40;
      const ry = ((i * 97 + animTick * 380) % (WORLD_H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 10, ry + 18);
      ctx.stroke();
    }
    ctx.restore();
  } else if (state.weather === 'WINTER_FOG') {
    ctx.save();
    const fogGrad = ctx.createRadialGradient(600, 280, 120, 600, 280, 650);
    fogGrad.addColorStop(0, 'rgba(203, 213, 225, 0.08)');
    fogGrad.addColorStop(1, 'rgba(203, 213, 225, 0.34)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.restore();
  }
}

function drawTrackSegment(
  ctx: CanvasRenderingContext2D,
  seg: SimulationState['segments'][number],
  animTick: number
) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(seg.x1, seg.y1);
  ctx.rotate(angle);

  // Ballast bed shadow
  ctx.strokeStyle = '#263142';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();

  // Concrete sleepers
  ctx.fillStyle = '#3B485B';
  for (let s = 4; s < len - 4; s += 10) {
    ctx.fillRect(s, -6, 3, 12);
  }

  // Twin steel rails
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -3.2);
  ctx.lineTo(len, -3.2);
  ctx.moveTo(0, 3.2);
  ctx.lineTo(len, 3.2);
  ctx.stroke();

  // Track State Glow Overlay
  if (seg.occupiedByTrainId) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  } else if (seg.lockedByRouteId) {
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  } else if (seg.proposedByRouteId) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.92)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -animTick * 22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawIndianTrain(
  ctx: CanvasRenderingContext2D,
  train: ActiveTrain,
  isSelected: boolean
) {
  ctx.save();
  ctx.translate(train.x, train.y);
  ctx.rotate(train.angleRad);

  const isVandeBharat = train.category === 'VANDE_BHARAT';
  const isRajShatabdi =
    train.category === 'RAJDHANI' ||
    train.category === 'SHATABDI' ||
    train.category === 'SUPERFAST';
  const isFreight = train.category === 'FREIGHT';
  const isLocal = train.category === 'LOCAL_EMU';

  const coachCount = isFreight ? 5 : 4;
  const coachLen = 22;
  const gap = 2;

  // Selection ring
  if (isSelected) {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.strokeRect(-(coachCount * (coachLen + gap)) - 14, -12, (coachCount + 1) * (coachLen + gap) + 8, 24);
  }

  // Trailing Coaches (behind loco along -X in local coords)
  for (let i = 1; i <= coachCount; i++) {
    const cx = -i * (coachLen + gap) - 4;
    ctx.fillStyle = isVandeBharat
      ? '#F1F5F9'
      : isRajShatabdi
      ? '#DC2626'
      : isFreight
      ? i % 2 === 0
        ? '#78350F'
        : '#334155'
      : isLocal
      ? '#EAB308'
      : '#2563EB';
    ctx.beginPath();
    ctx.roundRect(cx, -6.5, coachLen, 13, 2);
    ctx.fill();

    // Coach stripe / windows
    ctx.fillStyle = isVandeBharat ? '#1E40AF' : isFreight ? '#1E293B' : '#E2E8F0';
    ctx.fillRect(cx + 2, -3.5, coachLen - 4, 3);
  }

  // Locomotive / Leading Driving Cab (centered near 0..+18)
  ctx.fillStyle = isVandeBharat
    ? '#F8FAFC'
    : isFreight
    ? '#15803D'
    : isLocal
    ? '#F59E0B'
    : '#DC2626';
  ctx.beginPath();
  if (isVandeBharat) {
    ctx.moveTo(-2, -7);
    ctx.lineTo(15, -7);
    ctx.lineTo(23, -2);
    ctx.lineTo(23, 2);
    ctx.lineTo(15, 7);
    ctx.lineTo(-2, 7);
    ctx.closePath();
  } else {
    ctx.roundRect(-2, -7, 24, 14, 2.5);
  }
  ctx.fill();

  // Loco accent stripe + windshield
  ctx.fillStyle = isVandeBharat ? '#EA580C' : '#F8FAFC';
  ctx.fillRect(2, -5.5, 14, 2.2);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(15, -4.5, 4, 9);

  // Twin Glowing Headlight Beam
  const beamGrad = ctx.createLinearGradient(22, 0, 72, 0);
  beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(22, -4);
  ctx.lineTo(72, -14);
  ctx.lineTo(72, 14);
  ctx.lineTo(22, 4);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // Unrotated crisp label above train
  ctx.save();
  const labelText = `${train.number} · ${Math.round(train.currentSpeedKmh)} km/h`;
  ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(labelText).width + 10;
  ctx.fillStyle = isSelected ? '#F59E0B' : 'rgba(11, 17, 26, 0.88)';
  ctx.strokeStyle = isSelected ? '#FEF3C7' : '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(train.x - tw / 2, train.y - 25, tw, 15, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSelected ? '#0B111A' : '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText(labelText, train.x, train.y - 14.5);
  ctx.restore();
}

function drawRailwaySignal(
  ctx: CanvasRenderingContext2D,
  sig: RailwaySignal,
  isSelected: boolean,
  animTick: number
) {
  ctx.save();

  if (isSelected) {
    const pulseR = 19 + Math.sin(animTick * 2) * 2;
    ctx.beginPath();
    ctx.arc(sig.x, sig.y, pulseR, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Signal post + 3-aspect hood
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = isSelected ? '#F59E0B' : '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(sig.x - 14, sig.y - 7, 28, 14, 7);
  ctx.fill();
  ctx.stroke();

  // 3 Signal Aspect Lenses (Red, Yellow, Green)
  const aspects: Array<{ key: 'RED' | 'YELLOW' | 'GREEN'; ox: number; color: string }> = [
    { key: 'RED', ox: -7.5, color: '#EF4444' },
    { key: 'YELLOW', ox: 0, color: '#FACC15' },
    { key: 'GREEN', ox: 7.5, color: '#22C55E' },
  ];

  aspects.forEach((l) => {
    const active = sig.aspect === l.key;
    ctx.beginPath();
    ctx.arc(sig.x + l.ox, sig.y, 3.3, 0, Math.PI * 2);
    ctx.fillStyle = active ? l.color : '#1E293B';
    ctx.fill();
    if (active) {
      ctx.shadowColor = l.color;
      ctx.shadowBlur = 9;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  });

  // Signal ID tag
  ctx.fillStyle = sig.greenAspectFault ? '#FCA5A5' : '#CBD5E1';
  ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const shortId = sig.id.split('_')[0];
  ctx.fillText(sig.greenAspectFault ? `${shortId}!` : shortId, sig.x, sig.y + 17);

  ctx.restore();
}
