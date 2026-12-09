import { INDIAN_TRAINS_CATALOG } from '../data/trains';
import { buildStationYard } from './trackBuilder';
import {
  ActiveTrain,
  DifficultyLevel,
  OperationalEvent,
  RadioCharacter,
  RouteProposal,
  SignalAspect,
  SimulationState,
  StationDefinition,
  WeatherCondition,
} from './types';
import {
  evaluateSignalChange,
  formatSimTime,
  lockAcceptedRoute,
} from './safetyEngine';
import { generateRouteProposalForTrain } from './routePlannerAI';

export interface SimTickSideEffect {
  radioTrigger?: {
    speaker: RadioCharacter;
    eventType: string;
    trainNumber?: string;
    trainName?: string;
    platformName?: string;
    signalName?: string;
    signalAspect?: SignalAspect;
    extraContext?: string;
  };
  soundTrigger?: 'HORN' | 'CHIME' | 'POINT_LOCK' | 'ALERT';
}

export function createInitialSimulationState(
  station: StationDefinition,
  difficulty: DifficultyLevel,
  weather: WeatherCondition = 'CLEAR',
  tutorialActive = false
): SimulationState {
  const yard = buildStationYard(station);
  const startSimTime = 9 * 3600 + 15 * 60; // 09:15:00 AM morning rush

  const state: SimulationState = {
    station,
    difficulty,
    weather,
    simTimeSec: startSimTime,
    speedMultiplier: 1,
    paused: false,
    segments: yard.segments,
    points: yard.points,
    signals: yard.signals,
    platforms: yard.platforms,
    trains: [],
    proposals: [],
    selectedTrainId: null,
    selectedSignalId: null,
    lastInterlockingFeedback: null,
    events: [
      {
        id: `ev-init-${Date.now()}`,
        simTimeStr: formatSimTime(startSimTime),
        severity: 'INFO',
        title: `Shift Commenced at ${station.name} (${station.code})`,
        detail: `${station.zone} · ${station.platforms} Platforms · Difficulty: ${difficulty}. Monitor approaching trains, review AI routes, and control signals manually.`,
      },
    ],
    performance: {
      score: 100,
      trainsHandled: 0,
      onTimeCount: 0,
      delayedCount: 0,
      safetyViolationsAttempted: 0,
      routesAccepted: 0,
      routesRejected: 0,
    },
    tutorialActive,
    tutorialStep: tutorialActive ? 1 : 0,
    nextTrainSpawnSec: startSimTime + 3,
    nextFaultCheckSec: startSimTime + 95,
  };

  // Spawn an immediate first approaching train so the station feels alive immediately
  const firstSpawn = spawnTrainIntoState(state, 'UP', true);
  return firstSpawn.state;
}

function getSpawnIntervalSec(difficulty: DifficultyLevel, trafficPerHour: number): number {
  const base = difficulty === 'BEGINNER' ? 42 : difficulty === 'STANDARD' ? 30 : 21;
  const densityAdjust = Math.max(-5, Math.min(8, 12 - trafficPerHour));
  return Math.max(15, base + densityAdjust);
}

