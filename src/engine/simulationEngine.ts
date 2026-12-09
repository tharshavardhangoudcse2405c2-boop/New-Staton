import { INDIAN_TRAINS_CATALOG } from '../data/trains';
import { buildStationYard } from './trackBuilder';
import {
  ActiveIncident,
  ActiveTrain,
  DifficultyLevel,
  OperationalEvent,
  RadioCharacter,
  ScenarioDefinition,
  SignalAspect,
  SimulationState,
  StationDefinition,
  StationTrainService,
  TimeOfDay,
  TimetableEntry,
  UpcomingStopInfo,
  WeatherCondition,
} from './types';
import {
  evaluateSignalChange,
  formatSimTime,
  lockAcceptedRoute,
} from './safetyEngine';
import {
  generateRouteProposalForTrain,
  getTrainPriorityRank,
} from './routePlannerAI';

export interface SimTickSideEffect {
  radioTrigger?: {
    speaker: RadioCharacter;
    eventType: string;
    trainNumber?: string;
    trainName?: string;
    platformName?: string;
    signalName?: string;
    signalAspect?: SignalAspect;
    weather?: WeatherCondition;
    delayMinutes?: number;
    speedLimitKmh?: number;
    extraContext?: string;
  };
  announcementTrigger?: {
    eventType: 'ARRIVING' | 'DELAYED' | 'DEPARTING' | 'PLATFORM_CHANGE' | 'EMERGENCY';
    trainNumber: string;
    trainName: string;
    platformNumber?: number;
    delayMinutes?: number;
    origin?: string;
    destination?: string;
    extraContext?: string;
  };
  soundTrigger?: 'HORN' | 'CHIME' | 'POINT_LOCK' | 'ALERT' | 'BRAKE';
}

export interface SpawnTrainOptions {
  forcedTemplateNumber?: string;
  forcedRequiresStop?: boolean;
  forcedSegmentId?: string;
}

function getStartSecondsForTimeOfDay(tod: TimeOfDay): number {
  switch (tod) {
    case 'MORNING':
      return 8 * 3600 + 30 * 60;
    case 'AFTERNOON':
      return 14 * 3600 + 15 * 60;
    case 'EVENING':
      return 18 * 3600 + 30 * 60;
    case 'NIGHT':
      return 23 * 3600 + 10 * 60;
  }
}

function buildUpcomingStops(
  station: StationDefinition,
  direction: 'UP' | 'DOWN',
  requiresStop: boolean,
  destinationName: string
): UpcomingStopInfo[] {
  const prevRaw =
    direction === 'UP'
      ? station.upCorridor.split('/')[0].trim()
      : station.downCorridor.split('/')[0].trim();
  const nextRaw =
    direction === 'UP'
      ? station.downCorridor.split('/')[0].trim()
      : station.upCorridor.split('/')[0].trim();

  const stops: UpcomingStopInfo[] = [
    {
      stationCode: station.code,
      stationName: `${station.name} (Current)`,
      scheduledStop: requiresStop,
    },
  ];

  if (nextRaw && nextRaw !== station.name) {
    stops.push({
      stationCode: nextRaw.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, '') || 'NXT',
      stationName: nextRaw,
      scheduledStop: true,
    });
  }

  if (destinationName && destinationName !== nextRaw) {
    stops.push({
      stationCode: destinationName.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, '') || 'DST',
      stationName: `${destinationName} (Terminus)`,
      scheduledStop: true,
    });
  } else if (prevRaw && stops.length < 2) {
    stops.push({
      stationCode: 'TER',
      stationName: `${prevRaw} Corridor`,
      scheduledStop: true,
    });
  }

  return stops;
}

