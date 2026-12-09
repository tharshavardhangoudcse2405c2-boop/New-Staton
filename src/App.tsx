import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import {
  acceptRouteProposal,
  changeSignalAspect,
  createInitialSimulationState,
  rejectRouteProposal,
  requestAlternateRouteProposal,
  resolveIncident,
  stepSimulation,
} from './engine/simulationEngine';
import { formatSimTime } from './engine/safetyEngine';
import { resolveStationLanguage } from './engine/languageConfig';
import {
  CameraView,
  CareerStats,
  DifficultyLevel,
  GameSettings,
  LanguagePreference,
  RadioCharacter,
  RadioMessage,
  ResolvedLanguage,
  SaveSlot,
  ScenarioDefinition,
  SignalAspect,
  SimulationState,
  StationDefinition,
  StationTrainService,
  TimeOfDay,
  WeatherCondition,
} from './engine/types';
import type { StationServicesResponse } from './engine/dbTypes';
import { commsManager } from './services/commsManager';
import { soundEngine } from './services/soundEffects';
import {
  deleteSaveSlot,
  loadAutoShift,
  loadCareerStats,
  loadSaveSlots,
  loadSettings,
  recordSessionCareerProgress,
  saveAutoShift,
  saveSettings,
  saveSimulationShift,
} from './services/storage';
import { StationSelector } from './components/StationSelector';
import { TopBar } from './components/TopBar';
import { StationOverview3D } from './components/StationOverview3D';
import { ControlRoomVDU } from './components/ControlRoomVDU';
import { TimetablePanel } from './components/TimetablePanel';
import { SideActionPanel } from './components/SideActionPanel';
import { SignalControlDesk } from './components/SignalControlDesk';
import { WalkieTalkiePanel } from './components/WalkieTalkiePanel';
import { TutorialGuide } from './components/TutorialGuide';
import { SettingsGuideModal } from './components/SettingsGuideModal';