export function spawnTrainIntoState(
  state: SimulationState,
  forcedDirection?: 'UP' | 'DOWN',
  forcePassengerStop = false
): { state: SimulationState; spawnedTrain: ActiveTrain | null } {
  const isSingleLine =
    state.station.layoutType === 'SINGLE_LINE_CROSSING' ||
    state.station.platforms <= 3;

  const direction: 'UP' | 'DOWN' =
    forcedDirection ?? (Math.random() < 0.52 ? 'UP' : 'DOWN');

  const approachSegId = isSingleLine
    ? direction === 'UP'
      ? 'BLK_W_OUTER'
      : 'BLK_E_OUTER'
    : direction === 'UP'
    ? 'UP_APP_OUTER'
    : 'DN_APP_OUTER';

  const approachSeg = state.segments.find((s) => s.id === approachSegId);
  if (!approachSeg || approachSeg.occupiedByTrainId) {
    return { state, spawnedTrain: null };
  }

  // Filter catalog sensibly so tutorial/first train is an iconic Express/Vande Bharat
  const activeNums = new Set(state.trains.map((t) => t.number));
  const pool = INDIAN_TRAINS_CATALOG.filter((t) => {
    if (activeNums.has(t.number)) return false;
    if (forcePassengerStop && t.category === 'FREIGHT') return false;
    return true;
  });

  const template =
    (forcePassengerStop
      ? pool.find((t) => t.number === '12727') || pool[0]
      : pool[Math.floor(Math.random() * pool.length)]) || INDIAN_TRAINS_CATALOG[0];

  const isFreight = template.category === 'FREIGHT';
  const requiresStop = forcePassengerStop ? true : isFreight ? Math.random() < 0.45 : true;
  const delayMin =
    state.difficulty === 'BEGINNER' ? 0 : Math.random() < 0.35 ? Math.floor(Math.random() * 14) + 2 : 0;

  const trainId = `TRN-${template.number}-${Math.floor(state.simTimeSec)}`;
  const startProgress = 0.08;
  const x = approachSeg.x1 + (approachSeg.x2 - approachSeg.x1) * startProgress;
  const y = approachSeg.y1 + (approachSeg.y2 - approachSeg.y1) * startProgress;
  const angleRad = Math.atan2(approachSeg.y2 - approachSeg.y1, approachSeg.x2 - approachSeg.x1);

  const newTrain: ActiveTrain = {
    id: trainId,
    number: template.number,
    name: template.name,
    category: template.category,
    locoClass: template.locoClass,
    direction,
    origin: direction === 'UP' ? state.station.upCorridor.split('/')[0].trim() : template.origin,
    destination:
      direction === 'UP' ? state.station.downCorridor.split('/')[0].trim() : template.destination,
    maxSpeedKmh: template.maxSpeedKmh,
    currentSpeedKmh: Math.min(75, template.maxSpeedKmh * 0.7),
    lengthCoaches: template.lengthCoaches,
    scheduledArrivalSec: state.simTimeSec + 28,
    scheduledDepartureSec:
      state.simTimeSec + 28 + (requiresStop ? Math.max(16, template.defaultStopMinutes * 5) : 12),
    delayMinutes: delayMin,
    assignedPlatform: null,
    requiresStop,
    status: 'APPROACHING',
    currentSegmentId: approachSegId,
    segmentProgress: startProgress,
    routeSegmentQueue: [],
    lockedRouteId: null,
    dwellRemainingSec: requiresStop ? (state.tutorialActive ? 14 : 18 + template.defaultStopMinutes * 2) : 0,
    guardReadyReported: false,
    approachReported: false,
    hornPlayed: false,
    x,
    y,
    angleRad,
  };

  const nextSegments = state.segments.map((s) =>
    s.id === approachSegId ? { ...s, occupiedByTrainId: trainId } : s
  );

  const nextEvents: OperationalEvent[] = [
    {
      id: `ev-arr-${trainId}`,
      simTimeStr: formatSimTime(state.simTimeSec),
      severity: delayMin > 5 ? 'WARNING' : 'INFO',
      title: `Train ${newTrain.number} ${newTrain.name} Approaching (${direction})`,
      detail: `${newTrain.locoClass} · ${
        requiresStop ? 'Scheduled Halt' : 'Non-Stop Through Run'
      }${delayMin > 0 ? ` · Running ${delayMin} min late` : ''}.`,
    },
    ...state.events.slice(0, 35),
  ];

  let nextState: SimulationState = {
    ...state,
    segments: nextSegments,
    trains: [...state.trains, newTrain],
    selectedTrainId: state.selectedTrainId ?? trainId,
    events: nextEvents,
  };

  // AI immediately prepares a proposed route (NEVER activates it!)
  const proposal = generateRouteProposalForTrain(nextState, newTrain);
  if (proposal) {
    nextState = attachProposalToState(nextState, proposal);
  }

  return { state: nextState, spawnedTrain: newTrain };
}

