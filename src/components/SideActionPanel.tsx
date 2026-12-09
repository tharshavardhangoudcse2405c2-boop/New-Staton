import React, { useState } from 'react';
import { CheckCircle2, Clock, Compass, ShieldAlert, TrainFront, XCircle } from 'lucide-react';
import { formatSimTime } from '../engine/safetyEngine';
import { ActiveTrain, RouteProposal, SimulationState } from '../engine/types';

interface SideActionPanelProps {
  state: SimulationState;
  rejectionExplanation: string | null;
  onAcceptRoute: (proposalId: string) => void;
  onRejectRoute: (proposalId: string) => void;
  onSelectTrain: (trainId: string) => void;
}

function formatShortHHMM(sec: number): string {
  return formatSimTime(sec).slice(0, 5);
}

function formatStatusLabel(status: ActiveTrain['status']): string {
  switch (status) {
    case 'APPROACHING':
      return 'Approaching Outer';
    case 'WAITING_ROUTE':
      return 'Awaiting Route Approval';
    case 'WAITING_SIGNAL':
      return 'Route Locked · Awaiting Signal';
    case 'ENTERING_STATION':
      return 'Entering Platform';
    case 'STOPPED_AT_PLATFORM':
      return 'Halted at Platform';
    case 'READY_FOR_DEPARTURE':
      return 'Ready for Departure';
    case 'DEPARTING':
      return 'Departing Section';
    case 'THROUGH_PASS':
      return 'Through Pass';
    default:
      return 'Cleared';
  }
}

