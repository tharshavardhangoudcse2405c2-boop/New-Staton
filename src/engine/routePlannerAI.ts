import {
  ActiveTrain,
  RouteProposal,
  SignalAspect,
  SimulationState,
  TrafficRecommendation,
  TrainCategory,
} from './types';
import { validateRouteForLocking } from './safetyEngine';

interface CandidateRoute {
  purpose: 'ARRIVAL' | 'THROUGH' | 'DEPARTURE' | 'OVERTAKE_HOLD' | 'HOLD_OUTSIDE';
  entrySignalId: string;
  exitSignalId: string | null;
  targetPlatform: number | null;
  segmentIds: string[];
  requiredPoints: Array<{ pointId: string; position: 'NORMAL' | 'REVERSE' }>;
  maxAllowedAspect: SignalAspect;
  summary: string;
  safetyNote: string;
  aiReason: string;
  priorityScore: number;
  isOvertakeProposal?: boolean;
  overtakeTargetTrainNumber?: string;
  isHoldingProposal?: boolean;
  holdingAreaLabel?: string;
  signatureKey: string;
}

export function getTrainPriorityRank(category: TrainCategory): number {
  switch (category) {
    case 'VANDE_BHARAT':
      return 100;
    case 'RAJDHANI':
      return 98;
    case 'SHATABDI':
      return 95;
    case 'DURONTO':
      return 93;
    case 'AMRIT_BHARAT':
      return 91;
    case 'JAN_SHATABDI':
      return 89;
    case 'HUMSAFAR':
      return 87;
    case 'SUPERFAST':
      return 85;
    case 'GARIB_RATH':
      return 82;
    case 'ANTYODAYA':
      return 76;
    case 'INTERCITY':
      return 74;
    case 'EXPRESS':
      return 70;
    case 'SPECIAL':
      return 66;
    case 'LOCAL_EMU':
      return 55;
    case 'MEMU':
      return 52;
    case 'DEMU':
      return 50;
    case 'PASSENGER':
      return 40;
    case 'FREIGHT':
      return 25;
  }
}

export function detectFasterTrainBehind(
  state: SimulationState,
  slowTrain: ActiveTrain
): ActiveTrain | null {
  if (slowTrain.priorityRank > 60) return null;
  const faster = state.trains
    .filter(
      (t) =>
        t.id !== slowTrain.id &&
        t.direction === slowTrain.direction &&
        t.priorityRank >= 85 &&
        (t.status === 'APPROACHING' ||
          t.status === 'WAITING_ROUTE' ||
          t.status === 'WAITING_SIGNAL')
    )
    .sort((a, b) => b.priorityRank - a.priorityRank);
  return faster[0] ?? null;
}

export function analyzeTrafficRecommendations(state: SimulationState): TrafficRecommendation[] {
  const recs: TrafficRecommendation[] = [];

  const freePlatforms = state.platforms.filter((p) => !p.occupiedByTrainId);
  if (freePlatforms.length <= 1 && state.trains.length >= 2) {
    recs.push({
      id: 'rec-congestion',
      severity: 'WARNING',
      title: 'Platform Congestion Advisory',
      detail: `Only ${freePlatforms.length} platform(s) free. Hold incoming trains outside station or depart ready trains first.`,
    });
  }

  for (const slow of state.trains) {
    const fast = detectFasterTrainBehind(state, slow);
    if (fast) {
      recs.push({
        id: `rec-overtake-${slow.id}-${fast.id}`,
        severity: 'WARNING',
        title: `Priority Overtake: ${fast.number} ${fast.name}`,
        detail: `Hold slower ${slow.number} ${slow.name} (${slow.maxSpeedKmh} km/h) on a Loop Line so ${fast.name} (${fast.maxSpeedKmh} km/h) can overtake safely on the Main Line.`,
      });
      break;
    }
  }

  const outsideHolding = state.trains.filter(
    (t) =>
      t.currentSegmentId.includes('HOLD') ||
      t.currentSegmentId.includes('PRE') ||
      ((t.status === 'WAITING_ROUTE' || t.status === 'WAITING_SIGNAL') &&
        (t.currentSegmentId.includes('OUTER') || t.currentSegmentId.includes('APP')))
  );
  if (outsideHolding.length > 0) {
    recs.push({
      id: 'rec-holding-outer',
      severity: 'INFO',
      title: `${outsideHolding.length} Train(s) Waiting Outside Station`,
      detail: `Holding safely outside home/holding signals. Approve entry or holding track routes when platform capacity clears.`,
    });
  }

  const delayedTrains = state.trains.filter((t) => t.delayMinutes >= 5);
  if (delayedTrains.length > 0) {
    recs.push({
      id: 'rec-delay',
      severity: 'INFO',
      title: `${delayedTrains.length} Delayed Service(s) Active`,
      detail: `Train ${delayedTrains[0].number} is running ${delayedTrains[0].delayMinutes} min late. Prioritize clear path when safe.`,
    });
  }

  if (state.weather === 'FOG' || state.weather === 'HEAVY_RAIN') {
    recs.push({
      id: 'rec-weather',
      severity: 'INFO',
      title: `${state.weather === 'FOG' ? 'Dense Fog' : 'Heavy Monsoon'} Speed Restriction`,
      detail: 'Approach braking distances extended; maintain clear block separation before clearing signals.',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec-nominal',
      severity: 'INFO',
      title: 'Corridor Flow Balanced',
      detail: 'No conflicting platform assignments detected. Continue reviewing AI routes and controlling signals manually.',
    });
  }

  return recs;
}