function attachProposalToState(
  state: SimulationState,
  proposal: RouteProposal
): SimulationState {
  const nextSegments = state.segments.map((s) =>
    proposal.segmentIds.includes(s.id) ? { ...s, proposedByRouteId: proposal.id } : s
  );
  return {
    ...state,
    segments: nextSegments,
    proposals: [proposal, ...state.proposals.filter((p) => p.id !== proposal.id)],
    trains: state.trains.map((t) =>
      t.id === proposal.trainId && t.status === 'APPROACHING'
        ? { ...t, status: 'WAITING_ROUTE' }
        : t
    ),
  };
}

export function acceptRouteProposal(
  state: SimulationState,
  proposalId: string
): { state: SimulationState; ok: boolean; message: string } {
  const proposal = state.proposals.find((p) => p.id === proposalId && p.status === 'PROPOSED');
  if (!proposal) {
    return { state, ok: false, message: 'Route proposal is no longer pending.' };
  }

  const { nextState, result } = lockAcceptedRoute(state, proposal);
  if (!result.safe) {
    return {
      state: {
        ...state,
        lastInterlockingFeedback: {
          id: `fb-${Date.now()}`,
          timestamp: formatSimTime(state.simTimeSec),
          allowed: false,
          signalId: proposal.entrySignalId,
          requestedAspect: 'RED',
          reason: result.reason,
        },
      },
      ok: false,
      message: result.reason,
    };
  }

  const nextTutorialStep =
    nextState.tutorialActive && nextState.tutorialStep <= 3 ? 4 : nextState.tutorialStep;

  return {
    ok: true,
    message: `Route locked: ${proposal.summary}. Signal ${proposal.entrySignalId} is now unlocked for manual control.`,
    state: {
      ...nextState,
      tutorialStep: nextTutorialStep,
      events: [
        {
          id: `ev-lock-${proposal.id}`,
          simTimeStr: formatSimTime(nextState.simTimeSec),
          severity: 'INFO',
          title: `Route Locked for Train ${proposal.trainNumber}`,
          detail: `${proposal.summary}. Points locked; clear signal manually.`,
        },
        ...nextState.events.slice(0, 35),
      ],
    },
  };
}

export function rejectRouteProposal(
  state: SimulationState,
  proposalId: string
): {
  state: SimulationState;
  rejectedSummary: string;
  alternativeProposal: RouteProposal | null;
  explanation: string;
} {
  const proposal = state.proposals.find((p) => p.id === proposalId && p.status === 'PROPOSED');
  if (!proposal) {
    return {
      state,
      rejectedSummary: '',
      alternativeProposal: null,
      explanation: 'Proposal already processed.',
    };
  }

  const train = state.trains.find((t) => t.id === proposal.trainId);
  const clearedSegments = state.segments.map((s) =>
    s.proposedByRouteId === proposal.id ? { ...s, proposedByRouteId: null } : s
  );

  let nextState: SimulationState = {
    ...state,
    segments: clearedSegments,
    proposals: state.proposals.map((p) =>
      p.id === proposal.id ? { ...p, status: 'REJECTED' } : p
    ),
    performance: {
      ...state.performance,
      routesRejected: state.performance.routesRejected + 1,
    },
  };

  let alternativeProposal: RouteProposal | null = null;
  if (train) {
    const excluded = proposal.targetPlatform !== null ? [proposal.targetPlatform] : [];
    alternativeProposal = generateRouteProposalForTrain(nextState, train, excluded);
    if (alternativeProposal) {
      nextState = attachProposalToState(nextState, alternativeProposal);
    }
  }

  const explanation = alternativeProposal
    ? `Route to Platform ${proposal.targetPlatform ?? 'Main'} declined. AI recalculated safe alternative: ${alternativeProposal.summary}.`
    : `Route declined. No alternate clear platform is currently available — train will hold safely at RED Home Signal until a track clears.`;

  nextState = {
    ...nextState,
    events: [
      {
        id: `ev-rej-${proposal.id}`,
        simTimeStr: formatSimTime(nextState.simTimeSec),
        severity: 'WARNING',
        title: `Route Rejected for Train ${proposal.trainNumber}`,
        detail: explanation,
      },
      ...nextState.events.slice(0, 35),
    ],
  };

  return {
    state: nextState,
    rejectedSummary: proposal.summary,
    alternativeProposal,
    explanation,
  };
}

