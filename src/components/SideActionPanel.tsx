import React, { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Compass,
  History,
  MapPin,
  RefreshCw,
  ShieldAlert,
  TrainFront,
  XCircle,
} from 'lucide-react';
import { formatTrainCategoryLabel } from '../data/trains';
import { analyzeTrafficRecommendations } from '../engine/routePlannerAI';
import { formatSimTime } from '../engine/safetyEngine';
import { ActiveTrain, RouteProposal, SimulationState } from '../engine/types';

interface SideActionPanelProps {
  state: SimulationState;
  rejectionExplanation: string | null;
  onAcceptRoute: (proposalId: string) => void;
  onRejectRoute: (proposalId: string) => void;
  onRequestAlternateRoute?: (trainId: string) => void;
  onSelectTrain: (trainId: string) => void;
  onResolveIncident: (incidentId: string, actionId: string) => void;
}

function formatShortHHMM(sec: number): string {
  return formatSimTime(sec).slice(0, 5);
}

function formatDurationSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

function formatStatusLabel(status: ActiveTrain['status'], brokenDown?: boolean): string {
  if (brokenDown) return 'Locomotive Fault / Halted';
  switch (status) {
    case 'APPROACHING':
      return 'Approaching Outer';
    case 'WAITING_ROUTE':
      return 'Held · Awaiting Route Approval';
    case 'WAITING_SIGNAL':
      return 'Route Locked · Awaiting Signal';
    case 'ENTERING_STATION':
      return 'Entering Track / Platform';
    case 'STOPPED_AT_PLATFORM':
      return 'Halted at Platform';
    case 'READY_FOR_DEPARTURE':
      return 'Ready for Departure';
    case 'DEPARTING':
      return 'Departing Section';
    case 'THROUGH_PASS':
      return 'Non-Stop Through Pass';
    default:
      return 'Cleared';
  }
}

function formatPurposeLabel(purpose: RouteProposal['purpose']): string {
  switch (purpose) {
    case 'OVERTAKE_HOLD':
      return 'OVERTAKE HOLD';
    case 'HOLD_OUTSIDE':
      return 'OUTSIDE HOLD';
    case 'THROUGH':
      return 'THROUGH PASS';
    case 'DEPARTURE':
      return 'DEPARTURE';
    default:
      return 'ARRIVAL';
  }
}