function isSegmentAvailableFor(
  state: SimulationState,
  segId: string,
  trainId: string
): boolean {
  const seg = state.segments.find((s) => s.id === segId);
  if (!seg) return false;
  if (seg.obstructed) return false;
  if (seg.occupiedByTrainId && seg.occupiedByTrainId !== trainId) return false;
  if (seg.lockedByRouteId) return false;
  if (seg.proposedByRouteId) {
    const existing = state.proposals.find(
      (p) => p.id === seg.proposedByRouteId && p.status === 'PROPOSED'
    );
    if (existing && existing.trainId !== trainId) return false;
  }
  return true;
}

function arePointsAvailable(
  state: SimulationState,
  reqPts: Array<{ pointId: string; position: 'NORMAL' | 'REVERSE' }>
): boolean {
  for (const r of reqPts) {
    const pt = state.points.find((p) => p.id === r.pointId);
    if (!pt) continue;
    if (pt.faulted || pt.locked) return false;
  }
  return true;
}

export function generateRouteProposalForTrain(
  state: SimulationState,
  train: ActiveTrain,
  excludedPlatforms: number[] = [],
  rejectedSignatures: string[] = []
): RouteProposal | null {
  const isSingleLine =
    state.station.layoutType === 'SINGLE_LINE_CROSSING' || state.station.platforms <= 3;

  const combinedRejected = new Set([
    ...rejectedSignatures,
    ...(state.rejectedProposalsByTrain[train.id] ?? []),
  ]);

  const isInPreBlock =
    train.currentSegmentId === 'UP_APP_PRE' ||
    train.currentSegmentId === 'DN_APP_PRE' ||
    train.currentSegmentId === 'BLK_W_PRE' ||
    train.currentSegmentId === 'BLK_E_PRE';

  const candidates: CandidateRoute[] = isInPreBlock
    ? buildOuterHoldingCandidates(state, train, isSingleLine)
    : isSingleLine
    ? buildSingleLineCandidates(state, train)
    : buildDoubleLineCandidates(state, train);

  const filtered = candidates.filter((c) => {
    if (combinedRejected.has(c.signatureKey)) return false;
    if (c.targetPlatform !== null && excludedPlatforms.includes(c.targetPlatform)) {
      return false;
    }
    const segsFree = c.segmentIds.every((id) => isSegmentAvailableFor(state, id, train.id));
    const ptsFree = arePointsAvailable(state, c.requiredPoints);
    return segsFree && ptsFree;
  });

  if (filtered.length === 0) return null;

  // Priority scheduling influences route ordering (superfast favored for main line, slower diverted for overtake)
  filtered.sort((a, b) => b.priorityScore - a.priorityScore);
  const chosen = filtered[0];

  const proposal: RouteProposal = {
    id: `RT-${train.number}-${Math.floor(state.simTimeSec)}-${Math.floor(Math.random() * 999)}`,
    trainId: train.id,
    trainNumber: train.number,
    trainName: train.name,
    purpose: chosen.purpose,
    direction: train.direction,
    entrySignalId: chosen.entrySignalId,
    exitSignalId: chosen.exitSignalId,
    targetPlatform: chosen.targetPlatform,
    segmentIds: chosen.segmentIds,
    requiredPoints: chosen.requiredPoints,
    maxAllowedAspect: chosen.maxAllowedAspect,
    summary: chosen.summary,
    safetyNote: chosen.safetyNote,
    aiReason: chosen.aiReason,
    isOvertakeProposal: chosen.isOvertakeProposal,
    overtakeTargetTrainNumber: chosen.overtakeTargetTrainNumber,
    isHoldingProposal: chosen.isHoldingProposal,
    holdingAreaLabel: chosen.holdingAreaLabel,
    priorityRank: train.priorityRank,
    signatureKey: chosen.signatureKey,
    status: 'PROPOSED',
    createdAtSimSec: state.simTimeSec,
  };

  const safetyCheck = validateRouteForLocking(state, proposal);
  if (!safetyCheck.safe) return null;

  return proposal;
}

