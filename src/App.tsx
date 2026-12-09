import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  acceptRouteProposal,
  changeSignalAspect,
  createInitialSimulationState,
  rejectRouteProposal,
  stepSimulation,
} from './engine/simulationEngine';
import { formatSimTime } from './engine/safetyEngine';
import {
  CameraView,
  CareerStats,
  DifficultyLevel,
  RadioCharacter,
  RadioMessage,
  SaveSlot,
  SignalAspect,
  SimulationState,
  StationDefinition,
  WeatherCondition,
} from './engine/types';
import { commsManager } from './services/commsManager';
import { soundEngine } from './services/soundEffects';
import {
  deleteSaveSlot,
  loadCareerStats,
  loadSaveSlots,
  recordSessionCareerProgress,
  saveSimulationShift,
} from './services/storage';
import { StationSelector } from './components/StationSelector';
import { TopBar } from './components/TopBar';
import { StationOverviewCanvas } from './components/StationOverviewCanvas';
import { ControlRoomVDU } from './components/ControlRoomVDU';
import { SideActionPanel } from './components/SideActionPanel';
import { SignalControlDesk } from './components/SignalControlDesk';
import { WalkieTalkiePanel } from './components/WalkieTalkiePanel';
import { TutorialGuide } from './components/TutorialGuide';