export const SideActionPanel: React.FC<SideActionPanelProps> = ({
  state,
  rejectionExplanation,
  onAcceptRoute,
  onRejectRoute,
  onSelectTrain,
}) => {
  const [activeTab, setActiveTab] = useState<'ROUTES' | 'TRAINS' | 'EVENTS'>('ROUTES');

  const pendingProposals: RouteProposal[] = state.proposals.filter(
    (p) => p.status === 'PROPOSED'
  );
  const selectedTrain =
    state.trains.find((t) => t.id === state.selectedTrainId) ?? state.trains[0] ?? null;

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#111827] flex flex-col h-full overflow-hidden">
      {/* Segmented Panel Tabs */}
      <div className="p-2 border-b border-slate-800 bg-[#0B111A] grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('ROUTES')}
          className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'ROUTES'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          AI Routes ({pendingProposals.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('TRAINS')}
          className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'TRAINS'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Trains ({state.trains.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('EVENTS')}
          className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'EVENTS'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Log ({state.events.length})
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {activeTab === 'ROUTES' && (
          <>
            {rejectionExplanation && (
              <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-100 leading-relaxed">
                <div className="font-semibold text-amber-300 mb-1">
                  AI Route Re-Evaluation
                </div>
                {rejectionExplanation}
              </div>
            )}

            {pendingProposals.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-2 border border-dashed border-slate-800 rounded-lg">
                <Compass className="w-6 h-6 text-slate-500 mx-auto" />
                <div className="text-sm font-medium text-slate-300">
                  No Pending Route Proposals
                </div>
                <p className="text-xs text-slate-400">
                  AI automatically proposes routes when trains approach outer signals or request departure.
                </p>
              </div>
            ) : (
              pendingProposals.map((prop) => (
                <div
                  key={prop.id}
                  className="p-3.5 rounded-lg border border-amber-500/50 bg-[#0B111A] space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-amber-400">
                        Train {prop.trainNumber} · {prop.direction}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400">
                        {prop.purpose}
                      </span>
                    </div>
                    <div className="font-display font-semibold text-sm text-white mt-0.5">
                      {prop.trainName}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-slate-900/90 border border-slate-800 text-xs space-y-1">
                    <div className="font-medium text-emerald-300">{prop.summary}</div>
                    <div className="text-slate-400 leading-relaxed">{prop.aiReason}</div>
                  </div>

                  <div className="text-[11px] text-slate-400 flex items-start gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{prop.safetyNote}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onAcceptRoute(prop.id)}
                      className="py-2.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>ACCEPT ROUTE</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectRoute(prop.id)}
                      className="py-2.5 px-3 rounded-lg border border-red-500/50 bg-red-500/10 hover:bg-red-500/20 text-red-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>REJECT ROUTE</span>
                    </button>
                  </div>
                </div>
              ))
            )}

            {/* Quick Active Train Summary Card inside Routes tab so players always see current train info */}
            {selectedTrain && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="text-xs font-medium text-slate-400">
                  Selected Train Status
                </div>
                <TrainInfoCard train={selectedTrain} state={state} />
              </div>
            )}
          </>
        )}

        {activeTab === 'TRAINS' && (
          <div className="space-y-3">
            {state.trains.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No trains currently inside station limits. Next train approaching shortly.
              </div>
            ) : (
              state.trains.map((tr) => {
                const isSelected = tr.id === selectedTrain?.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onSelectTrain(tr.id)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-slate-800 bg-[#0B111A] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-amber-400">
                        {tr.number} · {tr.direction}
                      </span>
                      <span className="font-mono text-xs text-slate-200 tabular-nums">
                        {Math.round(tr.currentSpeedKmh)} km/h
                      </span>
                    </div>
                    <div className="font-medium text-sm text-white mt-0.5 truncate">
                      {tr.name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {formatStatusLabel(tr.status)}
                      {tr.assignedPlatform ? ` · PF-${tr.assignedPlatform}` : ''}
                    </div>
                  </button>
                );
              })
            )}

            {selectedTrain && (
              <div className="pt-2 border-t border-slate-800">
                <TrainInfoCard train={selectedTrain} state={state} />
              </div>
            )}
          </div>
        )}

        {activeTab === 'EVENTS' && (
          <div className="space-y-2">
            {state.events.map((ev) => (
              <div
                key={ev.id}
                className="p-2.5 rounded-lg border border-slate-800 bg-[#0B111A] text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-semibold ${
                      ev.severity === 'CRITICAL'
                        ? 'text-red-400'
                        : ev.severity === 'WARNING'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {ev.title}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                    {ev.simTimeStr}
                  </span>
                </div>
                <p className="text-slate-400 leading-relaxed">{ev.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

const TrainInfoCard: React.FC<{ train: ActiveTrain; state: SimulationState }> = ({
  train,
  state,
}) => {
  const seg = state.segments.find((s) => s.id === train.currentSegmentId);
  return (
    <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] text-xs space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-white">
          <TrainFront className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {train.number} {train.name}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400 shrink-0">
          {train.locoClass}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] pt-1 border-t border-slate-800/80">
        <div>
          <span className="text-slate-500 block">Current Location</span>
          <span className="text-slate-200 font-medium truncate block">
            {seg?.label ?? train.currentSegmentId}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Destination</span>
          <span className="text-slate-200 font-medium truncate block">{train.destination}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Speed</span>
          <span className="text-slate-200 font-mono tabular-nums">
            {Math.round(train.currentSpeedKmh)} / {train.maxSpeedKmh} km/h
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Assigned Platform</span>
          <span className="text-slate-200 font-mono">
            {train.assignedPlatform ? `Platform ${train.assignedPlatform}` : 'Unassigned'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Arr / Dep</span>
          <span className="text-slate-200 font-mono tabular-nums">
            {formatShortHHMM(train.scheduledArrivalSec)} / {formatShortHHMM(train.scheduledDepartureSec)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Operational Status</span>
          <span className="text-amber-300 font-medium truncate block">
            {formatStatusLabel(train.status)}
          </span>
        </div>
      </div>

      {train.status === 'STOPPED_AT_PLATFORM' && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 pt-1 border-t border-slate-800/80">
          <Clock className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            Boarding complete in {Math.ceil(train.dwellRemainingSec)}s
          </span>
        </div>
      )}
    </div>
  );
};