function buildOuterHoldingCandidates(
  state: SimulationState,
  train: ActiveTrain,
  isSingleLine: boolean
): CandidateRoute[] {
  const candidates: CandidateRoute[] = [];
  const fasterBehind = detectFasterTrainBehind(state, train);

  if (train.direction === 'UP') {
    const outerSeg = isSingleLine ? 'BLK_W_OUTER' : 'UP_APP_OUTER';
    const holdSeg = isSingleLine ? 'BLK_W_HOLD' : 'UP_HOLD_OUTER';

    // Advance to outer home if unoccupied and train isn't being held for overtake
    candidates.push({
      purpose: 'HOLD_OUTSIDE',
      entrySignalId: 'S1_UP_BLK',
      exitSignalId: 'S1_UP_HOME',
      targetPlatform: null,
      segmentIds: [outerSeg],
      requiredPoints: [],
      maxAllowedAspect: 'YELLOW',
      summary: `Advance S1A → UP Outer Home Area`,
      safetyNote: 'Hold outside S1 Home Signal until station platform route is approved.',
      aiReason: 'UP Outer Home area is clear to bring train forward to the outer signal.',
      priorityScore: fasterBehind ? 70 : 95,
      isHoldingProposal: true,
      holdingAreaLabel: 'UP Outer Home Area',
      signatureKey: `HOLD_OUTSIDE:${outerSeg}`,
    });

    candidates.push({
      purpose: 'HOLD_OUTSIDE',
      entrySignalId: 'S1_UP_BLK',
      exitSignalId: 'S1B_UP_HOLD',
      targetPlatform: null,
      segmentIds: [holdSeg],
      requiredPoints: [],
      maxAllowedAspect: 'YELLOW',
      summary: `Hold Outside → UP Outer Holding Track`,
      safetyNote: 'Designated outside holding track keeps the main UP outer approach clear.',
      aiReason: fasterBehind
        ? `Hold outside station on designated holding siding so priority ${fasterBehind.name} can enter first.`
        : 'Station platforms/outer approach busy; staging train safely on designated UP Outer Holding Track.',
      priorityScore: fasterBehind ? 115 : 85,
      isHoldingProposal: true,
      isOvertakeProposal: Boolean(fasterBehind),
      overtakeTargetTrainNumber: fasterBehind?.number,
      holdingAreaLabel: 'UP Outer Holding Track',
      signatureKey: `HOLD_OUTSIDE:${holdSeg}`,
    });
  } else {
    const outerSeg = isSingleLine ? 'BLK_E_OUTER' : 'DN_APP_OUTER';
    const holdSeg = isSingleLine ? 'BLK_E_HOLD' : 'DN_HOLD_OUTER';

    candidates.push({
      purpose: 'HOLD_OUTSIDE',
      entrySignalId: 'S2_DN_BLK',
      exitSignalId: 'S2_DN_HOME',
      targetPlatform: null,
      segmentIds: [outerSeg],
      requiredPoints: [],
      maxAllowedAspect: 'YELLOW',
      summary: `Advance S2A → DN Outer Home Area`,
      safetyNote: 'Hold outside S2 Home Signal until station platform route is approved.',
      aiReason: 'DN Outer Home area is clear to bring train forward to the outer signal.',
      priorityScore: fasterBehind ? 70 : 95,
      isHoldingProposal: true,
      holdingAreaLabel: 'DN Outer Home Area',
      signatureKey: `HOLD_OUTSIDE:${outerSeg}`,
    });

    candidates.push({
      purpose: 'HOLD_OUTSIDE',
      entrySignalId: 'S2_DN_BLK',
      exitSignalId: 'S2B_DN_HOLD',
      targetPlatform: null,
      segmentIds: [holdSeg],
      requiredPoints: [],
      maxAllowedAspect: 'YELLOW',
      summary: `Hold Outside → DN Outer Holding Track`,
      safetyNote: 'Designated outside holding track keeps the main DN outer approach clear.',
      aiReason: fasterBehind
        ? `Hold outside station on designated holding siding so priority ${fasterBehind.name} can enter first.`
        : 'Station platforms/outer approach busy; staging train safely on designated DN Outer Holding Track.',
      priorityScore: fasterBehind ? 115 : 85,
      isHoldingProposal: true,
      isOvertakeProposal: Boolean(fasterBehind),
      overtakeTargetTrainNumber: fasterBehind?.number,
      holdingAreaLabel: 'DN Outer Holding Track',
      signatureKey: `HOLD_OUTSIDE:${holdSeg}`,
    });
  }

  return candidates;
}

function getEntrySignalForOuterTrain(train: ActiveTrain): string {
  if (train.direction === 'UP') {
    if (train.currentSegmentId === 'UP_HOLD_OUTER' || train.currentSegmentId === 'BLK_W_HOLD') {
      return 'S1B_UP_HOLD';
    }
    return 'S1_UP_HOME';
  }
  if (train.currentSegmentId === 'DN_HOLD_OUTER' || train.currentSegmentId === 'BLK_E_HOLD') {
    return 'S2B_DN_HOLD';
  }
  return 'S2_DN_HOME';
}

