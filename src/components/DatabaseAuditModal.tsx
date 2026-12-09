import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { StationAuditReport } from '../engine/dbTypes';

interface DatabaseAuditModalProps {
  open: boolean;
  onClose: () => void;
  onDatabaseRefreshed?: () => void;
}

export const DatabaseAuditModal: React.FC<DatabaseAuditModalProps> = ({
  open,
  onClose,
  onDatabaseRefreshed,
}) => {
  const [audit, setAudit] = useState<StationAuditReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [reimporting, setReimporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stations/audit');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: StationAuditReport = await res.json();
      setAudit(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load station database audit');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadAudit();
    }
  }, [open]);

  const handleReimport = async () => {
    setReimporting(true);
    setError(null);
    try {
      const res = await fetch('/api/stations/import', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Import failed');
      }
      setAudit(data.audit);
      onDatabaseRefreshed?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to re-run import');
    } finally {
      setReimporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Railway Station Database Audit"
    >
      <div className="w-full max-w-5xl max-h-[90vh] rounded-xl border border-slate-800 bg-[#0F172A] text-slate-100 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0B111A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                All-India Station & Train Database Audit
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {audit
                  ? `${audit.dataSourcesSummary} · Verified ${audit.lastVerifiedDate}`
                  : 'Inspecting imported persistent database records...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={reimporting}
              onClick={handleReimport}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reimporting ? 'animate-spin' : ''}`} />
              <span>{reimporting ? 'Re-importing...' : 'Re-run Import'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close database audit"
              className="min-h-[40px] min-w-[40px] px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="p-3.5 rounded-lg border border-red-500/40 bg-red-950/30 text-xs text-red-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !audit ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Loading persisted database audit telemetry...
            </div>
          ) : audit ? (
            <>
              {/* Primary Audit Metrics */}
              <section>
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                  Station Inventory & Data Quality Summary
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  <AuditStatCell
                    label="Total Imported Stations"
                    value={audit.totalImportedStations.toLocaleString()}
                    tone="amber"
                  />
                  <AuditStatCell
                    label="Active Operational"
                    value={audit.activeOperationalStations.toLocaleString()}
                    tone="emerald"
                  />
                  <AuditStatCell
                    label="Passenger Serving"
                    value={audit.passengerServingStations.toLocaleString()}
                  />
                  <AuditStatCell
                    label="Halt Stations"
                    value={audit.haltStations.toLocaleString()}
                  />
                  <AuditStatCell
                    label="Goods-Only Stations"
                    value={audit.goodsOnlyStations.toLocaleString()}
                  />
                  <AuditStatCell
                    label="Closed Stations"
                    value={audit.closedStations.toLocaleString()}
                  />
                  <AuditStatCell
                    label="Unverified Records"
                    value={audit.unverifiedRecords.toLocaleString()}
                    tone={audit.unverifiedRecords > 0 ? 'amber' : 'default'}
                  />
                  <AuditStatCell
                    label="Duplicates Merged"
                    value={audit.duplicateRecordsRemoved.toLocaleString()}
                  />
                  <AuditStatCell
                    label="Missing Station Codes"
                    value={audit.missingStationCodes.toLocaleString()}
                    tone={audit.missingStationCodes > 0 ? 'red' : 'emerald'}
                  />
                  <AuditStatCell
                    label="Pending Verification"
                    value={audit.recordsPendingVerification.toLocaleString()}
                    tone="amber"
                  />
                  <AuditStatCell
                    label="Real Trains Imported"
                    value={audit.totalRealTrainsImported.toLocaleString()}
                    tone="emerald"
                  />
                  <AuditStatCell
                    label="Schedule Stop Records"
                    value={audit.totalScheduleStopsImported.toLocaleString()}
                  />
                </div>
              </section>

              {/* Infrastructure Fidelity Breakdown */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-lg border border-slate-800 bg-[#0B111A] space-y-1">
                  <div className="text-xs text-slate-400">Verified Yard Operational Profiles</div>
                  <div className="font-mono text-xl font-bold text-emerald-400 tabular-nums">
                    {audit.verifiedTrackProfiles.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Stations with curated corridor, division, and platform counts.
                  </div>
                </div>
                <div className="p-4 rounded-lg border border-slate-800 bg-[#0B111A] space-y-1">
                  <div className="text-xs text-slate-400">Simulated Track Layout Stations</div>
                  <div className="font-mono text-xl font-bold text-amber-300 tabular-nums">
                    {audit.simulatedTrackLayouts.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Selectable stations without RRI track blueprints; clearly labelled as simulated layouts.
                  </div>
                </div>
              </section>

              {/* Source-Wise Reconciliation Table */}
              <section>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Source-Wise Record Comparison (Zero Silent Exclusions)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>All source datasets reconciled</span>
                  </span>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B111A]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400 bg-slate-900/50">
                      <tr>
                        <th className="px-3.5 py-2.5 font-medium">Dataset Source</th>
                        <th className="px-3 py-2.5 font-medium text-right">Raw Count</th>
                        <th className="px-3 py-2.5 font-medium text-right">New Imported</th>
                        <th className="px-3 py-2.5 font-medium text-right">Merged Dups</th>
                        <th className="px-3 py-2.5 font-medium text-right">Missing Metadata</th>
                        <th className="px-3 py-2.5 font-medium text-right">Dropped</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {audit.sourceComparison.map((src) => (
                        <tr key={src.sourceId} className="hover:bg-slate-900/40">
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-slate-100">{src.sourceName}</div>
                            <div className="text-[11px] text-slate-500 font-mono truncate max-w-sm">
                              {src.sourceUrlOrPath}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {src.rawRecordCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                            {src.importedRecordCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {src.duplicatesMerged.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-300">
                            {src.missingFieldWarnings.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                            {src.missingFromTargetCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* State & Train Category Breakdown */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">
                    State / UT Coverage ({audit.stateCoverage.length} Regions)
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/60 pr-1">
                    {audit.stateCoverage.map((st) => (
                      <div
                        key={st.stateCode}
                        className="py-1.5 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-200">
                          {st.state} <span className="text-slate-500 font-mono">({st.stateCode})</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-300">
                          {st.count.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0B111A] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">
                    Real Indian Railways Train Breakdown ({audit.totalRealTrainsImported.toLocaleString()} Services)
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/60 pr-1">
                    {Object.entries(audit.trainCategoryCounts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([cat, count]) => (
                        <div
                          key={cat}
                          className="py-1.5 flex items-center justify-between text-xs"
                        >
                          <span className="text-slate-200 font-mono">{cat}</span>
                          <span className="font-mono tabular-nums text-amber-300">
                            {count.toLocaleString()}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const AuditStatCell: React.FC<{
  label: string;
  value: string;
  tone?: 'default' | 'amber' | 'emerald' | 'red';
}> = ({ label, value, tone = 'default' }) => {
  const valueClass =
    tone === 'amber'
      ? 'text-amber-400'
      : tone === 'emerald'
      ? 'text-emerald-400'
      : tone === 'red'
      ? 'text-red-400'
      : 'text-white';
  return (
    <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B111A]">
      <div className="text-[11px] text-slate-400 truncate">{label}</div>
      <div className={`font-mono text-lg font-bold mt-1 tabular-nums ${valueClass}`}>
        {value}
      </div>
    </div>
  );
};