export function changeSignalAspect(
  state: SimulationState,
  signalId: string,
  targetAspect: SignalAspect
): { state: SimulationState; allowed: boolean; reason: string } {
  const { allowed, feedback } = evaluateSignalChange(state, signalId, targetAspect);

  if (!allowed) {
    return {
      allowed: false,
      reason: feedback.reason,
      state: {
        ...state,
        lastInterlockingFeedback: feedback,
        performance: {
          ...state.performance,
          safetyViolationsAttempted: state.performance.safetyViolationsAttempted + 1,
          score: Math.max(0, state.performance.score - 3),
        },
        events: [
          {
            id: `ev-il-${Date.now()}`,
            simTimeStr: formatSimTime(state.simTimeSec),
            severity: 'CRITICAL',
            title: `Interlocking Blocked ${targetAspect} on ${signalId}`,
            detail: feedback.reason,
          },
          ...state.events.slice(0, 35),
        ],
      },
    };
  }

  let nextTutorialStep = state.tutorialStep;
  if (state.tutorialActive && targetAspect !== 'RED') {
    if (state.tutorialStep === 4) nextTutorialStep = 5;
    else if (state.tutorialStep === 6) nextTutorialStep = 7;
  }

  const nextSignals = state.signals.map((s) =>
    s.id === signalId ? { ...s, aspect: targetAspect } : s
  );

  // If starter signal is cleared for a READY_FOR_DEPARTURE train, transition it to DEPARTING
  const sigObj = state.signals.find((s) => s.id === signalId);
  const nextTrains = state.trains.map((t) => {
    if (
      sigObj?.lockedRouteId &&
      t.lockedRouteId === sigObj.lockedRouteId &&
      targetAspect !== 'RED'
    ) {
      if (t.status === 'READY_FOR_DEPARTURE') {
        return { ...t, status: 'DEPARTING' as const };
      }
      if (t.status === 'WAITING_SIGNAL') {
        return {
          ...t,
          status: t.requiresStop ? ('ENTERING_STATION' as const) : ('THROUGH_PASS' as const),
        };
      }
    }
    return t;
  });

  return {
    allowed: true,
    reason: feedback.reason,
    state: {
      ...state,
      signals: nextSignals,
      trains: nextTrains,
      lastInterlockingFeedback: feedback,
      tutorialStep: nextTutorialStep,
    },
  };
}

/**
 * Advances the simulation by `dtRealSec` (already scaled by speedMultiplier).
 */