function buildSingleLineCandidates(
  state: SimulationState,
  train: ActiveTrain
): CandidateRoute[] {
  const candidates: CandidateRoute[] = [];
  const isExpressPriority = train.priorityRank >= 85;
  const fasterBehind = detectFasterTrainBehind(state, train);
  const entrySig = getEntrySignalForOuterTrain(train);
  const sigCode = entrySig.split('_')[0];

  if (train.status === 'APPROACHING' || train.status === 'WAITING_ROUTE') {
    if (train.direction === 'UP') {
      if (!train.requiresStop) {
        candidates.push({
          purpose: 'THROUGH',
          entrySignalId: entrySig,
          exitSignalId: 'S4_UP_PF2',
          targetPlatform: 2,
          segmentIds: ['THROAT_W_MAIN', 'PF2_SEG', 'THROAT_E_MAIN', 'BLK_E_OUTER'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-102', position: 'NORMAL' },
            { pointId: 'PT-103', position: 'NORMAL' },
            { pointId: 'PT-104', position: 'NORMAL' },
          ],
          maxAllowedAspect: 'GREEN',
          summary: `${sigCode} → Non-Stop Through Pass (PF-2 Main)`,
          safetyNote: 'Straight single-line main pass. Clear S4 Starter first, then Home GREEN.',
          aiReason: `No scheduled stop at ${state.station.code} — routing straight through Main Line.`,
          priorityScore: isExpressPriority ? 125 : 88,
          signatureKey: 'THROUGH:PF2',
        });
      }

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S4_UP_PF2',
        targetPlatform: 2,
        segmentIds: ['THROAT_W_MAIN', 'PF2_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'NORMAL' },
          { pointId: 'PT-102', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: `${sigCode} → Platform 2 (Main Line)`,
        safetyNote: 'Points PT-101 & PT-102 set NORMAL. Platform stop requires YELLOW (Caution).',
        aiReason: isExpressPriority
          ? 'Main line Platform 2 gives priority alignment for fast express service.'
          : 'Platform 2 main track is unobstructed and ready for reception.',
        priorityScore: fasterBehind ? 55 : isExpressPriority ? 110 : 75,
        signatureKey: 'ARRIVAL:PF2',
      });

      candidates.push({
        purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S3_UP_PF1',
        targetPlatform: 1,
        segmentIds: ['THROAT_W_MAIN', 'LEAD_W_PF1', 'PF1_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'REVERSE' },
          { pointId: 'PT-102', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: fasterBehind
          ? `Overtake Loop PF-1 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
          : `${sigCode} → Platform 1 (Loop Line)`,
        safetyNote: 'Diverging turnout PT-101 REVERSE (30 km/h limit). Use YELLOW (Caution).',
        aiReason: fasterBehind
          ? `Faster ${fasterBehind.name} (${fasterBehind.number}) approaching behind. Side-tracking onto PF-1 Loop allows safe overtaking on PF-2 Main.`
          : 'Loop Platform 1 provides safe single-line crossing reception.',
        priorityScore: fasterBehind ? 140 : train.category === 'FREIGHT' ? 105 : 85,
        isOvertakeProposal: Boolean(fasterBehind),
        overtakeTargetTrainNumber: fasterBehind?.number,
        signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF1' : 'ARRIVAL:PF1',
      });

      candidates.push({
        purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S5_UP_PF3',
        targetPlatform: 3,
        segmentIds: ['THROAT_W_MAIN', 'LEAD_W_PF3', 'PF3_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'NORMAL' },
          { pointId: 'PT-102', position: 'REVERSE' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: fasterBehind
          ? `Overtake Loop PF-3 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
          : `${sigCode} → Platform 3 (Loop Line)`,
        safetyNote: 'Diverging turnout PT-102 REVERSE (30 km/h limit). Use YELLOW (Caution).',
        aiReason: fasterBehind
          ? `Side-tracking onto PF-3 Loop clears Main Line PF-2 for ${fasterBehind.name}.`
          : 'Alternate Loop Platform 3 selected to avoid yard conflict.',
        priorityScore: fasterBehind ? 132 : 70,
        isOvertakeProposal: Boolean(fasterBehind),
        overtakeTargetTrainNumber: fasterBehind?.number,
        signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF3' : 'ARRIVAL:PF3',
      });
    } else {
      if (!train.requiresStop) {
        candidates.push({
          purpose: 'THROUGH',
          entrySignalId: entrySig,
          exitSignalId: 'S7_DN_PF2',
          targetPlatform: 2,
          segmentIds: ['THROAT_E_MAIN', 'PF2_SEG', 'THROAT_W_MAIN', 'BLK_W_OUTER'],
          requiredPoints: [
            { pointId: 'PT-103', position: 'NORMAL' },
            { pointId: 'PT-104', position: 'NORMAL' },
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-102', position: 'NORMAL' },
          ],
          maxAllowedAspect: 'GREEN',
          summary: `${sigCode} → Non-Stop Through Pass (PF-2 Main)`,
          safetyNote: 'Straight single-line main pass. Clear S7 Starter first, then Home GREEN.',
          aiReason: `No scheduled stop at ${state.station.code} — routing straight through Main Line.`,
          priorityScore: isExpressPriority ? 125 : 88,
          signatureKey: 'THROUGH:PF2',
        });
      }

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S7_DN_PF2',
        targetPlatform: 2,
        segmentIds: ['THROAT_E_MAIN', 'PF2_SEG'],
        requiredPoints: [
          { pointId: 'PT-103', position: 'NORMAL' },
          { pointId: 'PT-104', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: `${sigCode} → Platform 2 (Main Line)`,
        safetyNote: 'Points PT-103 & PT-104 NORMAL. Receive on YELLOW (Caution).',
        aiReason: 'Direct main-line reception from East single-line block.',
        priorityScore: fasterBehind ? 55 : isExpressPriority ? 110 : 75,
        signatureKey: 'ARRIVAL:PF2',
      });

      candidates.push({
        purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S8_DN_PF3',
        targetPlatform: 3,
        segmentIds: ['THROAT_E_MAIN', 'LEAD_E_PF3', 'PF3_SEG'],
        requiredPoints: [
          { pointId: 'PT-103', position: 'NORMAL' },
          { pointId: 'PT-104', position: 'REVERSE' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: fasterBehind
          ? `Overtake Loop PF-3 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
          : `${sigCode} → Platform 3 (Loop Line)`,
        safetyNote: 'Diverging turnout PT-104 REVERSE (30 km/h). Use YELLOW (Caution).',
        aiReason: fasterBehind
          ? `Routing onto PF-3 Loop allows faster ${fasterBehind.name} to overtake safely on PF-2.`
          : 'Loop Platform 3 ideal for single-line crossing with UP trains.',
        priorityScore: fasterBehind ? 140 : 90,
        isOvertakeProposal: Boolean(fasterBehind),
        overtakeTargetTrainNumber: fasterBehind?.number,
        signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF3' : 'ARRIVAL:PF3',
      });

      candidates.push({
        purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S6_DN_PF1',
        targetPlatform: 1,
        segmentIds: ['THROAT_E_MAIN', 'LEAD_E_PF1', 'PF1_SEG'],
        requiredPoints: [
          { pointId: 'PT-103', position: 'REVERSE' },
          { pointId: 'PT-104', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: fasterBehind
          ? `Overtake Loop PF-1 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
          : `${sigCode} → Platform 1 (Loop Line)`,
        safetyNote: 'Diverging turnout PT-103 REVERSE (30 km/h). Use YELLOW (Caution).',
        aiReason: fasterBehind
          ? `Loop PF-1 selected to hold slower train while ${fasterBehind.name} passes.`
          : 'Alternate Loop Platform 1 clear for DOWN crossing reception.',
        priorityScore: fasterBehind ? 132 : 68,
        isOvertakeProposal: Boolean(fasterBehind),
        overtakeTargetTrainNumber: fasterBehind?.number,
        signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF1' : 'ARRIVAL:PF1',
      });
    }
  } else if (train.status === 'READY_FOR_DEPARTURE') {
    const pf = train.assignedPlatform ?? 2;
    if (train.direction === 'UP') {
      if (pf === 1) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S3_UP_PF1',
          exitSignalId: null,
          targetPlatform: 1,
          segmentIds: ['LEAD_E_PF1', 'THROAT_E_MAIN', 'BLK_E_OUTER'],
          requiredPoints: [
            { pointId: 'PT-103', position: 'REVERSE' },
            { pointId: 'PT-104', position: 'NORMAL' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'Platform 1 Starter (S3) → East Single-Line Departure',
          safetyNote: 'Diverging exit via PT-103 REVERSE. Clear Starter at YELLOW (Caution).',
          aiReason: 'East single-line block is clear for UP departure.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF1',
        });
      } else if (pf === 3) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S5_UP_PF3',
          exitSignalId: null,
          targetPlatform: 3,
          segmentIds: ['LEAD_E_PF3', 'THROAT_E_MAIN', 'BLK_E_OUTER'],
          requiredPoints: [
            { pointId: 'PT-103', position: 'NORMAL' },
            { pointId: 'PT-104', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'Platform 3 Starter (S5) → East Single-Line Departure',
          safetyNote: 'Diverging exit via PT-104 REVERSE. Clear Starter at YELLOW (Caution).',
          aiReason: 'East single-line block is clear for departure from Platform 3.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF3',
        });
      } else {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S4_UP_PF2',
          exitSignalId: null,
          targetPlatform: 2,
          segmentIds: ['THROAT_E_MAIN', 'BLK_E_OUTER'],
          requiredPoints: [
            { pointId: 'PT-103', position: 'NORMAL' },
            { pointId: 'PT-104', position: 'NORMAL' },
          ],
          maxAllowedAspect: 'GREEN',
          summary: 'Platform 2 Starter (S4) → East Main Line Departure',
          safetyNote: 'Straight main-line exit; GREEN (Proceed) permitted once locked.',
          aiReason: 'Direct straight departure path verified clear on East block.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF2',
        });
      }
    } else {
      if (pf === 1) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S6_DN_PF1',
          exitSignalId: null,
          targetPlatform: 1,
          segmentIds: ['LEAD_W_PF1', 'THROAT_W_MAIN', 'BLK_W_OUTER'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'REVERSE' },
            { pointId: 'PT-102', position: 'NORMAL' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'Platform 1 Starter (S6) → West Single-Line Departure',
          safetyNote: 'Diverging turnout exit; clear Starter at YELLOW (Caution).',
          aiReason: 'West single-line block is clear for DOWN departure.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF1',
        });
      } else if (pf === 3) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S8_DN_PF3',
          exitSignalId: null,
          targetPlatform: 3,
          segmentIds: ['LEAD_W_PF3', 'THROAT_W_MAIN', 'BLK_W_OUTER'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-102', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'Platform 3 Starter (S8) → West Single-Line Departure',
          safetyNote: 'Diverging turnout exit; clear Starter at YELLOW (Caution).',
          aiReason: 'West single-line block is clear for departure from Platform 3.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF3',
        });
      } else {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S7_DN_PF2',
          exitSignalId: null,
          targetPlatform: 2,
          segmentIds: ['THROAT_W_MAIN', 'BLK_W_OUTER'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-102', position: 'NORMAL' },
          ],
          maxAllowedAspect: 'GREEN',
          summary: 'Platform 2 Starter (S7) → West Main Line Departure',
          safetyNote: 'Straight main-line exit; GREEN (Proceed) allowed once locked.',
          aiReason: 'Direct straight departure path verified clear on West block.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF2',
        });
      }
    }
  }

  return candidates;
}