export default function App() {
  const [simState, setSimState] = useState<SimulationState | null>(null);
  const [cameraView, setCameraView] = useState<CameraView>('OVERVIEW');
  const [radioMessages, setRadioMessages] = useState<RadioMessage[]>([]);
  const [radioEnabled, setRadioEnabled] = useState(true);
  const [radioVolume, setRadioVolume] = useState(0.8);
  const [rejectionExplanation, setRejectionExplanation] = useState<string | null>(null);
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>(() => loadSaveSlots());
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [saveFlash, setSaveFlash] = useState(false);

  const simStateRef = useRef<SimulationState | null>(null);
  simStateRef.current = simState;

  const lastRecordedPerfRef = useRef({ trains: 0, score: 100, onTime: 0, mistakes: 0 });

  const pushRadioMessage = useCallback(
    (
      speaker: RadioCharacter,
      eventType: string,
      simSnapshot: SimulationState,
      details?: {
        trainNumber?: string;
        trainName?: string;
        platformName?: string;
        signalName?: string;
        signalAspect?: SignalAspect;
        extraContext?: string;
      }
    ) => {
      commsManager.dispatch(
        {
          speaker,
          eventType,
          stationName: simSnapshot.station.name,
          stationCode: simSnapshot.station.code,
          simTimeStr: formatSimTime(simSnapshot.simTimeSec),
          weather: simSnapshot.weather,
          ...details,
        },
        (msg) => {
          setRadioMessages((prev) => [msg, ...prev].slice(0, 30));
        },
        (msgId, playing) => {
          setRadioMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, isPlaying: playing } : m))
          );
        }
      );
    },
    []
  );

  const handleStartStation = (
    station: StationDefinition,
    difficulty: DifficultyLevel,
    weather: WeatherCondition,
    tutorialActive: boolean
  ) => {
    commsManager.stopCurrentPlayback();
    setRadioMessages([]);
    setRejectionExplanation(null);
    const fresh = createInitialSimulationState(station, difficulty, weather, tutorialActive);
    lastRecordedPerfRef.current = { trains: 0, score: 100, onTime: 0, mistakes: 0 };
    setSimState(fresh);
    setCameraView('OVERVIEW');
    soundEngine.playStationChime();

    if (fresh.trains[0]) {
      const tr = fresh.trains[0];
      pushRadioMessage('LOCO_PILOT', 'TRAIN_APPROACHING', fresh, {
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
    };
    setSimState({ ...slot.state, paused: false });
    soundEngine.playStationChime();
  };

  const handleDeleteSave = (slotId: string) => {
    setSaveSlots(deleteSaveSlot(slotId));
  };

  const handleExitToMap = () => {
    commsManager.stopCurrentPlayback();
    setSimState(null);
  };

  // Main deterministic simulation loop
  useEffect(() => {
    if (!simState) return;
    const intervalMs = 100;
    const timer = setInterval(() => {
      const cur = simStateRef.current;
      if (!cur || cur.paused) return;

      const dtSimSec = (intervalMs / 1000) * cur.speedMultiplier;
      const { state: next, effects } = stepSimulation(cur, dtSimSec);

      // Tutorial gentle auto-advance from step 1->3 when first proposal is visible
      let finalNext = next;
      if (next.tutorialActive && next.tutorialStep === 1 && next.proposals.some((p) => p.status === 'PROPOSED')) {
        finalNext = { ...next, tutorialStep: 3 };
      }

      setSimState(finalNext);

      // Sync career progress deltas cleanly
      const prevPerf = lastRecordedPerfRef.current;
      const dTrains = finalNext.performance.trainsHandled - prevPerf.trains;
      const dScore = finalNext.performance.score - prevPerf.score;
      const dOnTime = finalNext.performance.onTimeCount - prevPerf.onTime;
      const dMistakes = finalNext.performance.safetyViolationsAttempted - prevPerf.mistakes;
      if (dTrains > 0 || dMistakes > 0) {
        lastRecordedPerfRef.current = {
          trains: finalNext.performance.trainsHandled,
          score: finalNext.performance.score,
          onTime: finalNext.performance.onTimeCount,
          mistakes: finalNext.performance.safetyViolationsAttempted,
        };
        setCareerStats(
          recordSessionCareerProgress(
            finalNext.station.code,
            Math.max(0, dScore),
            Math.max(0, dTrains),
            Math.max(0, dOnTime),
            Math.max(0, dMistakes)
          )
        );
      }

      // Trigger audio & radio effects
      for (const ef of effects) {
        if (ef.soundTrigger === 'HORN') soundEngine.playLocoHorn();
        else if (ef.soundTrigger === 'CHIME') soundEngine.playStationChime();
        else if (ef.soundTrigger === 'ALERT') soundEngine.playSafetyBuzzer();

        if (ef.radioTrigger) {
          pushRadioMessage(
            ef.radioTrigger.speaker,
            ef.radioTrigger.eventType,
            finalNext,
            ef.radioTrigger
          );
        }
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [Boolean(simState), pushRadioMessage]);

  // Keyboard shortcuts for desktop Station Masters
  useEffect(() => {
    if (!simState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key.toLowerCase() === 'v') {
        setCameraView((v) => (v === 'OVERVIEW' ? 'CONTROL_ROOM' : 'OVERVIEW'));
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
      pushRadioMessage('STATION_MASTER', 'ROUTE_ACCEPTED', next, {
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

      // Optionally enrich explanation with Gemini AI Route Advice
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
  };

  const handleSetSignalAspect = (signalId: string, aspect: SignalAspect) => {
    const cur = simStateRef.current;
    if (!cur) return;
    const { state: next, allowed } = changeSignalAspect(cur, signalId, aspect);
    setSimState(next);

    const sig = next.signals.find((s) => s.id === signalId);
    if (!allowed) {
      soundEngine.playSafetyBuzzer();
      pushRadioMessage('STATION_MASTER', 'SAFETY_BLOCKED', next, {
        signalName: sig?.name ?? signalId,
      });
      return;
    }

    soundEngine.playPointLockClick();
    if (aspect !== 'RED' && sig?.lockedRouteId) {
      const route = next.proposals.find((p) => p.id === sig.lockedRouteId);
      if (route) {
        pushRadioMessage('STATION_MASTER', 'SIGNAL_CLEARED', next, {
          trainNumber: route.trainNumber,
          trainName: route.trainName,
          signalName: sig.name,
          signalAspect: aspect,
        });
      }
    }
  };

  const handleSaveShift = () => {
    if (!simState) return;
    setSaveSlots(saveSimulationShift(simState));
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 1800);
  };

  const handleToggleRadio = () => {
    const next = !radioEnabled;
    setRadioEnabled(next);
    commsManager.setRadioEnabled(next);
    soundEngine.setEnabled(next);
  };

  const handleVolumeChange = (vol: number) => {
    setRadioVolume(vol);
    commsManager.setVolume(vol);
    soundEngine.setVolume(vol);
  };

  if (!simState) {
    return (
      <StationSelector
        careerStats={careerStats}
        saveSlots={saveSlots}
        onStartStation={handleStartStation}
        onLoadSave={handleLoadSave}
        onDeleteSave={handleDeleteSave}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 flex flex-col">
      <TopBar
        state={simState}
        cameraView={cameraView}
        saveFlash={saveFlash}
        onToggleCamera={setCameraView}
        onTogglePause={() => setSimState((s) => (s ? { ...s, paused: !s.paused } : s))}
        onChangeSpeed={(speed) => setSimState((s) => (s ? { ...s, speedMultiplier: speed } : s))}
        onChangeWeather={(weather) => setSimState((s) => (s ? { ...s, weather } : s))}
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
        onExitToMap={handleExitToMap}
      />

      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-4 flex flex-col gap-3">
        {simState.tutorialActive && (
          <TutorialGuide
            step={simState.tutorialStep}
            onDismiss={() =>
              setSimState((s) => (s ? { ...s, tutorialActive: false } : s))
            }
          />
        )}

        {/* Central Operations Split: Viewport + Signal Desk (Left) & AI Route / Train Panel (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch flex-1">
          <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
            {/* Switchable Camera Viewport */}
            <div className="rounded-xl border border-slate-800 bg-[#0D1520] overflow-hidden h-[360px] sm:h-[440px] lg:h-[470px]">
              {cameraView === 'OVERVIEW' ? (
                <StationOverviewCanvas
                  state={simState}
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
                  onSelectSignal={(signalId) =>
                    setSimState((s) => (s ? { ...s, selectedSignalId: signalId } : s))
                  }
                  onSelectTrain={(trainId) =>
                    setSimState((s) => (s ? { ...s, selectedTrainId: trainId } : s))
                  }
                />
              )}
            </div>

            {/* Bottom Signal Control Panel */}
            <SignalControlDesk
              state={simState}
              onSelectSignal={(signalId) =>
                setSimState((s) => (s ? { ...s, selectedSignalId: signalId } : s))
              }
              onSetSignalAspect={handleSetSignalAspect}
            />
          </div>

          {/* Right Side Action Panel (AI Route Proposals, Trains, Log) */}
          <div className="lg:col-span-4 min-h-[380px] lg:max-h-[640px]">
            <SideActionPanel
              state={simState}
              rejectionExplanation={rejectionExplanation}
              onAcceptRoute={handleAcceptRoute}
              onRejectRoute={handleRejectRoute}
              onSelectTrain={(trainId) =>
                setSimState((s) => (s ? { ...s, selectedTrainId: trainId } : s))
              }
            />
          </div>
        </div>

        {/* Bottom AI Walkie-Talkie Communication Console */}
        <WalkieTalkiePanel
          messages={radioMessages}
          radioEnabled={radioEnabled}
          volume={radioVolume}
          onToggleRadio={handleToggleRadio}
          onChangeVolume={handleVolumeChange}
        />
      </main>
    </div>
  );
}
