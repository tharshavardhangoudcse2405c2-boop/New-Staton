import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, History, Lock } from 'lucide-react';
import { SignalAspect, SimulationState } from '../engine/types';

interface SignalControlDeskProps {
  state: SimulationState;
  onSelectSignal: (signalId: string) => void;
  onSetSignalAspect: (signalId: string, aspect: SignalAspect) => void;
}

export const SignalControlDesk: React.FC<SignalControlDeskProps> = ({
  state,
  onSelectSignal,
  onSetSignalAspect,
}) => {
  const [showHistory, setShowHistory] = useState(false);

  const selectedSignal =
    state.signals.find((s) => s.id === state.selectedSignalId) ?? state.signals[0] ?? null;

  const lockedRoute = selectedSignal?.lockedRouteId
    ? state.proposals.find((p) => p.id === selectedSignal.lockedRouteId)
    : null;

  const feedback = state.lastInterlockingFeedback;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 flex flex-col gap-3">
      {/* Top Row: Signal Selector Chips + Interlocking Lock State + History Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
          <span className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
            Signals:
          </span>
          {state.signals.map((sig) => {
            const active = sig.id === selectedSignal?.id;
            const hasRoute = Boolean(sig.lockedRouteId);
            const dotColor =
              sig.aspect === 'GREEN'
                ? 'bg-emerald-400'
                : sig.aspect === 'YELLOW'
                ? 'bg-amber-400'
                : 'bg-red-500';
            return (
              <button
                key={sig.id}
                type="button"
                onClick={() => onSelectSignal(sig.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-amber-500 bg-amber-500/15 text-white font-semibold'
                    : hasRoute
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400'
                    : 'border-slate-800 bg-[#0B111A] text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                <span>{sig.id.split('_')[0]}</span>
                {hasRoute && <Lock className="w-3 h-3 text-emerald-400" />}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {selectedSignal && (
            <div className="text-xs text-slate-300 whitespace-nowrap">
              <strong className="text-white">{selectedSignal.name}</strong>
              {selectedSignal.greenAspectFault && (
                <span className="ml-2 text-red-400 font-medium">· Green Lamp Fault</span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
              showHistory
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 bg-[#0B111A] text-slate-400 hover:text-white'
            }`}
          >
            <History className="w-3 h-3" />
            <span>History ({state.signalHistory.length})</span>
          </button>
        </div>
      </div>

      {/* Main Signal Controls + Interlocking Status */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        {/* Three Player-Controlled Signal Buttons */}
        <div className="md:col-span-6 grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!selectedSignal}
            onClick={() => selectedSignal && onSetSignalAspect(selectedSignal.id, 'RED')}
            title="Stop train and withdraw movement authority"
            className={`min-h-[48px] px-2.5 py-2 rounded-lg border font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              selectedSignal?.aspect === 'RED'
                ? 'bg-red-600 border-red-400 text-white shadow-[0_0_16px_rgba(239,68,68,0.4)]'
                : 'bg-[#0B111A] border-red-500/40 text-red-300 hover:bg-red-500/15'
            }`}
          >
            <span className="w-3 h-3 rounded-full bg-red-400 border border-white/40 shrink-0" />
            <span className="whitespace-nowrap">RED (STOP)</span>
          </button>

          <button
            type="button"
            disabled={!selectedSignal}
            onClick={() => selectedSignal && onSetSignalAspect(selectedSignal.id, 'YELLOW')}
            title="Caution aspect — authorize restricted speed movement along locked route"
            className={`min-h-[48px] px-2.5 py-2 rounded-lg border font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              selectedSignal?.aspect === 'YELLOW'
                ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                : 'bg-[#0B111A] border-amber-500/40 text-amber-300 hover:bg-amber-500/15'
            }`}
          >
            <span className="w-3 h-3 rounded-full bg-amber-300 border border-slate-900/30 shrink-0" />
            <span className="whitespace-nowrap">YELLOW</span>
          </button>

          <button
            type="button"
            disabled={!selectedSignal}
            onClick={() => selectedSignal && onSetSignalAspect(selectedSignal.id, 'GREEN')}
            title="Proceed aspect — clear only when straight main route and block ahead are safe"
            className={`min-h-[48px] px-2.5 py-2 rounded-lg border font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              selectedSignal?.aspect === 'GREEN'
                ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                : 'bg-[#0B111A] border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15'
            }`}
          >
            <span className="w-3 h-3 rounded-full bg-emerald-400 border border-slate-900/30 shrink-0" />
            <span className="whitespace-nowrap">GREEN</span>
          </button>
        </div>

        {/* Interlocking Explanation & Route Lock Readout */}
        <div className="md:col-span-6 rounded-lg border border-slate-800 bg-[#0B111A] px-3.5 py-2.5 min-h-[48px] flex items-center gap-2.5 text-xs">
          {feedback ? (
            <>
              {feedback.allowed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              )}
              <span className={feedback.allowed ? 'text-slate-200' : 'text-red-200'}>
                {feedback.reason}
              </span>
            </>
          ) : lockedRoute ? (
            <>
              <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-slate-200">
                Locked for Train {lockedRoute.trainNumber}: {lockedRoute.summary}. Select{' '}
                <strong>{lockedRoute.maxAllowedAspect}</strong> to authorize movement.
              </span>
            </>
          ) : (
            <span className="text-slate-400">
              Select a signal with a locked route (padlock icon) and choose RED, YELLOW, or GREEN manually.
            </span>
          )}
        </div>
      </div>

      {/* Collapsible Signal Decision History */}
      {showHistory && (
        <div className="border-t border-slate-800 pt-2.5 space-y-1.5 max-h-32 overflow-y-auto">
          {state.signalHistory.length === 0 ? (
            <div className="text-[11px] text-slate-500">
              No manual signal commands recorded yet in this shift.
            </div>
          ) : (
            state.signalHistory.map((h) => (
              <div
                key={h.id}
                className="flex items-start justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded bg-[#0B111A] border border-slate-800/80"
              >
                <div className="min-w-0">
                  <span
                    className={`font-mono font-semibold ${
                      h.allowed ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {h.signalName} → {h.requestedAspect} ({h.allowed ? 'OK' : 'BLOCKED'})
                  </span>
                  <span className="text-slate-400 ml-2">{h.reason}</span>
                </div>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                  {h.simTimeStr}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