function buildDoubleLineCandidates(
  state: SimulationState,
  train: ActiveTrain
): CandidateRoute[] {
  const candidates: CandidateRoute[] = [];
  const hasPF5 = state.platforms.some((p) => p.number === 5);
  const hasPF6 = state.platforms.some((p) => p.number === 6);

  const isFastExpress = train.priorityRank >= 85;
  const isSlowOrLocal = train.priorityRank <= 55;
  const fasterBehind = detectFasterTrainBehind(state, train);
  const entrySig = getEntrySignalForOuterTrain(train);
  const sigCode = entrySig.split('_')[0];

  if (train.status === 'APPROACHING' || train.status === 'WAITING_ROUTE') {
    if (train.direction === 'UP') {
      if (!train.requiresStop && !fasterBehind) {
        candidates.push({
          purpose: 'THROUGH',
          entrySignalId: entrySig,
          exitSignalId: 'S4_UP_PF2',
          targetPlatform: 2,
          segmentIds: ['UP_THROAT_W', 'PF2_SEG', 'UP_THROAT_E', 'UP_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-102', position: 'NORMAL' },
            ...(hasPF5
              ? [
                  { pointId: 'PT-105', position: 'NORMAL' as const },
                  { pointId: 'PT-106', position: 'NORMAL' as const },
                ]
              : []),
          ],
          maxAllowedAspect: 'GREEN',
          summary: `${sigCode} → Through Main Line (PF-2) → UP Departure`,
          safetyNote: 'Straight main-line through route. Clear S4 Starter first, then Home GREEN.',
          aiReason: `Non-stop ${train.name} routed straight through UP Main Line for zero-delay clearance.`,
          priorityScore: isFastExpress ? 130 : 88,
          signatureKey: 'THROUGH:PF2',
        });
      }

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S4_UP_PF2',
        targetPlatform: 2,
        segmentIds: ['UP_THROAT_W', 'PF2_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'NORMAL' },
          ...(hasPF5 ? [{ pointId: 'PT-105', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: `${sigCode} → Platform 2 (UP Main)`,
        safetyNote: 'Stopping at PF-2 with Starter S4 at RED. Clear signal to YELLOW (Caution).',
        aiReason: isFastExpress
          ? 'Platform 2 UP Main assigned for priority express with fast straight departure.'
          : 'Platform 2 UP Main is clear for reception.',
        priorityScore: fasterBehind ? 45 : isFastExpress ? 115 : isSlowOrLocal ? 65 : 90,
        signatureKey: 'ARRIVAL:PF2',
      });

      candidates.push({
        purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S3_UP_PF1',
        targetPlatform: 1,
        segmentIds: ['UP_THROAT_W', 'UP_LEAD_W_PF1', 'PF1_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'REVERSE' },
          ...(hasPF5 ? [{ pointId: 'PT-105', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: fasterBehind
          ? `Overtake Loop PF-1 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
          : `${sigCode} → Platform 1 (UP Loop)`,
        safetyNote: 'Diverging turnout PT-101 REVERSE (35 km/h max). Clear signal to YELLOW (Caution).',
        aiReason: fasterBehind
          ? `Faster ${fasterBehind.name} (${fasterBehind.number}) approaching behind. Routing onto UP Loop PF-1 permits safe main-line overtake.`
          : isSlowOrLocal
          ? 'Routing onto UP Loop PF-1 keeps the 110 km/h UP Main Line open for faster expresses.'
          : 'Platform 1 UP Loop is unoccupied and safely isolated.',
        priorityScore: fasterBehind ? 145 : isSlowOrLocal ? 105 : 82,
        isOvertakeProposal: Boolean(fasterBehind),
        overtakeTargetTrainNumber: fasterBehind?.number,
        signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF1' : 'ARRIVAL:PF1',
      });

      if (hasPF5) {
        candidates.push({
          purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
          entrySignalId: entrySig,
          exitSignalId: 'S5_UP_PF5',
          targetPlatform: 5,
          segmentIds: ['UP_THROAT_W', 'UP_LEAD_W_PF5', 'PF5_SEG'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-105', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: fasterBehind
            ? `Overtake Loop PF-5 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
            : `${sigCode} → Platform 5 (UP Loop 2)`,
          safetyNote: 'Diverging turnout PT-105 REVERSE (30 km/h max). Use YELLOW (Caution).',
          aiReason: fasterBehind
            ? `Secondary UP Loop PF-5 frees Main Line PF-2 for ${fasterBehind.name} overtake.`
            : 'Platform 5 secondary UP loop available for overflow or freight stabling.',
          priorityScore: fasterBehind ? 138 : train.category === 'FREIGHT' ? 98 : 65,
          isOvertakeProposal: Boolean(fasterBehind),
          overtakeTargetTrainNumber: fasterBehind?.number,
          signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF5' : 'ARRIVAL:PF5',
        });
      }
    } else {
      if (!train.requiresStop && !fasterBehind) {
        candidates.push({
          purpose: 'THROUGH',
          entrySignalId: entrySig,
          exitSignalId: 'S6_DN_PF3',
          targetPlatform: 3,
          segmentIds: ['DN_THROAT_E', 'PF3_SEG', 'DN_THROAT_W', 'DN_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-201', position: 'NORMAL' },
            { pointId: 'PT-202', position: 'NORMAL' },
            ...(hasPF6
              ? [
                  { pointId: 'PT-205', position: 'NORMAL' as const },
                  { pointId: 'PT-206', position: 'NORMAL' as const },
                ]
              : []),
          ],
          maxAllowedAspect: 'GREEN',
          summary: `${sigCode} → Through Main Line (PF-3) → DN Departure`,
          safetyNote: 'Straight main-line through route. Clear S6 Starter first, then Home GREEN.',
          aiReason: `Non-stop ${train.name} routed straight through DOWN Main Line for uninterrupted run.`,
          priorityScore: isFastExpress ? 130 : 88,
          signatureKey: 'THROUGH:PF3',
        });
      }

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S6_DN_PF3',
        targetPlatform: 3,
        segmentIds: ['DN_THROAT_E', 'PF3_SEG'],
        requiredPoints: [
          { pointId: 'PT-201', position: 'NORMAL' },
          ...(hasPF6 ? [{ pointId: 'PT-205', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: `${sigCode} → Platform 3 (DOWN Main)`,
        safetyNote: 'Stopping at PF-3 with Starter S6 at RED. Clear signal to YELLOW (Caution).',
        aiReason: isFastExpress
          ? 'Platform 3 DOWN Main provides priority reception for express halt.'
          : 'Platform 3 DOWN Main is clear and ready for reception.',
        priorityScore: fasterBehind ? 45 : isFastExpress ? 115 : isSlowOrLocal ? 65 : 90,
        signatureKey: 'ARRIVAL:PF3',
      });

      candidates.push({
        purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
        entrySignalId: entrySig,
        exitSignalId: 'S7_DN_PF4',
        targetPlatform: 4,
        segmentIds: ['DN_THROAT_E', 'DN_LEAD_E_PF4', 'PF4_SEG'],
        requiredPoints: [
          { pointId: 'PT-201', position: 'REVERSE' },
          ...(hasPF6 ? [{ pointId: 'PT-205', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: fasterBehind
          ? `Overtake Loop PF-4 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
          : `${sigCode} → Platform 4 (DOWN Loop)`,
        safetyNote: 'Diverging turnout PT-201 REVERSE (35 km/h max). Clear signal to YELLOW (Caution).',
        aiReason: fasterBehind
          ? `Faster ${fasterBehind.name} (${fasterBehind.number}) approaching behind. Routing onto DOWN Loop PF-4 allows safe overtake on PF-3.`
          : isSlowOrLocal
          ? 'Routing onto DOWN Loop PF-4 keeps DOWN Main PF-3 open for faster express traffic.'
          : 'Platform 4 DOWN Loop is clear and conflict-free.',
        priorityScore: fasterBehind ? 145 : isSlowOrLocal ? 105 : 82,
        isOvertakeProposal: Boolean(fasterBehind),
        overtakeTargetTrainNumber: fasterBehind?.number,
        signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF4' : 'ARRIVAL:PF4',
      });

      if (hasPF6) {
        candidates.push({
          purpose: fasterBehind ? 'OVERTAKE_HOLD' : 'ARRIVAL',
          entrySignalId: entrySig,
          exitSignalId: 'S8_DN_PF6',
          targetPlatform: 6,
          segmentIds: ['DN_THROAT_E', 'DN_LEAD_E_PF6', 'PF6_SEG'],
          requiredPoints: [
            { pointId: 'PT-201', position: 'NORMAL' },
            { pointId: 'PT-205', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: fasterBehind
            ? `Overtake Loop PF-6 ← Hold for ${fasterBehind.number} ${fasterBehind.name}`
            : `${sigCode} → Platform 6 (DOWN Loop 2)`,
          safetyNote: 'Diverging turnout PT-205 REVERSE (30 km/h max). Use YELLOW (Caution).',
          aiReason: fasterBehind
            ? `Secondary DOWN Loop PF-6 frees Main Line PF-3 for ${fasterBehind.name} overtake.`
            : 'Platform 6 secondary DOWN loop selected to avoid congestion.',
          priorityScore: fasterBehind ? 138 : train.category === 'FREIGHT' ? 98 : 65,
          isOvertakeProposal: Boolean(fasterBehind),
          overtakeTargetTrainNumber: fasterBehind?.number,
          signatureKey: fasterBehind ? 'OVERTAKE_HOLD:PF6' : 'ARRIVAL:PF6',
        });
      }
    }
  } else if (train.status === 'READY_FOR_DEPARTURE') {
    const pf = train.assignedPlatform;
    if (train.direction === 'UP') {
      if (pf === 1) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S3_UP_PF1',
          exitSignalId: null,
          targetPlatform: 1,
          segmentIds: ['UP_LEAD_E_PF1', 'UP_THROAT_E', 'UP_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-102', position: 'REVERSE' },
            ...(hasPF5 ? [{ pointId: 'PT-106', position: 'NORMAL' as const }] : []),
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'PF-1 Starter (S3) → UP Main Departure',
          safetyNote: 'Diverging turnout PT-102 REVERSE (35 km/h). Clear S3 to YELLOW (Caution).',
          aiReason: 'UP Departure block is clear; train ready to merge onto UP Main.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF1',
        });
      } else if (pf === 5 && hasPF5) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S5_UP_PF5',
          exitSignalId: null,
          targetPlatform: 5,
          segmentIds: ['UP_LEAD_E_PF5', 'UP_THROAT_E', 'UP_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-102', position: 'NORMAL' },
            { pointId: 'PT-106', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'PF-5 Starter (S5) → UP Main Departure',
          safetyNote: 'Diverging turnout PT-106 REVERSE (30 km/h). Clear S5 to YELLOW (Caution).',
          aiReason: 'UP Departure block verified clear for Platform 5 exit.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF5',
        });
      } else {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S4_UP_PF2',
          exitSignalId: null,
          targetPlatform: 2,
          segmentIds: ['UP_THROAT_E', 'UP_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-102', position: 'NORMAL' },
            ...(hasPF5 ? [{ pointId: 'PT-106', position: 'NORMAL' as const }] : []),
          ],
          maxAllowedAspect: 'GREEN',
          summary: 'PF-2 Starter (S4) → UP Main Departure',
          safetyNote: 'Straight main-line exit; GREEN (Proceed) allowed once locked.',
          aiReason: 'Straight UP Main departure block clear to next section.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF2',
        });
      }
    } else {
      if (pf === 4) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S7_DN_PF4',
          exitSignalId: null,
          targetPlatform: 4,
          segmentIds: ['DN_LEAD_W_PF4', 'DN_THROAT_W', 'DN_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-202', position: 'REVERSE' },
            ...(hasPF6 ? [{ pointId: 'PT-206', position: 'NORMAL' as const }] : []),
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'PF-4 Starter (S7) → DOWN Main Departure',
          safetyNote: 'Diverging turnout PT-202 REVERSE (35 km/h). Clear S7 to YELLOW (Caution).',
          aiReason: 'DOWN Departure block clear; safe to merge from PF-4.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF4',
        });
      } else if (pf === 6 && hasPF6) {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S8_DN_PF6',
          exitSignalId: null,
          targetPlatform: 6,
          segmentIds: ['DN_LEAD_W_PF6', 'DN_THROAT_W', 'DN_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-202', position: 'NORMAL' },
            { pointId: 'PT-206', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'PF-6 Starter (S8) → DOWN Main Departure',
          safetyNote: 'Diverging turnout PT-206 REVERSE (30 km/h). Clear S8 to YELLOW (Caution).',
          aiReason: 'DOWN Departure block verified clear for Platform 6 exit.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF6',
        });
      } else {
        candidates.push({
          purpose: 'DEPARTURE',
          entrySignalId: 'S6_DN_PF3',
          exitSignalId: null,
          targetPlatform: 3,
          segmentIds: ['DN_THROAT_W', 'DN_DEP_OUTER'],
          requiredPoints: [
            { pointId: 'PT-202', position: 'NORMAL' },
            ...(hasPF6 ? [{ pointId: 'PT-206', position: 'NORMAL' as const }] : []),
          ],
          maxAllowedAspect: 'GREEN',
          summary: 'PF-3 Starter (S6) → DOWN Main Departure',
          safetyNote: 'Straight main-line exit; GREEN (Proceed) allowed once locked.',
          aiReason: 'Straight DOWN Main departure block clear to next section.',
          priorityScore: 100,
          signatureKey: 'DEPARTURE:PF3',
        });
      }
    }
  }

  return candidates;
}