export default function App() {
  const [simState, setSimState] = useState<SimulationState | null>(null);
  const [cameraView, setCameraView] = useState<CameraView>('OVERVIEW');
  const [radioMessages, setRadioMessages] = useState<RadioMessage[]>([]);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMobileTimetable, setShowMobileTimetable] = useState(false);
  const [rejectionExplanation, setRejectionExplanation] = useState<string | null>(null);
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>(() => loadSaveSlots());
  const [autoSaveSlot, setAutoSaveSlot] = useState<SaveSlot | null>(() => loadAutoShift());
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [saveFlash, setSaveFlash] = useState(false);

  const simStateRef = useRef<SimulationState | null>(null);
  simStateRef.current = simState;

  const lastRecordedPerfRef = useRef({
    trains: 0,
    score: 100,
    onTime: 0,
    mistakes: 0,
    incidents: 0,
  });

  const activeLanguageInfo = resolveStationLanguage(
    simState?.station.state ?? 'Delhi',
    simState?.station.stateCode ?? 'DL',
    settings.languagePreference
  );

  // Sync automatic station-state language & audio settings into sound & comms engines
  useEffect(() => {
    commsManager.setActiveLanguage(activeLanguageInfo);
  }, [activeLanguageInfo.code, activeLanguageInfo.isAutomatic, activeLanguageInfo.detectedFromState]);

  useEffect(() => {
    commsManager.setRadioEnabled(settings.radioEnabled);
    commsManager.setAnnouncementsEnabled(settings.announcementsEnabled);
    commsManager.setVolume(settings.radioVolume);
    commsManager.setAnnouncementVolume(settings.announcementVolume);
    commsManager.setPreferOfflineVoice(settings.preferOfflineVoice);
    soundEngine.setEnabled(settings.radioEnabled || settings.ambientVolume > 0);
    soundEngine.setVolume(settings.radioVolume);
    soundEngine.setAmbientVolume(settings.ambientVolume);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    soundEngine.setCameraView(cameraView);
  }, [cameraView]);

  const pushRadioMessage = useCallback(
    (
      speaker: RadioCharacter,
      eventType: string,
      simSnapshot: SimulationState,
      details?: {
        language?: ResolvedLanguage;
        trainNumber?: string;
        trainName?: string;
        platformName?: string;
        signalName?: string;
        signalAspect?: SignalAspect;
        delayMinutes?: number;
        speedLimitKmh?: number;
        extraContext?: string;
      }
    ) => {
      const langInfo = resolveStationLanguage(
        simSnapshot.station.state,
        simSnapshot.station.stateCode,
        settings.languagePreference
      );
      commsManager.dispatch(
        {
          speaker,
          eventType,
          stationName: simSnapshot.station.name,
          stationCode: simSnapshot.station.code,
          simTimeStr: formatSimTime(simSnapshot.simTimeSec),
          weather: simSnapshot.weather,
          language: details?.language ?? langInfo.code,
          ...details,
        },
        (msg) => {
          setRadioMessages((prev) => [msg, ...prev].slice(0, 32));
        },
        (msgId, playing) => {
          setRadioMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, isPlaying: playing } : m))
          );
        }
      );
    },
    [settings.languagePreference]
  );

  const pushAnnouncement = useCallback(
    (
      simSnapshot: SimulationState,
      ann: {
        eventType: 'ARRIVING' | 'DELAYED' | 'DEPARTING' | 'PLATFORM_CHANGE' | 'EMERGENCY';
        trainNumber: string;
        trainName: string;
        platformNumber?: number;
        delayMinutes?: number;
        origin?: string;
        destination?: string;
        extraContext?: string;
      }
    ) => {
      const langInfo = resolveStationLanguage(
        simSnapshot.station.state,
        simSnapshot.station.stateCode,
        settings.languagePreference
      );
      commsManager.dispatchAnnouncement(
        {
          ...ann,
          stationName: simSnapshot.station.name,
          stationCode: simSnapshot.station.code,
          simTimeStr: formatSimTime(simSnapshot.simTimeSec),
          language: langInfo.code,
        },
        (msg) => {
          setRadioMessages((prev) => [msg, ...prev].slice(0, 32));
        },
        (msgId, playing) => {
          setRadioMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, isPlaying: playing } : m))
          );
        }
      );
    },
    [settings.languagePreference]
  );

  const handleStartStation = async (
    station: StationDefinition,
    difficulty: DifficultyLevel,
    weather: WeatherCondition,
    tutorialActive: boolean,
    timeOfDay: TimeOfDay,
    scenario: ScenarioDefinition | null
  ) => {
    commsManager.stopCurrentPlayback();
    setRadioMessages([]);
    setRejectionExplanation(null);

    let stationServices: StationTrainService[] = [];
    let servicesMeta: { dataSource?: string; lastUpdatedDate?: string } | undefined;
    try {
      const res = await fetch(
        `/api/stations/${encodeURIComponent(station.code)}/services?limit=60`
      );
      if (res.ok) {
        const payload: StationServicesResponse = await res.json();
        stationServices = payload.services ?? [];
        servicesMeta = {
          dataSource: payload.dataSource,
          lastUpdatedDate: payload.lastUpdatedDate,
        };
      }
    } catch {
      // Offline fallback handled cleanly inside createInitialSimulationState
    }

    const fresh = createInitialSimulationState(
      station,
      difficulty,
      weather,
      tutorialActive,
      timeOfDay,
      scenario,
      stationServices,
      servicesMeta
    );
    lastRecordedPerfRef.current = {
      trains: 0,
      score: 100,
      onTime: 0,
      mistakes: 0,
      incidents: 0,
    };
    const detectedLang = resolveStationLanguage(
      fresh.station.state,
      fresh.station.stateCode,
      settings.languagePreference
    );
    commsManager.setActiveLanguage(detectedLang);

    setSimState(fresh);
    setCameraView('OVERVIEW');
    soundEngine.playStationChime();

    if (fresh.trains[0]) {
      const tr = fresh.trains[0];
      pushRadioMessage('LOCO_PILOT', 'TRAIN_APPROACHING', fresh, {
        language: detectedLang.code,
        trainNumber: tr.number,
        trainName: tr.name,
        extraContext: `Approaching outer home signal in ${tr.direction} direction.`,
      });
    }
  };

  const handleLoadSave = (slot: SaveSlot) => {
    commsManager.stopCurrentPlayback();
    setRadioMessages([]);
    setRejectionExplanation(null);
    lastRecordedPerfRef.current = {
      trains: slot.state.performance.trainsHandled,
      score: slot.state.performance.score,
      onTime: slot.state.performance.onTimeCount,
      mistakes: slot.state.performance.safetyViolationsAttempted,
      incidents: slot.state.performance.incidentsResolved ?? 0,
    };
    const loadedLang = resolveStationLanguage(
      slot.state.station.state,
      slot.state.station.stateCode,
      settings.languagePreference
    );
    commsManager.setActiveLanguage(loadedLang);
    setSimState({ ...slot.state, paused: false });
    soundEngine.playStationChime();
  };

  const handleDeleteSave = (slotId: string) => {
    setSaveSlots(deleteSaveSlot(slotId));
  };

  const handleExitToMap = () => {
    if (simStateRef.current) {
      saveAutoShift(simStateRef.current);
      setAutoSaveSlot(loadAutoShift());
    }
    commsManager.stopCurrentPlayback();
    setSimState(null);
  };

  // Auto-save active shift every 30 seconds
  useEffect(() => {
    if (!simState) return;
    const autoSaveTimer = setInterval(() => {
      if (simStateRef.current) {
        saveAutoShift(simStateRef.current);
        setAutoSaveSlot(loadAutoShift());
      }
    }, 30000);
    return () => clearInterval(autoSaveTimer);
  }, [Boolean(simState)]);

  // Main deterministic simulation loop
  useEffect(() => {
    if (!simState) return;
    const intervalMs = 100;
    const timer = setInterval(() => {
      const cur = simStateRef.current;
      if (!cur || cur.paused) return;

      const dtSimSec = (intervalMs / 1000) * cur.speedMultiplier;
      const { state: next, effects } = stepSimulation(cur, dtSimSec);

      let finalNext = next;
      if (
        next.tutorialActive &&
        next.tutorialStep === 1 &&
        next.proposals.some((p) => p.status === 'PROPOSED')
      ) {
        finalNext = { ...next, tutorialStep: 3 };
      }

      setSimState(finalNext);

      const prevPerf = lastRecordedPerfRef.current;
      const dTrains = finalNext.performance.trainsHandled - prevPerf.trains;
      const dScore = finalNext.performance.score - prevPerf.score;
      const dOnTime = finalNext.performance.onTimeCount - prevPerf.onTime;
      const dMistakes = finalNext.performance.safetyViolationsAttempted - prevPerf.mistakes;
      const dIncidents = finalNext.performance.incidentsResolved - prevPerf.incidents;
      if (dTrains > 0 || dMistakes > 0 || dIncidents > 0) {
        lastRecordedPerfRef.current = {
          trains: finalNext.performance.trainsHandled,
          score: finalNext.performance.score,
          onTime: finalNext.performance.onTimeCount,
          mistakes: finalNext.performance.safetyViolationsAttempted,
          incidents: finalNext.performance.incidentsResolved,
        };
        setCareerStats(
          recordSessionCareerProgress(
            finalNext.station.code,
            Math.max(0, dScore),
            Math.max(0, dTrains),
            Math.max(0, dOnTime),
            Math.max(0, dMistakes),
            Math.max(0, dIncidents)
          )
        );
      }

      for (const ef of effects) {
        if (ef.soundTrigger === 'HORN') soundEngine.playLocoHorn();
        else if (ef.soundTrigger === 'CHIME') soundEngine.playStationChime();
        else if (ef.soundTrigger === 'ALERT') soundEngine.playSafetyBuzzer();
        else if (ef.soundTrigger === 'BRAKE') soundEngine.playBrakeHiss();

        if (ef.radioTrigger) {
          pushRadioMessage(
            ef.radioTrigger.speaker,
            ef.radioTrigger.eventType,
            finalNext,
            ef.radioTrigger
          );
        }

        if (ef.announcementTrigger) {
          pushAnnouncement(finalNext, ef.announcementTrigger);
        }
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [Boolean(simState), pushRadioMessage, pushAnnouncement]);

  // Keyboard shortcuts for desktop Station Masters
  useEffect(() => {
    if (!simState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'v') {
        setCameraView((v) => (v === 'OVERVIEW' ? 'CONTROL_ROOM' : 'OVERVIEW'));
      } else if (key === 'h') {
        setShowSettingsModal((v) => !v);
      } else if (e.key === ' ') {
        e.preventDefault();
        setSimState((s) => (s ? { ...s, paused: !s.paused } : s));
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const cur = simStateRef.current;
        if (!cur || !cur.selectedSignalId) return;
        const aspect: SignalAspect = e.key === '1' ? 'RED' : e.key === '2' ? 'YELLOW' : 'GREEN';
        handleSetSignalAspect(cur.selectedSignalId, aspect);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAcceptRoute = (proposalId: string) => {
    const cur = simStateRef.current;
    if (!cur) return;
    const prop = cur.proposals.find((p) => p.id === proposalId);
    const { state: next, ok } = acceptRouteProposal(cur, proposalId);
    setSimState(next);
    setRejectionExplanation(null);

    if (ok && prop) {
      soundEngine.playPointLockClick();
      const speaker: RadioCharacter =
        prop.purpose === 'DEPARTURE' ? 'STATION_MASTER' : 'SIGNAL_OPERATOR';
      pushRadioMessage(speaker, 'ROUTE_ACCEPTED', next, {
        trainNumber: prop.trainNumber,
        trainName: prop.trainName,
        platformName: prop.targetPlatform ? `Platform ${prop.targetPlatform}` : 'Main Line',
      });
    } else {
      soundEngine.playSafetyBuzzer();
    }
  };

  const handleRejectRoute = async (proposalId: string) => {
    const cur = simStateRef.current;
    if (!cur) return;
    const prop = cur.proposals.find((p) => p.id === proposalId);
    const { state: next, alternativeProposal, explanation } = rejectRouteProposal(cur, proposalId);
    setSimState(next);
    setRejectionExplanation(explanation);
    soundEngine.playPointLockClick();

    if (prop) {
      pushRadioMessage('STATION_MASTER', 'ROUTE_REJECTED', next, {
        trainNumber: prop.trainNumber,
        trainName: prop.trainName,
      });

      if (navigator.onLine) {
        try {
          const resp = await fetch('/api/ai/route-advice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              stationName: next.station.name,
              trainLabel: `${prop.trainNumber} ${prop.trainName}`,
              rejectedRoute: prop.summary,
              alternativeRoute: alternativeProposal?.summary ?? null,
              yardSummary: `${next.trains.length} active trains, ${
                next.platforms.filter((p) => !p.occupiedByTrainId).length
              } platforms free.`,
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            if (data.explanation) {
              setRejectionExplanation(data.explanation);
            }
          }
        } catch {
          // Keep deterministic explanation cleanly
        }
      }
    }
  };

  const handleSetSignalAspect = (signalId: string, aspect: SignalAspect) => {
    const cur = simStateRef.current;
    if (!cur) return;
    const { state: next, allowed } = changeSignalAspect(cur, signalId, aspect);
    setSimState(next);

    const sig = next.signals.find((s) => s.id === signalId);
    if (!allowed) {
      soundEngine.playSafetyBuzzer();
      pushRadioMessage('SIGNAL_OPERATOR', 'SAFETY_BLOCKED', next, {
        signalName: sig?.name ?? signalId,
      });
      return;
    }

    soundEngine.playPointLockClick();
    if (aspect !== 'RED' && sig?.lockedRouteId) {
      const route = next.proposals.find((p) => p.id === sig.lockedRouteId);
      if (route) {
        if (sig.kind === 'STARTER' || sig.kind === 'ADVANCE_STARTER') {
          pushRadioMessage('STATION_MASTER', 'DEPARTURE_CLEARANCE', next, {
            trainNumber: route.trainNumber,
            trainName: route.trainName,
            platformName: route.targetPlatform ? `Platform ${route.targetPlatform}` : '1',
            signalName: sig.name,
            signalAspect: aspect,
          });
        } else {
          pushRadioMessage('SIGNAL_OPERATOR', 'SIGNAL_CLEARED', next, {
            trainNumber: route.trainNumber,
            trainName: route.trainName,
            signalName: sig.name,
            signalAspect: aspect,
          });
        }
      }
    }
  };

  const handleResolveIncident = (incidentId: string, actionId: string) => {
    const cur = simStateRef.current;
    if (!cur) return;
    const { state: next } = resolveIncident(cur, incidentId, actionId);
    setSimState(next);
    soundEngine.playPointLockClick();
  };

  const handleRequestAlternateRoute = (trainId: string) => {
    const cur = simStateRef.current;
    if (!cur) return;
    const { state: next } = requestAlternateRouteProposal(cur, trainId);
    setSimState(next);
    setRejectionExplanation(null);
    soundEngine.playStationChime();
  };

  const handleSaveShift = () => {
    if (!simState) return;
    setSaveSlots(saveSimulationShift(simState));
    saveAutoShift(simState);
    setAutoSaveSlot(loadAutoShift());
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 1800);
  };

  if (!simState) {
    return (
      <StationSelector
        careerStats={careerStats}
        saveSlots={saveSlots}
        autoSaveSlot={autoSaveSlot}
        onStartStation={handleStartStation}
        onLoadSave={handleLoadSave}
        onDeleteSave={handleDeleteSave}
      />
    );
  }

  const activeIncidents = simState.incidents.filter((i) => !i.resolved);

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 flex flex-col">
      <TopBar
        state={simState}
        cameraView={cameraView}
        saveFlash={saveFlash}
        onToggleCamera={setCameraView}
        onTogglePause={() => setSimState((s) => (s ? { ...s, paused: !s.paused } : s))}
        onChangeSpeed={(speed) => setSimState((s) => (s ? { ...s, speedMultiplier: speed } : s))}
        onChangeWeather={(weather) => {
          setSimState((s) => {
            if (!s) return s;
            const next = { ...s, weather };
            if ((weather === 'FOG' || weather === 'HEAVY_RAIN') && next.trains[0]) {
              const t0 = next.trains[0];
              pushRadioMessage('ASSISTANT_LOCO_PILOT', 'SPEED_RESTRICTION', next, {
                trainNumber: t0.number,
                trainName: t0.name,
                speedLimitKmh: weather === 'FOG' ? 30 : 45,
              });
            }
            return next;
          });
        }}
        onChangeTimeOfDay={(timeOfDay) => setSimState((s) => (s ? { ...s, timeOfDay } : s))}
        onSaveShift={handleSaveShift}
        onToggleTutorial={() =>
          setSimState((s) =>
            s
              ? {
                  ...s,
                  tutorialActive: !s.tutorialActive,
                  tutorialStep: !s.tutorialActive ? Math.max(1, s.tutorialStep) : s.tutorialStep,
                }
              : s
          )
        }
        onOpenSettings={() => setShowSettingsModal(true)}
        onExitToMap={handleExitToMap}
      />

      <main className="flex-1 max-w-[1680px] w-full mx-auto p-3 sm:p-4 flex flex-col gap-3">
        {simState.tutorialActive && (
          <TutorialGuide
            step={simState.tutorialStep}
            onDismiss={() =>
              setSimState((s) => (s ? { ...s, tutorialActive: false } : s))
            }
          />
        )}

        {/* Active Incident Banner (quick visibility when fault occurs) */}
        {activeIncidents.length > 0 && (
          <div className="rounded-xl border border-red-500/50 bg-red-950/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span className="font-semibold text-red-200 truncate">
                {activeIncidents[0].title}: {activeIncidents[0].description}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeIncidents[0].actions.slice(0, 1).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => handleResolveIncident(activeIncidents[0].id, act.id)}
                  className="px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer"
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Mobile Timetable Quick Toggle */}
        <div className="lg:hidden flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowMobileTimetable((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-[#111827] text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{showMobileTimetable ? 'Hide Timetable & Platforms' : 'Show Live Timetable & Platforms'}</span>
          </button>
        </div>

        {/* Ergonomic 3-Column Operations Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch flex-1">
          {/* Left Panel: Live Timetable & Platform Occupancy */}
          <div
            className={`lg:col-span-3 min-h-[340px] lg:max-h-[660px] ${
              showMobileTimetable ? 'block' : 'hidden lg:block'
            }`}
          >
            <TimetablePanel
              state={simState}
              onSelectTrain={(trainId) =>
                setSimState((s) => (s ? { ...s, selectedTrainId: trainId } : s))
              }
            />
          </div>

          {/* Center: Switchable 3D Station Overview / Control Room VDU + Signal Desk */}
          <div className="lg:col-span-6 flex flex-col gap-3 min-h-0">
            <div className="rounded-xl border border-slate-800 bg-[#0D1520] overflow-hidden h-[340px] sm:h-[430px] lg:h-[470px]">
              {cameraView === 'OVERVIEW' ? (
                <StationOverview3D
                  state={simState}
                  graphicsQuality={settings.graphicsQuality}
                  onSelectSignal={(signalId) =>
                    setSimState((s) => (s ? { ...s, selectedSignalId: signalId } : s))
                  }
                  onSelectTrain={(trainId) =>
                    setSimState((s) => (s ? { ...s, selectedTrainId: trainId } : s))
                  }
                />
              ) : (
                <ControlRoomVDU
                  state={simState}
                  highContrastDiagram={settings.highContrastDiagram}
                  onSelectSignal={(signalId) =>
                    setSimState((s) => (s ? { ...s, selectedSignalId: signalId } : s))
                  }
                  onSelectTrain={(trainId) =>
                    setSimState((s) => (s ? { ...s, selectedTrainId: trainId } : s))
                  }
                />
              )}
            </div>

            <SignalControlDesk
              state={simState}
              onSelectSignal={(signalId) =>
                setSimState((s) => (s ? { ...s, selectedSignalId: signalId } : s))
              }
              onSetSignalAspect={handleSetSignalAspect}
            />
          </div>

          {/* Right Panel: AI Routes, Train Telemetry, Traffic AI & Incidents, Log */}
          <div className="lg:col-span-3 min-h-[380px] lg:max-h-[660px]">
            <SideActionPanel
              state={simState}
              rejectionExplanation={rejectionExplanation}
              onAcceptRoute={handleAcceptRoute}
              onRejectRoute={handleRejectRoute}
              onRequestAlternateRoute={handleRequestAlternateRoute}
              onSelectTrain={(trainId) =>
                setSimState((s) => (s ? { ...s, selectedTrainId: trainId } : s))
              }
              onResolveIncident={handleResolveIncident}
            />
          </div>
        </div>

        {/* Bottom AI Walkie-Talkie & PA Console */}
        <WalkieTalkiePanel
          messages={radioMessages}
          radioEnabled={settings.radioEnabled}
          announcementsEnabled={settings.announcementsEnabled}
          volume={settings.radioVolume}
          activeLanguage={activeLanguageInfo}
          languagePreference={settings.languagePreference}
          onChangeLanguagePreference={(pref: LanguagePreference) =>
            setSettings((prev) => ({ ...prev, languagePreference: pref }))
          }
          onToggleRadio={() =>
            setSettings((prev) => ({ ...prev, radioEnabled: !prev.radioEnabled }))
          }
          onToggleAnnouncements={() =>
            setSettings((prev) => ({
              ...prev,
              announcementsEnabled: !prev.announcementsEnabled,
            }))
          }
          onChangeVolume={(vol) =>
            setSettings((prev) => ({ ...prev, radioVolume: vol }))
          }
        />
      </main>

      {showSettingsModal && (
        <SettingsGuideModal
          settings={settings}
          activeLanguage={activeLanguageInfo}
          onUpdateSettings={setSettings}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
}