export const SideActionPanel: React.FC<SideActionPanelProps> = ({
  state,
  rejectionExplanation,
  onAcceptRoute,
  onRejectRoute,
  onRequestAlternateRoute,
  onSelectTrain,
  onResolveIncident,
}) => {
  const [activeTab, setActiveTab] = useState<'ROUTES' | 'TRAINS' | 'TRAFFIC' | 'EVENTS'>('ROUTES');

  const pendingProposals: RouteProposal[] = [...state.proposals]
    .filter((p) => p.status === 'PROPOSED')
    .sort((a, b) => (b.priorityRank ?? 0) - (a.priorityRank ?? 0));

  const activeIncidents = state.incidents.filter((i) => !i.resolved);
  const recommendations = analyzeTrafficRecommendations(state);
  const selectedTrain =
    state.trains.find((t) => t.id === state.selectedTrainId) ?? state.trains[0] ?? null;

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#111827] flex flex-col h-full overflow-hidden">
      {/* Segmented Panel Tabs */}
      <div className="p-2 border-b border-slate-800 bg-[#0B111A] grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('ROUTES')}
          className={`py-2 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'ROUTES'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Routes ({pendingProposals.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('TRAINS')}
          className={`py-2 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'TRAINS'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Trains ({state.trains.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('TRAFFIC')}
          className={`py-2 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'TRAFFIC'
              ? 'bg-amber-500 text-slate-950 font-semibold'
              : activeIncidents.length > 0
              ? 'text-red-300 bg-red-500/15 border border-red-500/40'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          {activeIncidents.length > 0 ? `Alerts (${activeIncidents.length})` : 'Traffic AI'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('EVENTS')}
          className={`py-2 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
                  AI automatically proposes safe arrival, overtake, or outside-holding routes when clear tracks exist.
                </p>
              </div>
            ) : (
              pendingProposals.map((prop) => {
                const borderTone = prop.isOvertakeProposal
                  ? 'border-sky-500/60'
                  : prop.isHoldingProposal
                  ? 'border-orange-500/60'
                  : 'border-amber-500/50';
                const purposeTone = prop.isOvertakeProposal
                  ? 'text-sky-300'
                  : prop.isHoldingProposal
                  ? 'text-orange-300'
                  : 'text-slate-400';

                return (
                  <div
                    key={prop.id}
                    className={`p-3.5 rounded-lg border ${borderTone} bg-[#0B111A] space-y-3`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-amber-400">
                          Train {prop.trainNumber} · {prop.direction}
                        </span>
                        <span className={`text-[11px] font-mono font-semibold ${purposeTone}`}>
                          {formatPurposeLabel(prop.purpose)}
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
                        className="min-h-[44px] py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>ACCEPT ROUTE</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectRoute(prop.id)}
                        className="min-h-[44px] py-2 px-3 rounded-lg border border-red-500/50 bg-red-500/10 hover:bg-red-500/20 text-red-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>REJECT ROUTE</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {selectedTrain && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="text-xs font-medium text-slate-400">
                  Selected Train Telemetry & History
                </div>
                <TrainInfoCard
                  train={selectedTrain}
                  state={state}
                  onRequestAlternateRoute={onRequestAlternateRoute}
                />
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
                const waitSec =
                  tr.holdingSinceSimSec !== null ? state.simTimeSec - tr.holdingSinceSimSec : 0;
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
                        {tr.number} · {tr.direction} · P{tr.priorityRank}
                      </span>
                      <span className="font-mono text-xs text-slate-200 tabular-nums">
                        {Math.round(tr.currentSpeedKmh)} km/h
                      </span>
                    </div>
                    <div className="font-medium text-sm text-white mt-0.5 truncate">
                      {tr.name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                      <span>{formatStatusLabel(tr.status, tr.brokenDown)}</span>
                      {tr.assignedPlatform && <span>· PF-{tr.assignedPlatform}</span>}
                      {waitSec > 0 && (
                        <span className="text-orange-300 tabular-nums">
                          · Held {formatDurationSec(waitSec)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}

            {selectedTrain && (
              <div className="pt-2 border-t border-slate-800">
                <TrainInfoCard
                  train={selectedTrain}
                  state={state}
                  onRequestAlternateRoute={onRequestAlternateRoute}
                />
              </div>
            )}
          </div>
        )}

        {activeTab === 'TRAFFIC' && (
          <div className="space-y-4">
            {/* Active Incidents / Emergencies */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-display font-semibold text-slate-200">
                <span className="flex items-center gap-1.5">
                  <AlertOctagon
                    className={`w-4 h-4 ${
                      activeIncidents.length > 0 ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  />
                  <span>Active Incidents & Faults</span>
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {activeIncidents.length} active
                </span>
              </div>

              {activeIncidents.length === 0 ? (
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] text-xs text-slate-400">
                  All signals, point machines, tracks, and OHE power lines are operating normally.
                </div>
              ) : (
                activeIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="p-3.5 rounded-lg border border-red-500/50 bg-red-950/20 space-y-2.5"
                  >
                    <div>
                      <div className="font-display font-bold text-xs text-red-300">
                        {inc.title}
                      </div>
                      <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                        {inc.description}
                      </p>
                      <p className="text-[11px] text-amber-200/90 mt-1 leading-relaxed">
                        AI Advice: {inc.aiAdvice}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {inc.actions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => onResolveIncident(inc.id, act.id)}
                          className="w-full py-2 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs text-left cursor-pointer transition-colors"
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* AI Traffic Flow & Overtake Assistant */}
            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-display font-semibold text-slate-200">
                <Activity className="w-4 h-4 text-amber-400" />
                <span>AI Traffic Analysis Assistant</span>
              </div>
              {recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className={`p-3 rounded-lg border text-xs space-y-1 ${
                    rec.severity === 'WARNING'
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-slate-800 bg-[#0B111A]'
                  }`}
                >
                  <div
                    className={`font-semibold ${
                      rec.severity === 'WARNING' ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {rec.title}
                  </div>
                  <p className="text-slate-300 leading-relaxed">{rec.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'EVENTS' && (
          <div className="space-y-3">
            {state.completedTrainLogs.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Cleared Train Movement Logs</span>
                </div>
                {state.completedTrainLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-lg border border-emerald-500/30 bg-[#0B111A] text-[11px] space-y-1"
                  >
                    <div className="font-mono font-semibold text-emerald-300">
                      {log.trainNumber} {log.trainName} ({log.movementHistory.length} events)
                    </div>
                    <div className="text-slate-400">
                      {log.movementHistory[log.movementHistory.length - 1]?.event}
                    </div>
                  </div>
                ))}
              </div>
            )}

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
          </div>
        )}
      </div>
    </aside>
  );
};

const TrainInfoCard: React.FC<{
  train: ActiveTrain;
  state: SimulationState;
  onRequestAlternateRoute?: (trainId: string) => void;
}> = ({ train, state, onRequestAlternateRoute }) => {
  const seg = state.segments.find((s) => s.id === train.currentSegmentId);
  const waitSec =
    train.holdingSinceSimSec !== null
      ? Math.max(0, state.simTimeSec - train.holdingSinceSimSec)
      : 0;
  const hasPendingProposal = state.proposals.some(
    (p) => p.trainId === train.id && p.status === 'PROPOSED'
  );
  const hasRejected = (state.rejectedProposalsByTrain[train.id] ?? []).length > 0;

  return (
    <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] text-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-white min-w-0">
          <TrainFront className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {train.number} {train.name}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400 shrink-0">
          {train.locoClass} · P{train.priorityRank}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] pt-1 border-t border-slate-800/80">
        <div>
          <span className="text-slate-500 block">Category</span>
          <span className="text-slate-200 font-medium truncate block">
            {formatTrainCategoryLabel(train.category)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Service Source</span>
          <span
            className={`font-medium truncate block ${
              train.isSimulatedService ? 'text-amber-300' : 'text-emerald-400'
            }`}
          >
            {train.isSimulatedService ? 'Simulated Operational' : 'Verified IR Route'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Origin</span>
          <span className="text-slate-200 font-medium truncate block">{train.origin}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Destination</span>
          <span className="text-slate-200 font-medium truncate block">{train.destination}</span>
        </div>
        <div>
          <span className="text-slate-500 block">Current Location</span>
          <span className="text-slate-200 font-medium truncate block">
            {seg?.label ?? train.currentSegmentId}
          </span>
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
            {train.assignedPlatform
              ? `Platform ${train.assignedPlatform}`
              : train.requiresStop
              ? 'Unassigned'
              : 'Through Run'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Sched Arr / Dep</span>
          <span className="text-slate-200 font-mono tabular-nums">
            {formatShortHHMM(train.scheduledArrivalSec)} / {formatShortHHMM(train.scheduledDepartureSec)}
          </span>
        </div>
        <div className="col-span-2">
          <span className="text-slate-500 block">Operational Status</span>
          <span className="text-amber-300 font-medium truncate block">
            {formatStatusLabel(train.status, train.brokenDown)}
          </span>
        </div>
        {train.dataSource && (
          <div className="col-span-2 text-[10px] text-slate-500 truncate">
            Source: {train.dataSource} ({train.lastUpdatedDate ?? '2026-04-01'})
          </div>
        )}
      </div>

      {(train.holdingReason || waitSec > 0) && (
        <div className="p-2 rounded border border-orange-500/35 bg-orange-950/20 text-[11px] space-y-1">
          <div className="flex items-center justify-between gap-2 text-orange-300 font-semibold">
            <span>Outside / Loop Holding</span>
            <span className="font-mono tabular-nums">{formatDurationSec(waitSec)}</span>
          </div>
          {train.holdingLocationLabel && (
            <div className="text-slate-300">Location: {train.holdingLocationLabel}</div>
          )}
          {train.holdingReason && (
            <div className="text-slate-400 leading-relaxed">{train.holdingReason}</div>
          )}
        </div>
      )}

      {!hasPendingProposal && !train.lockedRouteId && hasRejected && onRequestAlternateRoute && (
        <button
          type="button"
          onClick={() => onRequestAlternateRoute(train.id)}
          className="w-full min-h-[40px] py-2 px-3 rounded-md border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Re-request AI Route Proposal</span>
        </button>
      )}

      {train.status === 'STOPPED_AT_PLATFORM' && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 pt-1 border-t border-slate-800/80">
          <Clock className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            Departure countdown: {Math.ceil(train.dwellRemainingSec)}s
          </span>
        </div>
      )}

      {train.upcomingStops.length > 0 && (
        <div className="pt-1.5 border-t border-slate-800/80 space-y-1">
          <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-amber-400" />
            <span>Upcoming Stations & Stops</span>
          </div>
          <div className="space-y-1">
            {train.upcomingStops.map((st, idx) => (
              <div
                key={`${st.stationCode}-${idx}`}
                className="flex items-center justify-between gap-2 text-[11px]"
              >
                <span className="text-slate-300 truncate">{st.stationName}</span>
                <span
                  className={`font-mono text-[10px] shrink-0 ${
                    st.scheduledStop ? 'text-emerald-400' : 'text-sky-400'
                  }`}
                >
                  {st.scheduledStop ? 'STOP' : 'PASS'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {train.movementHistory.length > 0 && (
        <div className="pt-1.5 border-t border-slate-800/80 space-y-1">
          <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
            <History className="w-3 h-3 text-slate-400" />
            <span>Movement History</span>
          </div>
          <div className="max-h-[110px] overflow-y-auto space-y-1 pr-1">
            {[...train.movementHistory].reverse().map((m, idx) => (
              <div key={idx} className="text-[10px] text-slate-400 leading-snug">
                <span className="font-mono text-slate-500 mr-1.5 tabular-nums">
                  {m.simTimeStr}
                </span>
                <span className="text-slate-300">{m.event}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