export function createInitialSimulationState(
  station: StationDefinition,
  difficulty: DifficultyLevel,
  weather: WeatherCondition = 'CLEAR',
  tutorialActive = false,
  timeOfDay: TimeOfDay = 'MORNING',
  scenario: ScenarioDefinition | null = null,
  stationServices?: StationTrainService[],
  servicesMeta?: { dataSource?: string; lastUpdatedDate?: string }
): SimulationState {
  const yard = buildStationYard(station);
  const startSimTime = getStartSecondsForTimeOfDay(timeOfDay);
  const hasRealServices = Boolean(stationServices && stationServices.length > 0);

  // Build upcoming timetable entries from station-specific verified/distributed services (or offline fallback for unit tests)
  const initialTimetable: TimetableEntry[] = hasRealServices
    ? stationServices!.slice(0, 8).map((svc, idx) => ({
        id: `TT-INIT-${svc.number}`,
        trainNumber: svc.number,
        trainName: svc.name,
        category: svc.category,
        direction: svc.direction,
        origin: svc.origin,
        destination: svc.destination,
        scheduledArrivalSec: startSimTime + (idx + 1) * 35,
        scheduledDepartureSec:
          startSimTime + (idx + 1) * 35 + (svc.requiresStop ? Math.max(18, svc.defaultStopMinutes * 4) : 10),
        platformNumber: null,
        delayMinutes: scenario?.delayBiasMinutes ? (idx % 2 === 0 ? scenario.delayBiasMinutes : 0) : 0,
        status: 'ON_TIME',
        isSimulatedSchedule: svc.isSimulatedService,
        isSimulatedService: svc.isSimulatedService,
        dataSource: svc.dataSource,
        lastUpdatedDate: svc.lastUpdatedDate,
        requiresStop: svc.requiresStop,
        viaSummary: `${svc.previousStationName} -> ${station.name} -> ${svc.nextStationName}`,
      }))
    : INDIAN_TRAINS_CATALOG.slice(0, 6).map((tpl, idx) => ({
        id: `TT-INIT-${tpl.number}`,
        trainNumber: tpl.number,
        trainName: tpl.name,
        category: tpl.category,
        direction: idx % 2 === 0 ? 'UP' : 'DOWN',
        origin: tpl.origin,
        destination: tpl.destination,
        scheduledArrivalSec: startSimTime + (idx + 1) * 35,
        scheduledDepartureSec: startSimTime + (idx + 1) * 35 + Math.max(18, tpl.defaultStopMinutes * 4),
        platformNumber: null,
        delayMinutes: scenario?.delayBiasMinutes ? (idx % 2 === 0 ? scenario.delayBiasMinutes : 0) : 0,
        status: 'ON_TIME',
        isSimulatedSchedule: true,
        isSimulatedService: true,
        dataSource: 'Offline Simulation Catalog',
        lastUpdatedDate: '2026-04-01',
        requiresStop: tpl.category !== 'FREIGHT',
      }));

  const state: SimulationState = {
    station,
    scenario,
    difficulty,
    weather,
    timeOfDay,
    simTimeSec: startSimTime,
    speedMultiplier: 1,
    paused: false,
    segments: yard.segments,
    points: yard.points,
    signals: yard.signals,
    platforms: yard.platforms,
    trains: [],
    timetable: initialTimetable,
    proposals: [],
    rejectedProposalsByTrain: {},
    completedTrainLogs: [],
    incidents: [],
    signalHistory: [],
    selectedTrainId: null,
    selectedSignalId: null,
    lastInterlockingFeedback: null,
    events: [
      {
        id: `ev-init-${Date.now()}`,
        simTimeStr: formatSimTime(startSimTime),
        severity: 'INFO',
        title: scenario
          ? `Scenario Started: ${scenario.title}`
          : `Shift Commenced at ${station.name} (${station.code})`,
        detail: `${station.zone} · ${station.platforms} Platforms · ${difficulty} Mode${
          hasRealServices ? ` · ${stationServices!.length} station-specific services loaded` : ''
        }. Review AI routes and control signals manually.`,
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
      incidentsResolved: 0,
      totalWaitingSec: 0,
    },
    tutorialActive,
    tutorialStep: tutorialActive ? 1 : 0,
    nextTrainSpawnSec: startSimTime + 4,
    nextFaultCheckSec: startSimTime + (scenario?.id === 'emergency-ops' ? 35 : 75),
    ohePowerOk: true,
    stationServices: stationServices ?? [],
    nextServiceCursor: 0,
    servicesDataSource: servicesMeta?.dataSource ?? (hasRealServices ? stationServices![0].dataSource : 'Offline Simulation Catalog'),
    servicesLastUpdatedDate: servicesMeta?.lastUpdatedDate ?? '2026-04-01',
  };

  const firstSpawn = spawnTrainIntoState(state, 'UP', true);
  return firstSpawn.state;
}

function getSpawnIntervalSec(
  difficulty: DifficultyLevel,
  trafficPerHour: number,
  scenario: ScenarioDefinition | null
): number {
  const base =
    difficulty === 'BEGINNER'
      ? 40
      : difficulty === 'INTERMEDIATE'
      ? 31
      : difficulty === 'ADVANCED'
      ? 24
      : 19;
  const densityAdjust = Math.max(-5, Math.min(8, 12 - trafficPerHour));
  const mult = scenario ? 1 / Math.max(0.7, scenario.trafficMultiplier) : 1;
  return Math.max(13, Math.round((base + densityAdjust) * mult));
}

export function spawnTrainIntoState(
  state: SimulationState,
  forcedDirection?: 'UP' | 'DOWN',
  forcePassengerStop = false,
  options?: SpawnTrainOptions
): { state: SimulationState; spawnedTrain: ActiveTrain | null } {
  const isSingleLine =
    state.station.layoutType === 'SINGLE_LINE_CROSSING' || state.station.platforms <= 3;

  const activeNums = new Set(state.trains.map((t) => t.number));
  const stationServices = state.stationServices ?? [];

  // Select station-specific service if available & not overridden by forcedTemplateNumber from legacy unit tests
  let selectedService: StationTrainService | null = null;
  let nextCursor = state.nextServiceCursor ?? 0;

  if (options?.forcedTemplateNumber) {
    selectedService =
      stationServices.find((s) => s.number === options.forcedTemplateNumber) ?? null;
  } else if (stationServices.length > 0) {
    const candidates = stationServices.filter((s) => {
      if (activeNums.has(s.number)) return false;
      if (forcePassengerStop && (s.category === 'FREIGHT' || !s.requiresStop)) return false;
      if (forcedDirection && s.direction !== forcedDirection) return false;
      return true;
    });

    const fallbackCandidates =
      candidates.length > 0
        ? candidates
        : stationServices.filter((s) => {
            if (activeNums.has(s.number)) return false;
            if (forcePassengerStop && s.category === 'FREIGHT') return false;
            return true;
          });

    if (fallbackCandidates.length > 0) {
      if (state.scenario?.freightBias && Math.random() < 0.45) {
        selectedService =
          fallbackCandidates.find((s) => s.category === 'FREIGHT' || s.category === 'SUPERFAST') ??
          fallbackCandidates[0];
      } else {
        // Walk from cursor to ensure distinct trains rotate smoothly without immediate repetition
        const startIdx = nextCursor % fallbackCandidates.length;
        selectedService = fallbackCandidates[startIdx];
        nextCursor = (nextCursor + 1) % Math.max(1, stationServices.length);
      }
    }
  }

  const fallbackPool = INDIAN_TRAINS_CATALOG.filter((t) => {
    if (options?.forcedTemplateNumber && t.number === options.forcedTemplateNumber) return true;
    if (activeNums.has(t.number)) return false;
    if (forcePassengerStop && t.category === 'FREIGHT') return false;
    if (state.scenario?.freightBias && Math.random() < 0.55) {
      return t.category === 'FREIGHT' || t.category === 'SUPERFAST' || t.category === 'VANDE_BHARAT';
    }
    return true;
  });

  const fallbackTpl =
    (options?.forcedTemplateNumber
      ? INDIAN_TRAINS_CATALOG.find((t) => t.number === options.forcedTemplateNumber)
      : undefined) ||
    (forcePassengerStop
      ? fallbackPool.find((t) => t.number === '12727') || fallbackPool[0]
      : fallbackPool[Math.floor(Math.random() * fallbackPool.length)]) ||
    INDIAN_TRAINS_CATALOG[0];

  const direction: 'UP' | 'DOWN' =
    forcedDirection ?? selectedService?.direction ?? (Math.random() < 0.52 ? 'UP' : 'DOWN');

  // Support multi-berth outer approach & designated holding tracks so multiple trains can wait outside independently
  const candidateApproachSegIds = options?.forcedSegmentId
    ? [options.forcedSegmentId]
    : isSingleLine
    ? direction === 'UP'
      ? ['BLK_W_OUTER', 'BLK_W_PRE', 'BLK_W_HOLD']
      : ['BLK_E_OUTER', 'BLK_E_PRE', 'BLK_E_HOLD']
    : direction === 'UP'
    ? ['UP_APP_OUTER', 'UP_APP_PRE', 'UP_HOLD_OUTER']
    : ['DN_APP_OUTER', 'DN_APP_PRE', 'DN_HOLD_OUTER'];

  const approachSeg = candidateApproachSegIds
    .map((id) => state.segments.find((s) => s.id === id))
    .find((s) => s && !s.occupiedByTrainId && !s.obstructed);

  if (!approachSeg) {
    return { state, spawnedTrain: null };
  }
  const approachSegId = approachSeg.id;

  const trainNum = selectedService ? selectedService.number : fallbackTpl.number;
  const trainName = selectedService ? selectedService.name : fallbackTpl.name;
  const trainCategory = selectedService ? selectedService.category : fallbackTpl.category;
  const trainLoco = selectedService ? selectedService.locoClass : fallbackTpl.locoClass;
  const trainMaxSpeed = selectedService ? selectedService.maxSpeedKmh : fallbackTpl.maxSpeedKmh;
  const trainCoaches = selectedService ? selectedService.lengthCoaches : fallbackTpl.lengthCoaches;
  const trainDefaultStopMin = selectedService
    ? selectedService.defaultStopMinutes
    : fallbackTpl.defaultStopMinutes;

  const isPremiumExpress =
    trainCategory === 'VANDE_BHARAT' ||
    trainCategory === 'RAJDHANI' ||
    trainCategory === 'SHATABDI' ||
    trainCategory === 'DURONTO' ||
    trainCategory === 'SUPERFAST';
  const defaultRequiresStop = selectedService
    ? selectedService.requiresStop
    : state.station.stationCategory === 'HALT' && (isPremiumExpress || trainCategory === 'FREIGHT')
    ? false
    : trainCategory === 'FREIGHT'
    ? false
    : true;

  const requiresStop =
    options?.forcedRequiresStop !== undefined
      ? options.forcedRequiresStop
      : forcePassengerStop
      ? true
      : defaultRequiresStop;

  const baseDelay = state.scenario?.delayBiasMinutes ?? 0;
  const delayMin =
    state.difficulty === 'BEGINNER'
      ? 0
      : baseDelay > 0
      ? Math.max(0, baseDelay + Math.floor(Math.random() * 6) - 2)
      : Math.random() < 0.32
      ? Math.floor(Math.random() * 12) + 2
      : 0;

  const trainId = `TRN-${trainNum}-${Math.floor(state.simTimeSec)}-${state.trains.length}`;
  const startProgress = 0.08;
  const x = approachSeg.x1 + (approachSeg.x2 - approachSeg.x1) * startProgress;
  const y = approachSeg.y1 + (approachSeg.y2 - approachSeg.y1) * startProgress;
  const angleRad = Math.atan2(approachSeg.y2 - approachSeg.y1, approachSeg.x2 - approachSeg.x1);

  const schedArr = state.simTimeSec + 25;
  const schedDep = schedArr + (requiresStop ? Math.max(16, trainDefaultStopMin * 4) : 12);
  const initialSpeed = Math.min(80, trainMaxSpeed * 0.72);
  const simTimeStr = formatSimTime(state.simTimeSec);
  const originName = selectedService
    ? selectedService.origin
    : direction === 'UP'
    ? state.station.upCorridor.split('/')[0].trim()
    : fallbackTpl.origin;
  const destinationName = selectedService
    ? selectedService.destination
    : direction === 'UP'
    ? state.station.downCorridor.split('/')[0].trim()
    : fallbackTpl.destination;

  const upcomingStops: UpcomingStopInfo[] = selectedService
    ? selectedService.routeSequence.map((rs) => ({
        stationCode: rs.stationCode,
        stationName:
          rs.stationCode === state.station.code
            ? `${rs.stationName} (Current)`
            : rs.stationName,
        scheduledStop:
          rs.stationCode === state.station.code ? requiresStop : rs.scheduledStop,
      }))
    : buildUpcomingStops(state.station, direction, requiresStop, destinationName);

  const isSpawnedInHoldOrPre =
    approachSegId.includes('PRE') || approachSegId.includes('HOLD');

  const newTrain: ActiveTrain = {
    id: trainId,
    number: trainNum,
    name: trainName,
    category: trainCategory,
    locoClass: trainLoco,
    direction,
    origin: originName,
    destination: destinationName,
    maxSpeedKmh: trainMaxSpeed,
    currentSpeedKmh: initialSpeed,
    lengthCoaches: trainCoaches,
    priorityRank: getTrainPriorityRank(trainCategory),
    scheduledArrivalSec: schedArr,
    estimatedArrivalSec: schedArr + delayMin * 60,
    scheduledDepartureSec: schedDep,
    delayMinutes: delayMin,
    assignedPlatform: null,
    requiresStop,
    status: 'APPROACHING',
    currentSegmentId: approachSegId,
    segmentProgress: startProgress,
    routeSegmentQueue: [],
    lockedRouteId: null,
    dwellRemainingSec: requiresStop
      ? state.tutorialActive
        ? 14
        : 16 + Math.max(2, trainDefaultStopMin) * 2
      : 0,
    holdingSinceSimSec: isSpawnedInHoldOrPre ? state.simTimeSec : null,
    holdingReason: isSpawnedInHoldOrPre
      ? 'Outer approach occupied — staged outside station limits'
      : null,
    holdingLocationLabel: isSpawnedInHoldOrPre ? approachSeg.label : null,
    overtakeHoldUntilSec: null,
    overtakeTargetTrainNumber: null,
    upcomingStops,
    routeSequence: selectedService?.routeSequence,
    previousStationName: selectedService?.previousStationName,
    nextStationName: selectedService?.nextStationName,
    isSimulatedService: selectedService ? selectedService.isSimulatedService : true,
    dataSource: selectedService?.dataSource ?? 'Offline Simulation Catalog',
    lastUpdatedDate: selectedService?.lastUpdatedDate ?? '2026-04-01',
    movementHistory: [
      {
        simTimeStr,
        event: isSpawnedInHoldOrPre
          ? `Staged outside on ${approachSeg.label}`
          : `Approaching ${state.station.code} outer section${
              selectedService?.previousStationName ? ` (from ${selectedService.previousStationName})` : ''
            }`,
        segmentLabel: approachSeg.label,
        speedKmh: Math.round(initialSpeed),
      },
    ],
    guardReadyReported: false,
    approachReported: false,
    hornPlayed: false,
    brokenDown: false,
    x,
    y,
    angleRad,
  };

  const nextSegments = state.segments.map((s) =>
    s.id === approachSegId ? { ...s, occupiedByTrainId: trainId } : s
  );

  // Upsert timetable entry
  const existingTTIdx = state.timetable.findIndex((tt) => tt.trainNumber === newTrain.number);
  const newTTEntry: TimetableEntry = {
    id: `TT-${trainId}`,
    trainNumber: newTrain.number,
    trainName: newTrain.name,
    category: newTrain.category,
    direction: newTrain.direction,
    origin: newTrain.origin,
    destination: newTrain.destination,
    scheduledArrivalSec: schedArr,
    scheduledDepartureSec: schedDep,
    platformNumber: null,
    delayMinutes: delayMin,
    status: delayMin > 3 ? 'DELAYED' : 'APPROACHING',
    isSimulatedSchedule: newTrain.isSimulatedService ?? true,
    isSimulatedService: newTrain.isSimulatedService ?? true,
    dataSource: newTrain.dataSource,
    lastUpdatedDate: newTrain.lastUpdatedDate,
    requiresStop,
    viaSummary: selectedService
      ? `${selectedService.previousStationName} -> ${state.station.name} -> ${selectedService.nextStationName}`
      : undefined,
  };
  const nextTimetable =
    existingTTIdx >= 0
      ? state.timetable.map((tt, idx) => (idx === existingTTIdx ? newTTEntry : tt))
      : [newTTEntry, ...state.timetable].slice(0, 14);

  const nextEvents: OperationalEvent[] = [
    {
      id: `ev-arr-${trainId}`,
      simTimeStr,
      severity: delayMin > 5 ? 'WARNING' : 'INFO',
      title: `Train ${newTrain.number} ${newTrain.name} Approaching (${direction})`,
      detail: `${newTrain.locoClass} · ${
        requiresStop ? 'Scheduled Halt' : 'Non-Stop Through Run'
      }${delayMin > 0 ? ` · Running ${delayMin} min late` : ''} · ${approachSeg.label}.`,
    },
    ...state.events.slice(0, 35),
  ];

  let nextState: SimulationState = {
    ...state,
    segments: nextSegments,
    trains: [...state.trains, newTrain],
    timetable: nextTimetable,
    selectedTrainId: state.selectedTrainId ?? trainId,
    events: nextEvents,
    nextServiceCursor: nextCursor,
  };

  const proposal = generateRouteProposalForTrain(nextState, newTrain);
  if (proposal) {
    nextState = attachProposalToState(nextState, proposal);
  }

  return { state: nextState, spawnedTrain: newTrain };
}

function attachProposalToState(
  state: SimulationState,
  proposal: NonNullable<ReturnType<typeof generateRouteProposalForTrain>>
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

  const nextTimetable = nextState.timetable.map((tt) =>
    tt.trainNumber === proposal.trainNumber
      ? { ...tt, platformNumber: proposal.targetPlatform ?? tt.platformNumber }
      : tt
  );

  return {
    ok: true,
    message: `Route locked: ${proposal.summary}. Signal ${proposal.entrySignalId} unlocked for manual control.`,
    state: {
      ...nextState,
      timetable: nextTimetable,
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
  alternativeProposal: ReturnType<typeof generateRouteProposalForTrain>;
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

  const timeStr = formatSimTime(state.simTimeSec);
  const sigKey =
    proposal.signatureKey ?? `${proposal.purpose}:${proposal.targetPlatform ?? 'NONE'}`;
  const prevRejected = state.rejectedProposalsByTrain[proposal.trainId] ?? [];
  const updatedRejectedForTrain = prevRejected.includes(sigKey)
    ? prevRejected
    : [...prevRejected, sigKey];

  const clearedSegments = state.segments.map((s) =>
    s.proposedByRouteId === proposal.id ? { ...s, proposedByRouteId: null } : s
  );

  // Rejected train immediately halts safely and never gets auto-activated or overridden by priority
  const haltedTrains = state.trains.map((t) => {
    if (t.id !== proposal.trainId) return t;
    const segLabel =
      state.segments.find((s) => s.id === t.currentSegmentId)?.label ?? t.currentSegmentId;
    return {
      ...t,
      status: t.status === 'APPROACHING' ? ('WAITING_ROUTE' as const) : t.status,
      currentSpeedKmh: 0,
      lockedRouteId: null,
      routeSegmentQueue: [],
      holdingSinceSimSec: t.holdingSinceSimSec ?? state.simTimeSec,
      holdingLocationLabel: t.holdingLocationLabel ?? segLabel,
      holdingReason: `Route rejected by Station Master (${proposal.summary})`,
      movementHistory: [
        ...t.movementHistory,
        {
          simTimeStr: timeStr,
          event: `Route rejected: ${proposal.summary} — train held safely`,
          segmentLabel: segLabel,
          speedKmh: 0,
        },
      ],
    };
  });

  let nextState: SimulationState = {
    ...state,
    segments: clearedSegments,
    trains: haltedTrains,
    proposals: state.proposals.map((p) =>
      p.id === proposal.id ? { ...p, status: 'REJECTED' } : p
    ),
    rejectedProposalsByTrain: {
      ...state.rejectedProposalsByTrain,
      [proposal.trainId]: updatedRejectedForTrain,
    },
    performance: {
      ...state.performance,
      routesRejected: state.performance.routesRejected + 1,
    },
  };

  const train = nextState.trains.find((t) => t.id === proposal.trainId);
  let alternativeProposal: ReturnType<typeof generateRouteProposalForTrain> = null;
  if (train) {
    const excluded = proposal.targetPlatform !== null ? [proposal.targetPlatform] : [];
    alternativeProposal = generateRouteProposalForTrain(
      nextState,
      train,
      excluded,
      updatedRejectedForTrain
    );
    if (alternativeProposal) {
      nextState = attachProposalToState(nextState, alternativeProposal);
    }
  }

  const explanation = alternativeProposal
    ? `Route declined (${proposal.summary}). AI proposed safe alternative: ${alternativeProposal.summary}.`
    : `Route declined. Train ${proposal.trainNumber} remains safely stopped outside signals; no alternate route proposed unless tracks change or you re-request AI routing.`;

  nextState = {
    ...nextState,
    events: [
      {
        id: `ev-rej-${proposal.id}`,
        simTimeStr: timeStr,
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

export function requestAlternateRouteProposal(
  state: SimulationState,
  trainId: string
): { state: SimulationState; proposal: ReturnType<typeof generateRouteProposalForTrain> } {
  const train = state.trains.find((t) => t.id === trainId);
  if (!train || train.lockedRouteId || train.brokenDown) {
    return { state, proposal: null };
  }

  const nextRejectedMap = { ...state.rejectedProposalsByTrain };
  delete nextRejectedMap[trainId];

  const cleanState: SimulationState = {
    ...state,
    rejectedProposalsByTrain: nextRejectedMap,
  };

  const hasPending = cleanState.proposals.some(
    (p) => p.trainId === trainId && p.status === 'PROPOSED'
  );
  if (hasPending) {
    return { state: cleanState, proposal: null };
  }

  const proposal = generateRouteProposalForTrain(cleanState, train, [], []);
  if (!proposal) {
    return { state: cleanState, proposal: null };
  }

  return {
    state: attachProposalToState(cleanState, proposal),
    proposal,
  };
}

export function changeSignalAspect(
  state: SimulationState,
  signalId: string,
  targetAspect: SignalAspect
): { state: SimulationState; allowed: boolean; reason: string } {
  const { allowed, feedback } = evaluateSignalChange(state, signalId, targetAspect);
  const sigObj = state.signals.find((s) => s.id === signalId);
  const timeStr = formatSimTime(state.simTimeSec);

  const historyEntry = {
    id: `sh-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    simTimeStr: timeStr,
    signalId,
    signalName: sigObj?.name ?? signalId,
    requestedAspect: targetAspect,
    allowed,
    reason: feedback.reason,
  };

  if (!allowed) {
    return {
      allowed: false,
      reason: feedback.reason,
      state: {
        ...state,
        lastInterlockingFeedback: feedback,
        signalHistory: [historyEntry, ...state.signalHistory].slice(0, 30),
        performance: {
          ...state.performance,
          safetyViolationsAttempted: state.performance.safetyViolationsAttempted + 1,
          score: Math.max(0, state.performance.score - 3),
        },
        events: [
          {
            id: `ev-il-${Date.now()}`,
            simTimeStr: timeStr,
            severity: 'CRITICAL',
            title: `Interlocking Blocked ${targetAspect} on ${sigObj?.name ?? signalId}`,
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

  const activeRoute = sigObj?.lockedRouteId
    ? state.proposals.find((p) => p.id === sigObj.lockedRouteId && p.status === 'ACCEPTED')
    : undefined;

  const nextTrains = state.trains.map((t) => {
    if (
      sigObj?.lockedRouteId &&
      t.lockedRouteId === sigObj.lockedRouteId &&
      targetAspect !== 'RED'
    ) {
      const segLabel =
        state.segments.find((s) => s.id === t.currentSegmentId)?.label ?? t.currentSegmentId;
      const moveLog = {
        simTimeStr: timeStr,
        event: `Signal ${sigObj.name} cleared to ${targetAspect}`,
        segmentLabel: segLabel,
        speedKmh: Math.round(t.currentSpeedKmh),
      };

      if (t.status === 'READY_FOR_DEPARTURE') {
        return {
          ...t,
          status: 'DEPARTING' as const,
          holdingReason: null,
          movementHistory: [...t.movementHistory, moveLog],
        };
      }
      if (t.status === 'WAITING_SIGNAL') {
        const nextStatus =
          activeRoute?.purpose === 'HOLD_OUTSIDE'
            ? ('ENTERING_STATION' as const)
            : activeRoute?.purpose === 'THROUGH' || !t.requiresStop
            ? ('THROUGH_PASS' as const)
            : ('ENTERING_STATION' as const);

        return {
          ...t,
          status: nextStatus,
          holdingReason:
            activeRoute?.purpose === 'HOLD_OUTSIDE' ? t.holdingReason : null,
          movementHistory: [...t.movementHistory, moveLog],
        };
      }
      if (t.status === 'THROUGH_PASS') {
        return {
          ...t,
          movementHistory: [...t.movementHistory, moveLog],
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
      signalHistory: [historyEntry, ...state.signalHistory].slice(0, 30),
      tutorialStep: nextTutorialStep,
    },
  };
}

export function resolveIncident(
  state: SimulationState,
  incidentId: string,
  actionId: string
): { state: SimulationState; message: string } {
  const inc = state.incidents.find((i) => i.id === incidentId && !i.resolved);
  if (!inc) return { state, message: 'Incident already resolved.' };
  const action = inc.actions.find((a) => a.id === actionId);
  if (!action) return { state, message: 'Unknown incident action.' };

  let nextState: SimulationState = {
    ...state,
    incidents: state.incidents.map((i) =>
      i.id === incidentId ? { ...i, resolved: true } : i
    ),
    performance: {
      ...state.performance,
      incidentsResolved: state.performance.incidentsResolved + 1,
      score: state.performance.score + 20,
    },
  };

  let msg = `${inc.title} resolved (+20 pts).`;

  if (action.effectKind === 'REPAIR_SIGNAL') {
    nextState = {
      ...nextState,
      signals: nextState.signals.map((s) =>
        s.id === inc.affectedTargetId ? { ...s, greenAspectFault: false } : s
      ),
    };
    msg = `S&T technician restored full 3-aspect lamp on ${inc.affectedLabel}.`;
  } else if (action.effectKind === 'REPAIR_POINT') {
    nextState = {
      ...nextState,
      points: nextState.points.map((p) =>
        p.id === inc.affectedTargetId ? { ...p, faulted: false } : p
      ),
    };
    msg = `Point machine ${inc.affectedLabel} repaired and verified for normal interlocking.`;
  } else if (action.effectKind === 'CLEAR_OBSTRUCTION') {
    nextState = {
      ...nextState,
      segments: nextState.segments.map((s) =>
        s.id === inc.affectedTargetId ? { ...s, obstructed: false } : s
      ),
    };
    msg = `Engineering crew cleared obstruction on ${inc.affectedLabel}. Track circuit clear.`;
  } else if (action.effectKind === 'RESTART_TRAIN') {
    nextState = {
      ...nextState,
      trains: nextState.trains.map((t) =>
        t.id === inc.affectedTargetId ? { ...t, brokenDown: false } : t
      ),
    };
    msg = `Locomotive fault rectified for ${inc.affectedLabel}. Ready for signal clearance.`;
  } else if (action.effectKind === 'RESTORE_POWER') {
    nextState = {
      ...nextState,
      ohePowerOk: true,
    };
    msg = '25kV OHE traction supply restored across all yard lines.';
  } else if (action.effectKind === 'HOLD_AND_REROUTE') {
    msg = `Holding traffic safely while rerouting around ${inc.affectedLabel}.`;
  }

  nextState = {
    ...nextState,
    events: [
      {
        id: `ev-inc-res-${Date.now()}`,
        simTimeStr: formatSimTime(nextState.simTimeSec),
        severity: 'INFO',
        title: `Incident Resolved: ${inc.title}`,
        detail: msg,
      },
      ...nextState.events.slice(0, 35),
    ],
  };

  return { state: nextState, message: msg };
}

function triggerDynamicIncident(state: SimulationState): {
  state: SimulationState;
  incident: ActiveIncident | null;
} {
  const activeCount = state.incidents.filter((i) => !i.resolved).length;
  if (activeCount >= 2) return { state, incident: null };

  const roll = Math.random();
  const simTimeStr = formatSimTime(state.simTimeSec);

  if (roll < 0.28) {
    const healthySig = state.signals.find((s) => !s.greenAspectFault && s.aspect === 'RED');
    if (healthySig) {
      const inc: ActiveIncident = {
        id: `INC-SIG-${Math.floor(state.simTimeSec)}`,
        type: 'SIGNAL_FAILURE',
        title: `Signal Lamp Fault (${healthySig.name})`,
        description: `GREEN aspect filament failed on ${healthySig.name}.`,
        aiAdvice:
          'You may still route trains using YELLOW (Caution) or dispatch S&T crew to restore GREEN.',
        affectedTargetId: healthySig.id,
        affectedLabel: healthySig.name,
        createdAtSimSec: state.simTimeSec,
        resolved: false,
        actions: [
          { id: 'repair', label: 'Dispatch S&T Repair Crew', effectKind: 'REPAIR_SIGNAL' },
          { id: 'caution', label: 'Operate via Yellow Caution', effectKind: 'HOLD_AND_REROUTE' },
        ],
      };
      return {
        incident: inc,
        state: {
          ...state,
          signals: state.signals.map((s) =>
            s.id === healthySig.id ? { ...s, greenAspectFault: true } : s
          ),
          incidents: [inc, ...state.incidents],
          events: [
            {
              id: `ev-${inc.id}`,
              simTimeStr,
              severity: 'WARNING',
              title: inc.title,
              detail: inc.description,
            },
            ...state.events.slice(0, 35),
          ],
        },
      };
    }
  } else if (roll < 0.52) {
    const freePoint = state.points.find((p) => !p.faulted && !p.locked);
    if (freePoint) {
      const inc: ActiveIncident = {
        id: `INC-PT-${Math.floor(state.simTimeSec)}`,
        type: 'POINT_FAILURE',
        title: `Point Machine Fault (${freePoint.id})`,
        description: `${freePoint.name} failed to return Normal/Reverse detection.`,
        aiAdvice:
          'Routes requiring this point are locked out by safety interlocking. Dispatch technician or use an alternate platform.',
        affectedTargetId: freePoint.id,
        affectedLabel: freePoint.name,
        createdAtSimSec: state.simTimeSec,
        resolved: false,
        actions: [
          { id: 'repair-pt', label: 'Send Point Technician', effectKind: 'REPAIR_POINT' },
          { id: 'reroute', label: 'Reroute via Alternate Track', effectKind: 'HOLD_AND_REROUTE' },
        ],
      };
      return {
        incident: inc,
        state: {
          ...state,
          points: state.points.map((p) =>
            p.id === freePoint.id ? { ...p, faulted: true } : p
          ),
          incidents: [inc, ...state.incidents],
          events: [
            {
              id: `ev-${inc.id}`,
              simTimeStr,
              severity: 'CRITICAL',
              title: inc.title,
              detail: inc.description,
            },
            ...state.events.slice(0, 35),
          ],
        },
      };
    }
  } else if (roll < 0.74) {
    const freeLoop = state.segments.find(
      (s) => s.isPlatformTrack && s.isLoopLine && !s.occupiedByTrainId && !s.lockedByRouteId && !s.obstructed
    );
    if (freeLoop) {
      const inc: ActiveIncident = {
        id: `INC-OBS-${Math.floor(state.simTimeSec)}`,
        type: 'TRACK_OBSTRUCTION',
        title: `Temporary Track Closure (${freeLoop.label})`,
        description: `P-Way maintenance team reported track obstruction on ${freeLoop.label}.`,
        aiAdvice:
          'Interlocking will block any routes onto this track until Engineering clears the line.',
        affectedTargetId: freeLoop.id,
        affectedLabel: freeLoop.label,
        createdAtSimSec: state.simTimeSec,
        resolved: false,
        actions: [
          { id: 'clear-obs', label: 'Clear Track Obstruction', effectKind: 'CLEAR_OBSTRUCTION' },
        ],
      };
      return {
        incident: inc,
        state: {
          ...state,
          segments: state.segments.map((s) =>
            s.id === freeLoop.id ? { ...s, obstructed: true, proposedByRouteId: null } : s
          ),
          incidents: [inc, ...state.incidents],
          events: [
            {
              id: `ev-${inc.id}`,
              simTimeStr,
              severity: 'CRITICAL',
              title: inc.title,
              detail: inc.description,
            },
            ...state.events.slice(0, 35),
          ],
        },
      };
    }
  } else if (roll < 0.88) {
    const stoppedTrain = state.trains.find(
      (t) => t.status === 'STOPPED_AT_PLATFORM' && !t.brokenDown
    );
    if (stoppedTrain) {
      const inc: ActiveIncident = {
        id: `INC-BRK-${Math.floor(state.simTimeSec)}`,
        type: 'TRAIN_BREAKDOWN',
        title: `Loco Brake Binding (${stoppedTrain.number})`,
        description: `Train ${stoppedTrain.number} ${stoppedTrain.name} reported traction brake fault at PF-${stoppedTrain.assignedPlatform ?? 1}.`,
        aiAdvice:
          'Departure interlocking is held until Carriage & Wagon fitters release the brake cylinder.',
        affectedTargetId: stoppedTrain.id,
        affectedLabel: `Train ${stoppedTrain.number}`,
        createdAtSimSec: state.simTimeSec,
        resolved: false,
        actions: [
          { id: 'fix-train', label: 'Dispatch C&W Fitters', effectKind: 'RESTART_TRAIN' },
        ],
      };
      return {
        incident: inc,
        state: {
          ...state,
          trains: nextTrainsWithBreakdown(state.trains, stoppedTrain.id),
          incidents: [inc, ...state.incidents],
          events: [
            {
              id: `ev-${inc.id}`,
              simTimeStr,
              severity: 'WARNING',
              title: inc.title,
              detail: inc.description,
            },
            ...state.events.slice(0, 35),
          ],
        },
      };
    }
  } else if (state.station.electrified && state.ohePowerOk) {
    const inc: ActiveIncident = {
      id: `INC-PWR-${Math.floor(state.simTimeSec)}`,
      type: 'POWER_DISRUPTION',
      title: '25kV OHE Traction Power Tripping',
      description: 'Sub-station feeder tripped; electric locomotives held at RED until restored.',
      aiAdvice: 'Switch to backup traction feeder immediately to resume electric train movements.',
      affectedTargetId: 'OHE_YARD',
      affectedLabel: '25kV Yard OHE',
      createdAtSimSec: state.simTimeSec,
      resolved: false,
      actions: [
        { id: 'restore-ohe', label: 'Restore Backup OHE Feeder', effectKind: 'RESTORE_POWER' },
      ],
    };
    return {
      incident: inc,
      state: {
        ...state,
        ohePowerOk: false,
        incidents: [inc, ...state.incidents],
        events: [
          {
            id: `ev-${inc.id}`,
            simTimeStr,
            severity: 'CRITICAL',
            title: inc.title,
            detail: inc.description,
          },
          ...state.events.slice(0, 35),
        ],
      },
    };
  }

  return { state, incident: null };
}

function nextTrainsWithBreakdown(trains: ActiveTrain[], trainId: string): ActiveTrain[] {
  return trains.map((t) => (t.id === trainId ? { ...t, brokenDown: true } : t));
}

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

  const weatherFactor =
    state.weather === 'CLEAR'
      ? 1.0
      : state.weather === 'RAIN'
      ? 0.85
      : state.weather === 'HEAVY_RAIN'
      ? 0.72
      : 0.6;

  // Spawn trains
  if (state.simTimeSec >= state.nextTrainSpawnSec) {
    const maxConcurrent =
      state.difficulty === 'BEGINNER'
        ? 3
        : state.difficulty === 'INTERMEDIATE'
        ? 4
        : state.difficulty === 'ADVANCED'
        ? 5
        : 6;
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
          },
          announcementTrigger:
            spawnedTrain.category !== 'FREIGHT'
              ? {
                  eventType: spawnedTrain.delayMinutes > 4 ? 'DELAYED' : 'ARRIVING',
                  trainNumber: spawnedTrain.number,
                  trainName: spawnedTrain.name,
                  delayMinutes: spawnedTrain.delayMinutes,
                  origin: spawnedTrain.origin,
                  destination: spawnedTrain.destination,
                }
              : undefined,
        });

        if (spawnedTrain.delayMinutes >= 5) {
          effects.push({
            radioTrigger: {
              speaker: 'CONTROL_ROOM',
              eventType: 'TRAIN_DELAYED',
              trainNumber: spawnedTrain.number,
              trainName: spawnedTrain.name,
              delayMinutes: spawnedTrain.delayMinutes,
            },
          });
        }

        if (state.weather === 'FOG' || state.weather === 'HEAVY_RAIN') {
          effects.push({
            radioTrigger: {
              speaker: 'ASSISTANT_LOCO_PILOT',
              eventType: 'SPEED_RESTRICTION',
              trainNumber: spawnedTrain.number,
              trainName: spawnedTrain.name,
              weather: state.weather,
              speedLimitKmh: state.weather === 'FOG' ? 30 : 45,
            },
          });
        }
      }
    }
    state = {
      ...state,
      nextTrainSpawnSec:
        state.simTimeSec +
        getSpawnIntervalSec(state.difficulty, state.station.trafficPerHour, state.scenario),
    };
  }

  // Dynamic incidents
  if (state.simTimeSec >= state.nextFaultCheckSec && !state.tutorialActive) {
    const baseRate =
      state.difficulty === 'BEGINNER'
        ? 0.12
        : state.difficulty === 'INTERMEDIATE'
        ? 0.26
        : state.difficulty === 'ADVANCED'
        ? 0.4
        : 0.55;
    const rate = state.scenario ? state.scenario.incidentRate : baseRate;
    if (Math.random() < rate) {
      const { state: afterInc, incident } = triggerDynamicIncident(state);
      state = afterInc;
      if (incident) {
        const incSpeaker: RadioCharacter =
          incident.type === 'TRACK_OBSTRUCTION' ||
          incident.type === 'SIGNAL_FAILURE' ||
          incident.type === 'POINT_FAILURE'
            ? 'SIGNAL_OPERATOR'
            : 'CONTROL_ROOM';
        const incEventType =
          incident.type === 'TRACK_OBSTRUCTION'
            ? 'TRACK_OBSTRUCTION'
            : incident.type === 'SIGNAL_FAILURE' || incident.type === 'POINT_FAILURE'
            ? 'SIGNAL_FAULT'
            : 'EMERGENCY_ALERT';

        effects.push({
          soundTrigger: 'ALERT',
          radioTrigger: {
            speaker: incSpeaker,
            eventType: incEventType,
            platformName: incident.type === 'TRACK_OBSTRUCTION' ? incident.affectedLabel : undefined,
            signalName: incident.affectedLabel,
            extraContext: incident.description,
          },
          announcementTrigger: {
            eventType: 'EMERGENCY',
            trainNumber: '',
            trainName: incident.title,
            extraContext: incident.description,
          },
        });
      }
    }
    state = {
      ...state,
      nextFaultCheckSec: state.simTimeSec + 68,
    };
  }

  // Update trains first, then generate AI route proposals on the updated yard state

  // Update trains
  const updatedTrains: ActiveTrain[] = [];
  let segments = [...state.segments];
  let signals = [...state.signals];
  let points = [...state.points];
  let platforms = [...state.platforms];
  let timetable = [...state.timetable];
  let perf = { ...state.performance };
  const newEvents: OperationalEvent[] = [];
  let tutorialStep = state.tutorialStep;
  const completedLogs = [...state.completedTrainLogs];
  const nextRejectedMap = { ...state.rejectedProposalsByTrain };
  const simTimeStr = formatSimTime(state.simTimeSec);

  for (const t of state.trains) {
    const train: ActiveTrain = {
      ...t,
      movementHistory: [...t.movementHistory],
      upcomingStops: [...t.upcomingStops],
      routeSegmentQueue: [...t.routeSegmentQueue],
    };
    const currentSeg = segments.find((s) => s.id === train.currentSegmentId);
    if (!currentSeg) continue;

    if (
      train.status === 'WAITING_ROUTE' ||
      train.status === 'WAITING_SIGNAL' ||
      train.status === 'APPROACHING'
    ) {
      perf.totalWaitingSec += dtSec;
      const isOutside =
        currentSeg.id.includes('PRE') ||
        currentSeg.id.includes('OUTER') ||
        currentSeg.id.includes('HOLD');
      if (isOutside && train.segmentProgress >= 0.78) {
        if (train.holdingSinceSimSec === null) {
          train.holdingSinceSimSec = state.simTimeSec;
        }
        if (!train.holdingLocationLabel) {
          train.holdingLocationLabel = currentSeg.label;
        }
        if (!train.holdingReason) {
          train.holdingReason = train.lockedRouteId
            ? 'Holding at RED signal awaiting manual signal clearance'
            : 'Holding outside station limits awaiting route approval';
        }
      }
    }

    if (!train.approachReported && train.segmentProgress > 0.2) {
      train.approachReported = true;
    }

    if (train.status === 'STOPPED_AT_PLATFORM') {
      train.currentSpeedKmh = 0;
      if (!train.brokenDown) {
        train.dwellRemainingSec = Math.max(0, train.dwellRemainingSec - dtSec);
      }

      // If held in a loop for a priority overtake, verify whether faster train has cleared or timeout expired
      let holdingForOvertake = false;
      if (train.overtakeTargetTrainNumber) {
        const fastTrain = state.trains.find(
          (ft) =>
            ft.number === train.overtakeTargetTrainNumber &&
            ft.status !== 'CLEARED' &&
            ft.status !== 'DEPARTING'
        );
        if (fastTrain && state.simTimeSec < (train.overtakeHoldUntilSec ?? 0)) {
          holdingForOvertake = true;
          train.holdingSinceSimSec = train.holdingSinceSimSec ?? state.simTimeSec;
          train.holdingLocationLabel = currentSeg.label;
          train.holdingReason = `Holding on ${currentSeg.label} for overtake by Train ${fastTrain.number} ${fastTrain.name}`;
        } else {
          train.overtakeTargetTrainNumber = null;
          train.overtakeHoldUntilSec = null;
          train.holdingReason = null;
          train.holdingSinceSimSec = null;
        }
      }

      if (train.dwellRemainingSec <= 0 && !train.brokenDown && !holdingForOvertake) {
        train.status = 'READY_FOR_DEPARTURE';
        train.movementHistory.push({
          simTimeStr,
          event: `Dwell complete at PF-${train.assignedPlatform ?? ''} — ready for departure`,
          segmentLabel: currentSeg.label,
          speedKmh: 0,
        });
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
            announcementTrigger:
              train.category !== 'FREIGHT'
                ? {
                    eventType: 'DEPARTING',
                    trainNumber: train.number,
                    trainName: train.name,
                    platformNumber: train.assignedPlatform ?? undefined,
                    destination: train.destination,
                  }
                : undefined,
          });
          newEvents.push({
            id: `ev-dep-req-${train.id}`,
            simTimeStr,
            severity: 'INFO',
            title: `Train ${train.number} Ready for Departure (PF-${train.assignedPlatform})`,
            detail:
              'Train Guard confirmed all-right signal. Accept AI starter route and clear Starter Signal.',
          });
        }
      }
      updatedTrains.push(train);
      continue;
    }

    const exitSignal = signals.find(
      (s) => s.segmentId === currentSeg.id && s.direction === train.direction
    );

    const activeLockedRoute = train.lockedRouteId
      ? state.proposals.find((p) => p.id === train.lockedRouteId)
      : undefined;

    const isStoppingOnThisPlatform =
      currentSeg.isPlatformTrack &&
      train.requiresStop &&
      train.assignedPlatform === currentSeg.platformNumber &&
      train.status === 'ENTERING_STATION' &&
      activeLockedRoute?.purpose !== 'HOLD_OUTSIDE';

    const isHoldingRouteCompletedOutside =
      activeLockedRoute?.purpose === 'HOLD_OUTSIDE' &&
      train.routeSegmentQueue.length === 0 &&
      (currentSeg.id.includes('HOLD') || currentSeg.id.includes('OUTER'));

    let targetSpeedKmh = Math.min(train.maxSpeedKmh, currentSeg.speedLimitKmh) * weatherFactor;

    if (state.station.electrified && !state.ohePowerOk && !train.locoClass.startsWith('WDP')) {
      targetSpeedKmh = 0;
    } else if (isStoppingOnThisPlatform) {
      if (train.segmentProgress >= 0.62) {
        train.segmentProgress = 0.62;
        train.currentSpeedKmh = 0;
        train.status = 'STOPPED_AT_PLATFORM';
        train.holdingSinceSimSec = train.overtakeTargetTrainNumber ? state.simTimeSec : null;
        train.holdingReason = train.overtakeTargetTrainNumber
          ? `Loop hold for overtake by Train ${train.overtakeTargetTrainNumber}`
          : null;
        train.movementHistory.push({
          simTimeStr,
          event: `Stopped at Platform ${currentSeg.platformNumber}`,
          segmentLabel: currentSeg.label,
          speedKmh: 0,
        });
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
            ? { ...pf, occupiedByTrainId: train.id, crowdLevel: Math.min(95, pf.crowdLevel + 18) }
            : pf
        );
        timetable = timetable.map((tt) =>
          tt.trainNumber === train.number
            ? {
                ...tt,
                platformNumber: currentSeg.platformNumber ?? tt.platformNumber,
                status: 'ARRIVED',
              }
            : tt
        );
        newEvents.push({
          id: `ev-arrived-${train.id}`,
          simTimeStr,
          severity: 'INFO',
          title: `Train ${train.number} Berthed at Platform ${currentSeg.platformNumber}`,
          detail: `${train.name} halted safely at Platform ${currentSeg.platformNumber}. Passenger boarding underway.`,
        });
        effects.push({
          radioTrigger: {
            speaker: 'STATION_MASTER',
            eventType: 'PLATFORM_CONFIRMATION',
            trainNumber: train.number,
            trainName: train.name,
            platformName: `Platform ${currentSeg.platformNumber ?? 1}`,
          },
        });
        updatedTrains.push(train);
        continue;
      } else if (train.segmentProgress > 0.25) {
        targetSpeedKmh = Math.min(targetSpeedKmh, 28);
      }
    } else if (isHoldingRouteCompletedOutside) {
      if (train.segmentProgress >= 0.82) {
        train.segmentProgress = 0.82;
        train.currentSpeedKmh = 0;
        const oldRouteId = train.lockedRouteId;
        if (oldRouteId) {
          segments = segments.map((s) =>
            s.lockedByRouteId === oldRouteId ? { ...s, lockedByRouteId: null } : s
          );
          points = points.map((p) =>
            p.lockedByRouteId === oldRouteId ? { ...p, locked: false, lockedByRouteId: null } : p
          );
          signals = signals.map((s) =>
            s.lockedRouteId === oldRouteId ? { ...s, lockedRouteId: null, aspect: 'RED' } : s
          );
          train.lockedRouteId = null;
        }
        train.status = 'WAITING_ROUTE';
        train.holdingSinceSimSec = train.holdingSinceSimSec ?? state.simTimeSec;
        train.holdingLocationLabel = currentSeg.label;
        train.holdingReason =
          train.holdingReason ?? `Holding outside station at ${currentSeg.label}`;
        train.movementHistory.push({
          simTimeStr,
          event: `Holding outside station at ${currentSeg.label}`,
          segmentLabel: currentSeg.label,
          speedKmh: 0,
        });
        updatedTrains.push(train);
        continue;
      } else if (train.segmentProgress > 0.4) {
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
            train.holdingSinceSimSec = train.holdingSinceSimSec ?? state.simTimeSec;
            train.holdingLocationLabel = currentSeg.label;
            train.holdingReason = train.lockedRouteId
              ? `Holding at ${exitSignal.name} (RED)`
              : `Stopped outside ${exitSignal.name} awaiting route approval`;
          }
          timetable = timetable.map((tt) =>
            tt.trainNumber === train.number && tt.status !== 'ARRIVED'
              ? { ...tt, status: 'WAITING' }
              : tt
          );
        } else if (train.segmentProgress > 0.45) {
          targetSpeedKmh = Math.min(targetSpeedKmh, 25);
        }
      } else if (exitSignal.aspect === 'YELLOW') {
        targetSpeedKmh = Math.min(targetSpeedKmh, 44);
      }
    } else if (
      train.routeSegmentQueue.length === 0 &&
      currentSeg.nextSegmentIds.length > 0 &&
      !currentSeg.id.includes('DEP_OUTER') &&
      !(
        (train.status === 'DEPARTING' || train.status === 'THROUGH_PASS') &&
        (currentSeg.id === 'BLK_E_OUTER' || currentSeg.id === 'BLK_W_OUTER')
      )
    ) {
      if (train.segmentProgress >= 0.85) {
        train.segmentProgress = 0.85;
        targetSpeedKmh = 0;
        train.currentSpeedKmh = 0;
      }
    }

    if (
      !train.hornPlayed &&
      exitSignal &&
      exitSignal.aspect !== 'RED' &&
      train.segmentProgress > 0.55
    ) {
      train.hornPlayed = true;
      effects.push({ soundTrigger: 'HORN' });
    }

    const accelRate = 30;
    if (train.currentSpeedKmh < targetSpeedKmh) {
      train.currentSpeedKmh = Math.min(targetSpeedKmh, train.currentSpeedKmh + accelRate * dtSec);
    } else if (train.currentSpeedKmh > targetSpeedKmh) {
      train.currentSpeedKmh = Math.max(targetSpeedKmh, train.currentSpeedKmh - accelRate * 1.45 * dtSec);
    }

    const segLenPx = Math.hypot(currentSeg.x2 - currentSeg.x1, currentSeg.y2 - currentSeg.y1);
    const normalizedStep = ((train.currentSpeedKmh / 100) * 42 * dtSec) / Math.max(80, segLenPx);
    train.segmentProgress += Math.max(0, normalizedStep);

    if (train.segmentProgress >= 1.0) {
      const nextSegId = train.routeSegmentQueue.shift();
      if (nextSegId) {
        const nextSegObj = segments.find((s) => s.id === nextSegId);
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
            ? { ...pf, occupiedByTrainId: null, crowdLevel: Math.max(20, pf.crowdLevel - 28) }
            : pf
        );

        if (exitSignal && exitSignal.aspect !== 'RED') {
          signals = signals.map((s) =>
            s.id === exitSignal.id ? { ...s, aspect: 'RED', lockedRouteId: null } : s
          );
        }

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

        train.movementHistory.push({
          simTimeStr,
          event:
            train.status === 'THROUGH_PASS' && nextSegObj?.isPlatformTrack
              ? `Passing non-stop through ${nextSegObj.label}`
              : `Entered ${nextSegObj?.label ?? nextSegId}`,
          segmentLabel: nextSegObj?.label ?? nextSegId,
          speedKmh: Math.round(train.currentSpeedKmh),
        });

        if (
          nextSegId.includes('DEP_OUTER') ||
          (train.status === 'DEPARTING' &&
            (nextSegId === 'BLK_E_OUTER' || nextSegId === 'BLK_W_OUTER'))
        ) {
          train.status = 'DEPARTING';
        }
      } else {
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
            signals = signals.map((s) =>
              s.lockedRouteId === rid ? { ...s, lockedRouteId: null, aspect: 'RED' } : s
            );
          }

          const onTime = train.delayMinutes <= 3;
          perf.trainsHandled += 1;
          if (onTime) perf.onTimeCount += 1;
          else perf.delayedCount += 1;
          perf.score += onTime ? 25 : 15;

          train.movementHistory.push({
            simTimeStr,
            event:
              train.status === 'THROUGH_PASS'
                ? `Cleared ${state.station.code} non-stop`
                : `Departed ${state.station.code} and cleared section`,
            segmentLabel: currentSeg.label,
            speedKmh: Math.round(train.currentSpeedKmh),
          });

          completedLogs.unshift({
            id: train.id,
            trainNumber: train.number,
            trainName: train.name,
            category: train.category,
            status: 'CLEARED',
            movementHistory: train.movementHistory,
          });
          delete nextRejectedMap[train.id];

          timetable = timetable.map((tt) =>
            tt.trainNumber === train.number ? { ...tt, status: 'DEPARTED' } : tt
          );

          if (state.tutorialActive && tutorialStep >= 6) {
            tutorialStep = 8;
          }

          newEvents.push({
            id: `ev-clr-${train.id}`,
            simTimeStr,
            severity: 'INFO',
            title: `Train ${train.number} Cleared Section Safely`,
            detail: `${train.name} departed ${state.station.code} cleanly (+${onTime ? 25 : 15} pts).`,
          });

          effects.push({
            radioTrigger: {
              speaker: 'CONTROL_ROOM',
              eventType: 'TRAIN_CLEARED',
              trainNumber: train.number,
              trainName: train.name,
            },
          });
          continue;
        } else {
          train.segmentProgress = 0.92;
          train.currentSpeedKmh = 0;
        }
      }
    }

    const activeSeg = segments.find((s) => s.id === train.currentSegmentId) ?? currentSeg;
    train.x = activeSeg.x1 + (activeSeg.x2 - activeSeg.x1) * train.segmentProgress;
    train.y = activeSeg.y1 + (activeSeg.y2 - activeSeg.y1) * train.segmentProgress;
    train.angleRad = Math.atan2(activeSeg.y2 - activeSeg.y1, activeSeg.x2 - activeSeg.x1);

    updatedTrains.push(train);
  }

  let nextState: SimulationState = {
    ...state,
    segments,
    signals,
    points,
    platforms,
    trains: updatedTrains,
    timetable,
    rejectedProposalsByTrain: nextRejectedMap,
    completedTrainLogs: completedLogs.slice(0, 25),
    performance: perf,
    tutorialStep,
    events: [...newEvents, ...state.events].slice(0, 40),
  };

  // Generate AI route proposals for waiting trains (highest priority evaluated first; rejected signatures NEVER overridden)
  const waitingTrainsSorted = [...nextState.trains]
    .filter(
      (train) =>
        (train.status === 'APPROACHING' ||
          train.status === 'WAITING_ROUTE' ||
          train.status === 'READY_FOR_DEPARTURE') &&
        !train.lockedRouteId &&
        !train.brokenDown
    )
    .sort((a, b) => b.priorityRank - a.priorityRank);

  for (const train of waitingTrainsSorted) {
    const hasPending = nextState.proposals.some(
      (p) => p.trainId === train.id && p.status === 'PROPOSED'
    );
    if (!hasPending) {
      const rejectedSigs = nextState.rejectedProposalsByTrain[train.id] ?? [];
      const prop = generateRouteProposalForTrain(nextState, train, [], rejectedSigs);
      if (prop) {
        nextState = attachProposalToState(nextState, prop);
      }
    }
  }

  return {
    effects,
    state: nextState,
  };
}