export function stepSimulation(
  prevState: SimulationState,
  dtSec: number
): { state: SimulationState; effects: SimTickSideEffect[] } {
  if (prevState.paused) {
    return { state: prevState, effects: [] };
  }

  let state: SimulationState = {
    ...prevState,
    simTimeSec: prevState.simTimeSec + dtSec,
  };
  const effects: SimTickSideEffect[] = [];

  // 1. Weather speed factor
  const weatherFactor =
    state.weather === 'CLEAR' ? 1.0 : state.weather === 'MONSOON_RAIN' ? 0.8 : 0.65;

  // 2. Periodically spawn new trains
  if (state.simTimeSec >= state.nextTrainSpawnSec) {
    const maxConcurrent =
      state.difficulty === 'BEGINNER' ? 3 : state.difficulty === 'STANDARD' ? 4 : 6;
    if (state.trains.length < maxConcurrent) {
      const { state: afterSpawn, spawnedTrain } = spawnTrainIntoState(state);
      state = afterSpawn;
      if (spawnedTrain) {
        effects.push({
          soundTrigger: 'CHIME',
          radioTrigger: {
            speaker: 'LOCO_PILOT',
            eventType: 'TRAIN_APPROACHING',
            trainNumber: spawnedTrain.number,
            trainName: spawnedTrain.name,
            weather: state.weather,
            extraContext: `Approaching from ${spawnedTrain.origin} in ${spawnedTrain.direction} direction`,
          } as SimTickSideEffect['radioTrigger'],
        });
      }
    }
    state = {
      ...state,
      nextTrainSpawnSec:
        state.simTimeSec +
        getSpawnIntervalSec(state.difficulty, state.station.trafficPerHour),
    };
  }

  // 3. Dynamic operational disruptions (Signal green bulb fault / delayed train notice)
  if (state.simTimeSec >= state.nextFaultCheckSec && !state.tutorialActive) {
    const faultChance =
      state.difficulty === 'BEGINNER' ? 0.15 : state.difficulty === 'STANDARD' ? 0.3 : 0.45;
    if (Math.random() < faultChance) {
      const healthySignals = state.signals.filter((s) => !s.greenAspectFault && s.aspect === 'RED');
      if (healthySignals.length > 0) {
        const targetSig = healthySignals[Math.floor(Math.random() * healthySignals.length)];
        state = {
          ...state,
          signals: state.signals.map((s) =>
            s.id === targetSig.id ? { ...s, greenAspectFault: true } : s
          ),
          events: [
            {
              id: `ev-fault-${Math.floor(state.simTimeSec)}`,
              simTimeStr: formatSimTime(state.simTimeSec),
              severity: 'WARNING',
              title: `Signal Lamp Fault on ${targetSig.name}`,
              detail:
                'GREEN aspect lamp fused. Only RED or YELLOW (Caution) can be cleared until Signal & Telecom crew replaces lamp.',
            },
            ...state.events.slice(0, 35),
          ],
        };
        effects.push({
          soundTrigger: 'ALERT',
          radioTrigger: {
            speaker: 'STATION_MASTER',
            eventType: 'SIGNAL_FAULT',
            signalName: targetSig.name,
            extraContext: 'Green lamp fused; instruct crews to operate on Yellow Caution aspect.',
          },
        });
      }
    } else {
      // Auto-repair any existing signal fault so station recovers naturally
      const faulted = state.signals.find((s) => s.greenAspectFault);
      if (faulted) {
        state = {
          ...state,
          signals: state.signals.map((s) =>
            s.id === faulted.id ? { ...s, greenAspectFault: false } : s
          ),
          events: [
            {
              id: `ev-rep-${Math.floor(state.simTimeSec)}`,
              simTimeStr: formatSimTime(state.simTimeSec),
              severity: 'INFO',
              title: `${faulted.name} Lamp Restored`,
              detail: 'S&T technician replaced fused GREEN aspect lamp. Full 3-aspect operation resumed.',
            },
            ...state.events.slice(0, 35),
          ],
        };
      }
    }
    state = {
      ...state,
      nextFaultCheckSec: state.simTimeSec + 75,
    };
  }

  // 4. Generate proposals for any waiting train that doesn't currently have a PROPOSED or ACCEPTED route
  for (const train of state.trains) {
    if (
      (train.status === 'APPROACHING' ||
        train.status === 'WAITING_ROUTE' ||
        train.status === 'READY_FOR_DEPARTURE') &&
      !train.lockedRouteId
    ) {
      const hasPending = state.proposals.some(
        (p) => p.trainId === train.id && p.status === 'PROPOSED'
      );
      if (!hasPending) {
        const prop = generateRouteProposalForTrain(state, train);
        if (prop) {
          state = attachProposalToState(state, prop);
        }
      }
    }
  }

  // 5. Update every active train
  const updatedTrains: ActiveTrain[] = [];
  let segments = [...state.segments];
  let signals = [...state.signals];
  let points = [...state.points];
  let platforms = [...state.platforms];
  let perf = { ...state.performance };
  const newEvents: OperationalEvent[] = [];
  let tutorialStep = state.tutorialStep;

  for (const t of state.trains) {
    let train = { ...t };
    const currentSeg = segments.find((s) => s.id === train.currentSegmentId);
    if (!currentSeg) continue;

    // Initial radio report if missed at spawn
    if (!train.approachReported && train.segmentProgress > 0.2) {
      train.approachReported = true;
      if (effects.length === 0) {
        effects.push({
          radioTrigger: {
            speaker: 'LOCO_PILOT',
            eventType: 'TRAIN_APPROACHING',
            trainNumber: train.number,
            trainName: train.name,
            extraContext: `Approaching outer Home signal in ${train.direction} direction.`,
          },
        });
      }
    }

    // Check if train is dwelling at a platform
    if (train.status === 'STOPPED_AT_PLATFORM') {
      train.currentSpeedKmh = 0;
      train.dwellRemainingSec = Math.max(0, train.dwellRemainingSec - dtSec);
      if (train.dwellRemainingSec <= 0) {
        train.status = 'READY_FOR_DEPARTURE';
        if (!train.guardReadyReported) {
          train.guardReadyReported = true;
          if (state.tutorialActive && tutorialStep === 5) {
            tutorialStep = 6;
          }
          effects.push({
            soundTrigger: 'CHIME',
            radioTrigger: {
              speaker: 'TRAIN_GUARD',
              eventType: 'READY_FOR_DEPARTURE',
              trainNumber: train.number,
              trainName: train.name,
              platformName: `Platform ${train.assignedPlatform ?? ''}`,
            },
          });
          newEvents.push({
            id: `ev-dep-req-${train.id}`,
            simTimeStr: formatSimTime(state.simTimeSec),
            severity: 'INFO',
            title: `Train ${train.number} Ready for Departure (PF-${train.assignedPlatform})`,
            detail: 'Train Guard confirmed all-right signal. Accept AI starter route and clear Starter Signal.',
          });
        }
      }
      updatedTrains.push(train);
      continue;
    }

    // Determine signal protecting exit of current segment
    const exitSignal = signals.find(
      (s) => s.segmentId === currentSeg.id && s.direction === train.direction
    );

    // Check if train must stop at platform center inside currentSeg
    const isStoppingOnThisPlatform =
      currentSeg.isPlatformTrack &&
      train.requiresStop &&
      train.assignedPlatform === currentSeg.platformNumber &&
      train.status === 'ENTERING_STATION';

    // Determine authorized speed
    let targetSpeedKmh = Math.min(train.maxSpeedKmh, currentSeg.speedLimitKmh) * weatherFactor;

    if (isStoppingOnThisPlatform) {
      if (train.segmentProgress >= 0.62) {
        train.segmentProgress = 0.62;
        train.currentSpeedKmh = 0;
        train.status = 'STOPPED_AT_PLATFORM';
        // Release approach locks behind train
        if (train.lockedRouteId) {
          const oldRouteId = train.lockedRouteId;
          segments = segments.map((s) =>
            s.lockedByRouteId === oldRouteId && s.id !== currentSeg.id
              ? { ...s, lockedByRouteId: null }
              : s
          );
          points = points.map((p) =>
            p.lockedByRouteId === oldRouteId ? { ...p, locked: false, lockedByRouteId: null } : p
          );
          signals = signals.map((s) =>
            s.lockedRouteId === oldRouteId ? { ...s, lockedRouteId: null, aspect: 'RED' } : s
          );
          train.lockedRouteId = null;
          train.routeSegmentQueue = [];
        }
        platforms = platforms.map((pf) =>
          pf.number === currentSeg.platformNumber
            ? { ...pf, occupiedByTrainId: train.id }
            : pf
        );
        newEvents.push({
          id: `ev-arrived-${train.id}`,
          simTimeStr: formatSimTime(state.simTimeSec),
          severity: 'INFO',
          title: `Train ${train.number} Berthed at Platform ${currentSeg.platformNumber}`,
          detail: `${train.name} halted safely at Platform ${currentSeg.platformNumber}. Passenger boarding underway.`,
        });
        updatedTrains.push(train);
        continue;
      } else if (train.segmentProgress > 0.28) {
        // Gentle braking curve into platform
        targetSpeedKmh = Math.min(targetSpeedKmh, 28);
      }
    } else if (exitSignal) {
      if (exitSignal.aspect === 'RED') {
        if (train.segmentProgress >= 0.85) {
          train.segmentProgress = 0.85;
          targetSpeedKmh = 0;
          train.currentSpeedKmh = 0;
          if (train.status === 'APPROACHING') {
            train.status = train.lockedRouteId ? 'WAITING_SIGNAL' : 'WAITING_ROUTE';
          }
        } else if (train.segmentProgress > 0.45) {
          targetSpeedKmh = Math.min(targetSpeedKmh, 25);
        }
      } else if (exitSignal.aspect === 'YELLOW') {
        targetSpeedKmh = Math.min(targetSpeedKmh, 42);
      }
    } else if (
      train.routeSegmentQueue.length === 0 &&
      currentSeg.nextSegmentIds.length > 0 &&
      !currentSeg.id.includes('DEP_OUTER') &&
      !currentSeg.id.includes('BLK_E_OUTER') &&
      !currentSeg.id.includes('BLK_W_OUTER')
    ) {
      // No route beyond current segment
      if (train.segmentProgress >= 0.85) {
        train.segmentProgress = 0.85;
        targetSpeedKmh = 0;
        train.currentSpeedKmh = 0;
      }
    }

    // Play loco horn once when cleared past RED
    if (
      !train.hornPlayed &&
      exitSignal &&
      exitSignal.aspect !== 'RED' &&
      train.segmentProgress > 0.55
    ) {
      train.hornPlayed = true;
      effects.push({ soundTrigger: 'HORN' });
    }

    // Smooth acceleration / deceleration
    const accelRate = 28; // km/h per sim second
    if (train.currentSpeedKmh < targetSpeedKmh) {
      train.currentSpeedKmh = Math.min(targetSpeedKmh, train.currentSpeedKmh + accelRate * dtSec);
    } else if (train.currentSpeedKmh > targetSpeedKmh) {
      train.currentSpeedKmh = Math.max(targetSpeedKmh, train.currentSpeedKmh - accelRate * 1.4 * dtSec);
    }

    // Advance along segment (scale km/h to segment progress cleanly for satisfying visual pacing)
    const segLenPx = Math.hypot(currentSeg.x2 - currentSeg.x1, currentSeg.y2 - currentSeg.y1);
    const speedPxPerSec = (train.currentSpeedKmh * 0.58 * 200) / Math.max(100, segLenPx);
    const deltaProg = (speedPxPerSec * dtSec) / Math.max(1, segLenPx / 100);
    // Normalized readable visual speed: ~6 seconds per 190px block at 100 km/h
    const normalizedStep = ((train.currentSpeedKmh / 100) * 32 * dtSec) / Math.max(80, segLenPx);
    train.segmentProgress += Math.max(0, normalizedStep || deltaProg * 0.01);

    // Transition to next segment in routeSegmentQueue
    if (train.segmentProgress >= 1.0) {
      const nextSegId = train.routeSegmentQueue.shift();
      if (nextSegId) {
        // Release previous segment & reset exit signal behind train to RED
        segments = segments.map((s) => {
          if (s.id === currentSeg.id) {
            return { ...s, occupiedByTrainId: null, lockedByRouteId: null };
          }
          if (s.id === nextSegId) {
            return { ...s, occupiedByTrainId: train.id };
          }
          return s;
        });

        platforms = platforms.map((pf) =>
          pf.occupiedByTrainId === train.id && nextSegId !== pf.segmentId
            ? { ...pf, occupiedByTrainId: null }
            : pf
        );

        if (exitSignal && exitSignal.aspect !== 'RED') {
          signals = signals.map((s) =>
            s.id === exitSignal.id
              ? { ...s, aspect: 'RED', lockedRouteId: null }
              : s
          );
        }

        // Unlock points belonging to passed segment if not needed anymore
        if (train.lockedRouteId) {
          const stillNeedsPoints = train.routeSegmentQueue.length > 1;
          if (!stillNeedsPoints) {
            const rid = train.lockedRouteId;
            points = points.map((p) =>
              p.lockedByRouteId === rid ? { ...p, locked: false, lockedByRouteId: null } : p
            );
          }
        }

        train.currentSegmentId = nextSegId;
        train.segmentProgress = 0.02;
        train.hornPlayed = false;

        if (
          nextSegId.includes('DEP_OUTER') ||
          (train.status === 'DEPARTING' &&
            (nextSegId === 'BLK_E_OUTER' || nextSegId === 'BLK_W_OUTER'))
        ) {
          train.status = 'DEPARTING';
        }
      } else {
        // Train has exited the outer departure block!
        const isDepartureComplete =
          train.status === 'DEPARTING' || train.status === 'THROUGH_PASS';

        if (isDepartureComplete) {
          segments = segments.map((s) =>
            s.id === currentSeg.id
              ? { ...s, occupiedByTrainId: null, lockedByRouteId: null }
              : s
          );
          if (train.lockedRouteId) {
            const rid = train.lockedRouteId;
            points = points.map((p) =>
              p.lockedByRouteId === rid ? { ...p, locked: false, lockedByRouteId: null } : p
            );
          }

          const onTime = train.delayMinutes <= 3;
          perf.trainsHandled += 1;
          if (onTime) perf.onTimeCount += 1;
          else perf.delayedCount += 1;
          perf.score += onTime ? 25 : 15;

          if (state.tutorialActive && tutorialStep >= 6) {
            tutorialStep = 8; // Completed tutorial!
          }

          newEvents.push({
            id: `ev-clr-${train.id}`,
            simTimeStr: formatSimTime(state.simTimeSec),
            severity: 'INFO',
            title: `Train ${train.number} Cleared Section Safely`,
            detail: `${train.name} departed ${state.station.code} cleanly (+${onTime ? 25 : 15} pts).`,
          });

          effects.push({
            radioTrigger: {
              speaker: 'STATION_MASTER',
              eventType: 'TRAIN_CLEARED',
              trainNumber: train.number,
              trainName: train.name,
            },
          });
          continue; // Remove cleared train from active list
        } else {
          train.segmentProgress = 0.92;
          train.currentSpeedKmh = 0;
        }
      }
    }

    // Recompute x, y, angle on active segment
    const activeSeg = segments.find((s) => s.id === train.currentSegmentId) ?? currentSeg;
    train.x = activeSeg.x1 + (activeSeg.x2 - activeSeg.x1) * train.segmentProgress;
    train.y = activeSeg.y1 + (activeSeg.y2 - activeSeg.y1) * train.segmentProgress;
    train.angleRad = Math.atan2(activeSeg.y2 - activeSeg.y1, activeSeg.x2 - activeSeg.x1);

    updatedTrains.push(train);
  }

  return {
    effects,
    state: {
      ...state,
      segments,
      signals,
      points,
      platforms,
      trains: updatedTrains,
      performance: perf,
      tutorialStep,
      events: [...newEvents, ...state.events].slice(0, 40),
    },
  };
}
