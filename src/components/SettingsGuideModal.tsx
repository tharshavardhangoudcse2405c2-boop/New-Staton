import React, { useState } from 'react';
import { BookOpen, Globe, Keyboard, Sliders, X } from 'lucide-react';
import {
  LANGUAGE_SELECTOR_OPTIONS,
  ResolvedLanguageInfo,
} from '../engine/languageConfig';
import { GameSettings, LanguagePreference } from '../engine/types';

interface SettingsGuideModalProps {
  settings: GameSettings;
  activeLanguage: ResolvedLanguageInfo;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsGuideModal: React.FC<SettingsGuideModalProps> = ({
  settings,
  activeLanguage,
  onUpdateSettings,
  onClose,
}) => {
  const [tab, setTab] = useState<'SETTINGS' | 'GUIDE' | 'CONTROLS'>('SETTINGS');

  const patch = (partial: Partial<GameSettings>) => {
    onUpdateSettings({ ...settings, ...partial });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Station Master Guide"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#111827] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-[#0B111A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-400" />
            <h2 className="font-display font-bold text-base text-white">
              Station Master Settings & Operations Guide
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2 border-b border-slate-800 bg-[#0F172A] grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setTab('SETTINGS')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'SETTINGS'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Audio & Display</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('GUIDE')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'GUIDE'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>User Guide</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('CONTROLS')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'CONTROLS'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>Controls</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs sm:text-sm">
          {tab === 'SETTINGS' && (
            <div className="space-y-5">
              {/* Regional Language Communication System */}
              <div className="space-y-2.5 p-3.5 rounded-lg border border-slate-800 bg-[#0B111A]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-amber-400" />
                    <h3 className="font-display font-semibold text-white text-sm">
                      Regional Language Voice & Subtitles
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-300">
                    Active: {activeLanguage.label} ({activeLanguage.nativeLabel})
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {activeLanguage.isAutomatic
                    ? `Automatic mode selected ${activeLanguage.label} based on station state (${activeLanguage.detectedFromState}).`
                    : `Manual override active (${activeLanguage.label}). Switch back to Automatic to follow station state.`}
                </p>
                <select
                  aria-label="Preferred Regional Communication Language"
                  value={settings.languagePreference}
                  onChange={(e) =>
                    patch({ languagePreference: e.target.value as LanguagePreference })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  {LANGUAGE_SELECTOR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.value === 'AUTO'
                        ? `Automatic (Default — Station State: ${activeLanguage.label})`
                        : `${opt.label} (${opt.nativeLabel})`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Audio Channel Controls */}
              <div className="space-y-3">
                <h3 className="font-display font-semibold text-white text-sm">
                  Audio & Automatic Staff Voice Channels
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => patch({ radioEnabled: !settings.radioEnabled })}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      settings.radioEnabled
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-slate-800 bg-[#0B111A]'
                    }`}
                  >
                    <div className="font-semibold text-white">
                      VHF Staff Radio: {settings.radioEnabled ? 'ON' : 'OFF'}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Automatic regional voice comms across Station Master, Loco Pilots, Guard, Signal Operator & Control Room.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => patch({ announcementsEnabled: !settings.announcementsEnabled })}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      settings.announcementsEnabled
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-slate-800 bg-[#0B111A]'
                    }`}
                  >
                    <div className="font-semibold text-white">
                      Station PA Announcements: {settings.announcementsEnabled ? 'ON' : 'OFF'}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Platform arrival, delay, and departure announcements in the active station language with matching subtitles.
                    </div>
                  </button>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Walkie-Talkie Radio Volume</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={settings.radioVolume}
                        onChange={(e) => patch({ radioVolume: Number(e.target.value) })}
                        className="w-32 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono text-xs text-slate-400 w-9 text-right tabular-nums">
                        {Math.round(settings.radioVolume * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Station Announcement Volume</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={settings.announcementVolume}
                        onChange={(e) => patch({ announcementVolume: Number(e.target.value) })}
                        className="w-32 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono text-xs text-slate-400 w-9 text-right tabular-nums">
                        {Math.round(settings.announcementVolume * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Train Horns, Brakes & Bell Volume</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={settings.ambientVolume}
                        onChange={(e) => patch({ ambientVolume: Number(e.target.value) })}
                        className="w-32 accent-amber-500 cursor-pointer"
                      />
                      <span className="font-mono text-xs text-slate-400 w-9 text-right tabular-nums">
                        {Math.round(settings.ambientVolume * 100)}%
                      </span>
                    </div>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-800 bg-[#0B111A] cursor-pointer">
                  <div>
                    <div className="font-medium text-white">Offline Browser Voice Synthesis Mode</div>
                    <div className="text-xs text-slate-400">
                      Use local device regional speech synthesis instead of cloud TTS (useful offline).
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.preferOfflineVoice}
                    onChange={(e) => patch({ preferOfflineVoice: e.target.checked })}
                    className="w-4 h-4 accent-amber-500"
                  />
                </label>
              </div>

              {/* Accessibility & Graphics */}
              <div className="space-y-3 border-t border-slate-800 pt-4">
                <h3 className="font-display font-semibold text-white text-sm">
                  Visual Accessibility & 3D Graphics
                </h3>

                <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-800 bg-[#0B111A] cursor-pointer">
                  <div>
                    <div className="font-medium text-white">High-Contrast Interlocking Diagram</div>
                    <div className="text-xs text-slate-400">
                      Enhances VDU track line thickness and color contrast in the Control Room.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.highContrastDiagram}
                    onChange={(e) => patch({ highContrastDiagram: e.target.checked })}
                    className="w-4 h-4 accent-amber-500"
                  />
                </label>

                <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-800 bg-[#0B111A]">
                  <div>
                    <div className="font-medium text-white">3D Station Graphics Quality</div>
                    <div className="text-xs text-slate-400">
                      Balanced mode reduces shadows and rain particles for mobile devices.
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                    {(['HIGH', 'BALANCED'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => patch({ graphicsQuality: q })}
                        className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                          settings.graphicsQuality === q
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {q === 'HIGH' ? 'High' : 'Balanced'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'GUIDE' && (
            <div className="space-y-3.5 text-slate-300 leading-relaxed text-xs sm:text-sm">
              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B111A] space-y-1.5">
                <div className="font-display font-semibold text-amber-400">
                  1. Review & Approve AI Route Proposals
                </div>
                <p>
                  When a train approaches your station or finishes boarding at a platform, the AI
                  checks track occupancy and point switches, then generates a safe route proposal.
                  Click <strong>ACCEPT ROUTE</strong> to lock the path, or{' '}
                  <strong>REJECT ROUTE</strong> to request an alternate platform.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B111A] space-y-1.5">
                <div className="font-display font-semibold text-amber-400">
                  2. Control Railway Signals Manually
                </div>
                <p>
                  Accepting a route only throws and locks the track points—the train will still wait
                  at RED until you personally clear the signal. Select the signal and click{' '}
                  <strong>YELLOW (Caution)</strong> for diverging loop tracks/platform stops, or{' '}
                  <strong>GREEN (Proceed)</strong> when a straight main-line departure or through
                  block is clear.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B111A] space-y-1.5">
                <div className="font-display font-semibold text-amber-400">
                  3. Handle Emergencies & Priority Overtakes
                </div>
                <p>
                  Open the <strong>Traffic & Incidents</strong> tab to inspect AI congestion alerts
                  and resolve equipment faults (Signal Lamp Failure, Point Failure, Track
                  Obstruction, Loco Breakdown, or 25kV OHE Power Trip).
                </p>
              </div>
            </div>
          )}

          {tab === 'CONTROLS' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] flex justify-between items-center">
                  <span className="text-slate-300">Switch Camera View</span>
                  <kbd className="px-2 py-1 rounded bg-slate-800 font-mono text-amber-400">V</kbd>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] flex justify-between items-center">
                  <span className="text-slate-300">Pause / Resume Shift</span>
                  <kbd className="px-2 py-1 rounded bg-slate-800 font-mono text-amber-400">Space</kbd>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] flex justify-between items-center">
                  <span className="text-slate-300">Set Selected Signal RED</span>
                  <kbd className="px-2 py-1 rounded bg-slate-800 font-mono text-red-400">1</kbd>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] flex justify-between items-center">
                  <span className="text-slate-300">Set Selected Signal YELLOW</span>
                  <kbd className="px-2 py-1 rounded bg-slate-800 font-mono text-amber-400">2</kbd>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] flex justify-between items-center">
                  <span className="text-slate-300">Set Selected Signal GREEN</span>
                  <kbd className="px-2 py-1 rounded bg-slate-800 font-mono text-emerald-400">3</kbd>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-[#0B111A] flex justify-between items-center">
                  <span className="text-slate-300">Open Settings & Guide</span>
                  <kbd className="px-2 py-1 rounded bg-slate-800 font-mono text-slate-200">H</kbd>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                <strong>3D Station View:</strong> Left-drag or one-finger drag to orbit camera,
                scroll or pinch to zoom, right-drag or two-finger drag to pan across platforms.
                Tap any 3D signal mast or train to select it.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
