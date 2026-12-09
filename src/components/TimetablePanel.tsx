import React from 'react';
import { Clock, Users } from 'lucide-react';
import { formatSimTime } from '../engine/safetyEngine';
import { SimulationState, TimetableStatus } from '../engine/types';

interface TimetablePanelProps {
  state: SimulationState;
  onSelectTrain: (trainId: string) => void;
}

function formatHHMM(sec: number): string {
  return formatSimTime(sec).slice(0, 5);
}

function getStatusDisplay(status: TimetableStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'ON_TIME':
      return { label: 'On Time', colorClass: 'text-emerald-400' };
    case 'APPROACHING':
      return { label: 'Approaching', colorClass: 'text-sky-400' };
    case 'ARRIVED':
      return { label: 'Arrived', colorClass: 'text-emerald-300' };
    case 'WAITING':
      return { label: 'Waiting', colorClass: 'text-amber-300' };
    case 'DELAYED':
      return { label: 'Delayed', colorClass: 'text-red-400' };
    case 'DEPARTED':
      return { label: 'Departed', colorClass: 'text-slate-400' };
    case 'DIVERTED':
      return { label: 'Diverted', colorClass: 'text-orange-400' };
    case 'CANCELLED':
      return { label: 'Cancelled', colorClass: 'text-red-500' };
  }
}

export const TimetablePanel: React.FC<TimetablePanelProps> = ({ state, onSelectTrain }) => {
  const hasVerifiedServices = state.timetable.some((t) => !t.isSimulatedService);

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#111827] flex flex-col h-full overflow-hidden">
      {/* Timetable Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-800 bg-[#0B111A] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="font-display font-semibold text-xs sm:text-sm text-white truncate">
            Station Working Timetable
          </h2>
        </div>
        <span
          className={`text-[10px] shrink-0 ${
            hasVerifiedServices ? 'text-emerald-400' : 'text-amber-300'
          }`}
        >
          {hasVerifiedServices
            ? `IR Route Data · ${state.servicesLastUpdatedDate ?? '2026-04-01'}`
            : 'Simulated Schedule'}
        </span>
      </div>

      {/* Timetable Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80 min-h-[200px]">
        {state.timetable.map((entry) => {
          const activeTrain = state.trains.find((t) => t.number === entry.trainNumber);
          const isSelected = Boolean(activeTrain && activeTrain.id === state.selectedTrainId);
          const statusInfo = getStatusDisplay(entry.status);

          return (
            <button
              key={entry.id}
              type="button"
              disabled={!activeTrain}
              onClick={() => activeTrain && onSelectTrain(activeTrain.id)}
              className={`w-full text-left px-3 py-2.5 transition-colors ${
                activeTrain ? 'cursor-pointer hover:bg-slate-800/50' : 'cursor-default opacity-85'
              } ${isSelected ? 'bg-amber-500/10' : ''}`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono font-bold text-amber-400 shrink-0">
                    {entry.trainNumber}
                  </span>
                  <span className="font-medium text-slate-100 truncate">{entry.trainName}</span>
                </div>
                <span className={`text-[11px] font-semibold shrink-0 ${statusInfo.colorClass}`}>
                  {statusInfo.label}
                </span>
              </div>

              <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                {entry.origin} → {entry.destination}
                {entry.requiresStop === false ? ' · Non-Stop Pass' : ''}
                {entry.isSimulatedService ? ' · Simulated Service' : ''}
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
                <span>
                  {formatHHMM(entry.scheduledArrivalSec)} → {formatHHMM(entry.scheduledDepartureSec)}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-300">
                    {entry.requiresStop === false
                      ? 'THROUGH'
                      : entry.platformNumber
                      ? `PF-${entry.platformNumber}`
                      : 'PF --'}
                  </span>
                  {entry.delayMinutes > 0 && (
                    <span className="text-red-400">+{entry.delayMinutes}m</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Platform Occupancy & Waiting Crowd Card */}
      <div className="border-t border-slate-800 bg-[#0B111A] p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-display font-semibold text-slate-200 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>Platforms & Crowd</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            {state.platforms.filter((p) => !p.occupiedByTrainId).length}/{state.platforms.length} Free
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5 max-h-[168px] overflow-y-auto pr-0.5">
          {state.platforms.map((pf) => {
            const occTrain = pf.occupiedByTrainId
              ? state.trains.find((t) => t.id === pf.occupiedByTrainId)
              : null;
            return (
              <div
                key={pf.number}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-slate-900/70 border border-slate-800/80 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-slate-200">
                    PF-{pf.number}
                  </span>{' '}
                  <span className={occTrain ? 'text-red-300 font-mono' : 'text-emerald-400'}>
                    {occTrain ? `· ${occTrain.number}` : '· Clear'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="w-12 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        pf.crowdLevel > 75
                          ? 'bg-red-400'
                          : pf.crowdLevel > 45
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${pf.crowdLevel}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums w-7 text-right">
                    {pf.crowdLevel}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
