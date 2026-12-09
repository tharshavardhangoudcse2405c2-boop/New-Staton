import React from 'react';
import { SimulationState } from '../engine/types';

interface ControlRoomVDUProps {
  state: SimulationState;
  onSelectSignal: (signalId: string) => void;
  onSelectTrain: (trainId: string) => void;
}

export const ControlRoomVDU: React.FC<ControlRoomVDUProps> = ({
  state,
  onSelectSignal,
  onSelectTrain,
}) => {
  const lockedRoutesCount = state.proposals.filter((p) => p.status === 'ACCEPTED').length;
  const occupiedCount = state.segments.filter((s) => Boolean(s.occupiedByTrainId)).length;
  const faultedCount =
    state.signals.filter((s) => s.greenAspectFault).length +
    state.points.filter((p) => p.faulted).length;

  return (
    <div className="w-full h-full min-h-[340px] bg-[#070B11] flex flex-col justify-between select-none">
      {/* VDU Header Strip */}
      <div className="px-4 py-2 border-b border-slate-800/90 bg-[#0B111A] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-mono font-semibold text-amber-400">
            VDU PANEL · {state.station.code}
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-300">Route Relay & Electronic Interlocking Schematic</span>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-mono text-slate-400 tabular-nums">
          <span>Tracks Occupied: {occupiedCount}</span>
          <span>Points Locked: {state.points.filter((p) => p.locked).length}</span>
          <span>Active Faults: {faultedCount}</span>
        </div>
      </div>

      {/* Main VDU Track Diagram */}
      <div className="flex-1 relative overflow-hidden p-2">
        <svg
          viewBox="0 0 1200 560"
          className="w-full h-full"
          role="img"
          aria-label="Station Master Control Room Interlocking Track Diagram"
        >
          {/* VDU Grid Matrix */}
          <defs>
            <pattern id="vduGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#1E293B"
                strokeOpacity="0.45"
                strokeWidth="0.8"
              />
            </pattern>
          </defs>
          <rect width="1200" height="560" fill="#070B11" />
          <rect width="1200" height="560" fill="url(#vduGrid)" />

          {/* Platform Boxes in VDU */}
          {state.platforms.map((pf) => (
            <g key={pf.number}>
              <rect
                x={pf.x1}
                y={pf.y - 11}
                width={pf.x2 - pf.x1}
                height={22}
                rx={3}
                fill="#0F172A"
                stroke={pf.occupiedByTrainId ? '#EF4444' : '#334155'}
                strokeWidth={1.2}
              />
              <text
                x={pf.x1 + 10}
                y={pf.y + 4}
                fill="#94A3B8"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {pf.label}
              </text>
            </g>
          ))}

          {/* Track Circuit Lines */}
          {state.segments.map((seg) => {
            const strokeColor = seg.occupiedByTrainId
              ? '#EF4444'
              : seg.lockedByRouteId
              ? '#10B981'
              : seg.proposedByRouteId
              ? '#F59E0B'
              : '#475569';

            const midX = (seg.x1 + seg.x2) / 2;
            const midY = (seg.y1 + seg.y2) / 2;

            return (
              <g key={seg.id}>
                <line
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke={strokeColor}
                  strokeWidth={seg.occupiedByTrainId || seg.lockedByRouteId ? 6 : 4}
                  strokeDasharray={seg.proposedByRouteId && !seg.lockedByRouteId ? '10 6' : undefined}
                  strokeLinecap="round"
                />
                {/* Track Circuit ID subtle label */}
                <text
                  x={midX}
                  y={midY - 8}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {seg.id.replace('_SEG', '')}
                </text>
              </g>
            );
          })}

          {/* Point Machine Indicators (N / R / Lock) */}
          {state.points.map((pt) => {
            const fill = pt.faulted
              ? '#DC2626'
              : pt.locked
              ? '#059669'
              : pt.position === 'REVERSE'
              ? '#D97706'
              : '#1E293B';
            return (
              <g key={pt.id}>
                <rect
                  x={pt.x - 16}
                  y={pt.y - 10}
                  width={32}
                  height={20}
                  rx={3}
                  fill={fill}
                  stroke="#94A3B8"
                  strokeWidth={1}
                />
                <text
                  x={pt.x}
                  y={pt.y + 3.5}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {pt.position === 'NORMAL' ? 'N' : 'R'}
                  {pt.locked ? '·L' : ''}
                </text>
                <text
                  x={pt.x}
                  y={pt.y + 21}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="8"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.id}
                </text>
              </g>
            );
          })}

          {/* Train Berth Describers */}
          {state.trains.map((tr) => {
            const isSelected = tr.id === state.selectedTrainId;
            return (
              <g
                key={tr.id}
                onClick={() => onSelectTrain(tr.id)}
                className="cursor-pointer"
              >
                <rect
                  x={tr.x - 42}
                  y={tr.y - 13}
                  width={84}
                  height={26}
                  rx={4}
                  fill={isSelected ? '#F59E0B' : '#991B1B'}
                  stroke={isSelected ? '#FEF3C7' : '#FCA5A5'}
                  strokeWidth={isSelected ? 2 : 1.2}
                />
                <text
                  x={tr.x}
                  y={tr.y - 1}
                  textAnchor="middle"
                  fill={isSelected ? '#0B111A' : '#FFFFFF'}
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {tr.number} {tr.direction}
                </text>
                <text
                  x={tr.x}
                  y={tr.y + 10}
                  textAnchor="middle"
                  fill={isSelected ? '#1E293B' : '#FECACA'}
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {Math.round(tr.currentSpeedKmh)} km/h
                </text>
              </g>
            );
          })}

          {/* Clickable Signal Repeaters */}
          {state.signals.map((sig) => {
            const isSelected = sig.id === state.selectedSignalId;
            const aspectColor =
              sig.aspect === 'GREEN'
                ? '#22C55E'
                : sig.aspect === 'YELLOW'
                ? '#FACC15'
                : '#EF4444';

            return (
              <g
                key={sig.id}
                onClick={() => onSelectSignal(sig.id)}
                className="cursor-pointer"
              >
                {/* Invisible touch hit area */}
                <circle cx={sig.x} cy={sig.y} r={24} fill="transparent" />
                {isSelected && (
                  <circle
                    cx={sig.x}
                    cy={sig.y}
                    r={18}
                    fill="#F59E0B"
                    fillOpacity="0.2"
                    stroke="#F59E0B"
                    strokeWidth={2}
                  />
                )}
                <circle
                  cx={sig.x}
                  cy={sig.y}
                  r={10}
                  fill="#0B111A"
                  stroke={isSelected ? '#F59E0B' : '#CBD5E1'}
                  strokeWidth={1.6}
                />
                <circle cx={sig.x} cy={sig.y} r={5.5} fill={aspectColor} />
                <text
                  x={sig.x}
                  y={sig.y + 21}
                  textAnchor="middle"
                  fill={sig.greenAspectFault ? '#FCA5A5' : isSelected ? '#FDE68A' : '#E2E8F0'}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {sig.id.split('_')[0]}
                  {sig.greenAspectFault ? ' FLT' : ''}
                </text>
              </g>
            );
          })}

          {/* Corridor Direction Labels */}
          <text x={24} y={32} fill="#94A3B8" fontSize="11" fontFamily="JetBrains Mono, monospace">
            UP ENTRY ◀ {state.station.upCorridor}
          </text>
          <text
            x={1176}
            y={32}
            textAnchor="end"
            fill="#94A3B8"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
          >
            {state.station.downCorridor} ▶ DN ENTRY
          </text>
        </svg>
      </div>

      {/* Bottom VDU Status Legend */}
      <div className="px-4 py-2 border-t border-slate-800/90 bg-[#0B111A] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-1 bg-slate-600 rounded" />
            Track Clear
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-1 bg-amber-500 rounded" />
            AI Proposed Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-1 bg-emerald-500 rounded" />
            Interlocked Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-1 bg-red-500 rounded" />
            Axle Counter Occupied
          </span>
        </div>
        <span className="font-mono tabular-nums">
          Locked Routes: {lockedRoutesCount} · Click signal repeaters to control aspects
        </span>
      </div>
    </div>
  );
};
