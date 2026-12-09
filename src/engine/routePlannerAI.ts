import {
  ActiveTrain,
  RouteProposal,
  SignalAspect,
  SimulationState,
  TrafficRecommendation,
} from './types';
import { validateRouteForLocking } from './safetyEngine';

interface CandidateRoute {
  purpose: 'ARRIVAL' | 'THROUGH' | 'DEPARTURE';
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
}

export function analyzeTrafficRecommendations(state: SimulationState): TrafficRecommendation[] {
  const recs: TrafficRecommendation[] = [];

  const freePlatforms = state.platforms.filter((p) => !p.occupiedByTrainId);
  if (freePlatforms.length <= 1 && state.trains.length >= 2) {
    recs.push({
      id: 'rec-congestion',
      severity: 'WARNING',
      title: 'Platform Congestion Advisory',
      detail: `Only ${freePlatforms.length} platform(s) free. Prioritize clearing trains marked READY FOR DEPARTURE to prevent outer-home detention.`,
    });
  }

  const waitingExpress = state.trains.find(
    (t) =>
      (t.category === 'VANDE_BHARAT' || t.category === 'RAJDHANI' || t.category === 'SHATABDI') &&
      (t.status === 'WAITING_ROUTE' || t.status === 'WAITING_SIGNAL')
  );
  const freightInYard = state.trains.find((t) => t.category === 'FREIGHT');
  if (waitingExpress && freightInYard) {
    recs.push({
      id: 'rec-overtake',
      severity: 'WARNING',
      title: `Priority Overtake: ${waitingExpress.number} ${waitingExpress.name}`,
      detail: `Hold Freight ${freightInYard.number} on a loop line so flagship ${waitingExpress.category.replace('_', ' ')} can clear on the main line.`,
    });
  }

  const delayedTrains = state.trains.filter((t) => t.delayMinutes >= 5);
  if (delayedTrains.length > 0) {
    recs.push({
      id: 'rec-delay',
      severity: 'INFO',
      title: `${delayedTrains.length} Delayed Service(s) Active`,
      detail: `Train ${delayedTrains[0].number} is running ${delayedTrains[0].delayMinutes} min late. Promptly approve route & clear signal when safe to recover schedule.`,
    });
  }

  if (state.weather === 'FOG' || state.weather === 'HEAVY_RAIN') {
    recs.push({
      id: 'rec-weather',
      severity: 'INFO',
      title: `${state.weather === 'FOG' ? 'Dense Fog' : 'Heavy Monsoon'} Speed Restriction`,
      detail: 'Approach braking distances extended; keep one clear block ahead before clearing signals.',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec-nominal',
      severity: 'INFO',
      title: 'Corridor Flow Balanced',
      detail: 'No conflicting platform assignments detected. Continue standard route review and manual signal operation.',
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
  // Avoid overlapping with another active PROPOSED route on the exact same throat/platform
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
  excludedPlatforms: number[] = []
): RouteProposal | null {
  const isSingleLine =
    state.station.layoutType === 'SINGLE_LINE_CROSSING' ||
    state.station.platforms <= 3;

  const candidates: CandidateRoute[] = isSingleLine
    ? buildSingleLineCandidates(state, train)
    : buildDoubleLineCandidates(state, train);

  // Filter out excluded platforms (when player rejected an earlier proposal)
  const filtered = candidates.filter((c) => {
    if (c.targetPlatform !== null && excludedPlatforms.includes(c.targetPlatform)) {
      return false;
    }
    const segsFree = c.segmentIds.every((id) => isSegmentAvailableFor(state, id, train.id));
    const ptsFree = arePointsAvailable(state, c.requiredPoints);
    return segsFree && ptsFree;
  });

  if (filtered.length === 0) return null;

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
    status: 'PROPOSED',
    createdAtSimSec: state.simTimeSec,
  };

  const safetyCheck = validateRouteForLocking(state, proposal);
  if (!safetyCheck.safe) return null;

  return proposal;
}

function buildSingleLineCandidates(
  state: SimulationState,
  train: ActiveTrain
): CandidateRoute[] {
  const candidates: CandidateRoute[] = [];
  const isExpressPriority =
    train.category === 'VANDE_BHARAT' ||
    train.category === 'RAJDHANI' ||
    train.category === 'SHATABDI' ||
    train.category === 'SUPERFAST';

  if (train.status === 'APPROACHING' || train.status === 'WAITING_ROUTE') {
    if (train.direction === 'UP') {
      // PF2 Main
      candidates.push({
        purpose: train.requiresStop ? 'ARRIVAL' : 'THROUGH',
        entrySignalId: 'S1_UP_HOME',
        exitSignalId: 'S4_UP_PF2',
        targetPlatform: 2,
        segmentIds: ['THROAT_W_MAIN', 'PF2_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'NORMAL' },
          { pointId: 'PT-102', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'UP Home (S1) → Platform 2 (Main Line)',
        safetyNote: 'Points PT-101 & PT-102 set NORMAL. Platform stop requires YELLOW (Caution).',
        aiReason: isExpressPriority
          ? 'Main line Platform 2 gives highest priority alignment for express service.'
          : 'Platform 2 main track is currently unobstructed and ready for reception.',
        priorityScore: isExpressPriority ? 100 : 75,
      });

      // PF1 Loop
      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S1_UP_HOME',
        exitSignalId: 'S3_UP_PF1',
        targetPlatform: 1,
        segmentIds: ['THROAT_W_MAIN', 'LEAD_W_PF1', 'PF1_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'REVERSE' },
          { pointId: 'PT-102', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'UP Home (S1) → Platform 1 (Loop Line)',
        safetyNote: 'Diverging turnout PT-101 REVERSE (30 km/h limit). Use YELLOW (Caution).',
        aiReason:
          train.category === 'FREIGHT'
            ? 'Loop Platform 1 keeps Main Line PF-2 clear for higher-priority express crossings.'
            : 'Loop Platform 1 provides safe crossing reception on single-line section.',
        priorityScore: train.category === 'FREIGHT' ? 110 : 85,
      });

      // PF3 Loop
      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S1_UP_HOME',
        exitSignalId: 'S5_UP_PF3',
        targetPlatform: 3,
        segmentIds: ['THROAT_W_MAIN', 'LEAD_W_PF3', 'PF3_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'NORMAL' },
          { pointId: 'PT-102', position: 'REVERSE' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'UP Home (S1) → Platform 3 (Loop Line)',
        safetyNote: 'Diverging turnout PT-102 REVERSE (30 km/h limit). Use YELLOW (Caution).',
        aiReason: 'Alternate Loop Platform 3 selected to avoid yard conflict.',
        priorityScore: 70,
      });
    } else {
      // DOWN approach from East
      candidates.push({
        purpose: train.requiresStop ? 'ARRIVAL' : 'THROUGH',
        entrySignalId: 'S2_DN_HOME',
        exitSignalId: 'S7_DN_PF2',
        targetPlatform: 2,
        segmentIds: ['THROAT_E_MAIN', 'PF2_SEG'],
        requiredPoints: [
          { pointId: 'PT-103', position: 'NORMAL' },
          { pointId: 'PT-104', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'DN Home (S2) → Platform 2 (Main Line)',
        safetyNote: 'Points PT-103 & PT-104 NORMAL. Receive on YELLOW (Caution).',
        aiReason: 'Direct main-line reception from East single-line block.',
        priorityScore: isExpressPriority ? 100 : 75,
      });

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S2_DN_HOME',
        exitSignalId: 'S8_DN_PF3',
        targetPlatform: 3,
        segmentIds: ['THROAT_E_MAIN', 'LEAD_E_PF3', 'PF3_SEG'],
        requiredPoints: [
          { pointId: 'PT-103', position: 'NORMAL' },
          { pointId: 'PT-104', position: 'REVERSE' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'DN Home (S2) → Platform 3 (Loop Line)',
        safetyNote: 'Diverging turnout PT-104 REVERSE (30 km/h). Use YELLOW (Caution).',
        aiReason: 'Loop Platform 3 ideal for single-line crossing with UP trains.',
        priorityScore: 90,
      });

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S2_DN_HOME',
        exitSignalId: 'S6_DN_PF1',
        targetPlatform: 1,
        segmentIds: ['THROAT_E_MAIN', 'LEAD_E_PF1', 'PF1_SEG'],
        requiredPoints: [
          { pointId: 'PT-103', position: 'REVERSE' },
          { pointId: 'PT-104', position: 'NORMAL' },
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'DN Home (S2) → Platform 1 (Loop Line)',
        safetyNote: 'Diverging turnout PT-103 REVERSE (30 km/h). Use YELLOW (Caution).',
        aiReason: 'Alternate Loop Platform 1 clear for DOWN crossing reception.',
        priorityScore: 68,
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
          aiReason: 'East single-line block is completely clear for UP departure.',
          priorityScore: 100,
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
          safetyNote: 'Straight main-line exit; GREEN (Proceed) permitted once locked.',
          aiReason: 'Direct straight departure path verified clear on West block.',
          priorityScore: 100,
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

  const isFastExpress =
    train.category === 'VANDE_BHARAT' ||
    train.category === 'RAJDHANI' ||
    train.category === 'SHATABDI' ||
    train.category === 'SUPERFAST';
  const isFreightOrLocal =
    train.category === 'FREIGHT' ||
    train.category === 'LOCAL_EMU' ||
    train.category === 'PASSENGER';

  if (train.status === 'APPROACHING' || train.status === 'WAITING_ROUTE') {
    if (train.direction === 'UP') {
      // Non-stop Express/Freight direct through run on UP Main
      if (!train.requiresStop) {
        candidates.push({
          purpose: 'THROUGH',
          entrySignalId: 'S1_UP_HOME',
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
          summary: 'UP Home (S1) → Through Main Line (PF-2) → UP Departure',
          safetyNote: 'Straight main-line through route. Clear S4 Starter first, then S1 GREEN.',
          aiReason: `Non-stop ${train.name} routed straight through UP Main Line for zero-delay clearance.`,
          priorityScore: isFastExpress ? 120 : 80,
        });
      }

      // Stopping / Holding on UP Main PF-2
      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S1_UP_HOME',
        exitSignalId: 'S4_UP_PF2',
        targetPlatform: 2,
        segmentIds: ['UP_THROAT_W', 'PF2_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'NORMAL' },
          ...(hasPF5 ? [{ pointId: 'PT-105', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'UP Home (S1) → Platform 2 (UP Main)',
        safetyNote: 'Stopping at PF-2 with Starter S4 at RED. Clear S1 to YELLOW (Caution).',
        aiReason: isFastExpress
          ? 'Platform 2 UP Main assigned for flagship express halt with fast straight departure.'
          : 'Platform 2 UP Main is clear for reception.',
        priorityScore: isFastExpress ? 105 : isFreightOrLocal ? 65 : 90,
      });

      // UP Loop PF-1
      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S1_UP_HOME',
        exitSignalId: 'S3_UP_PF1',
        targetPlatform: 1,
        segmentIds: ['UP_THROAT_W', 'UP_LEAD_W_PF1', 'PF1_SEG'],
        requiredPoints: [
          { pointId: 'PT-101', position: 'REVERSE' },
          ...(hasPF5 ? [{ pointId: 'PT-105', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'UP Home (S1) → Platform 1 (UP Loop)',
        safetyNote: 'Diverging turnout PT-101 REVERSE (35 km/h max). Clear S1 to YELLOW (Caution).',
        aiReason: isFreightOrLocal
          ? 'Routing onto UP Loop PF-1 keeps the 110 km/h UP Main Line unobstructed for faster expresses.'
          : 'Platform 1 UP Loop is unoccupied and safely isolated from main-line traffic.',
        priorityScore: isFreightOrLocal ? 100 : 82,
      });

      // UP Extra Loop PF-5 if available
      if (hasPF5) {
        candidates.push({
          purpose: 'ARRIVAL',
          entrySignalId: 'S1_UP_HOME',
          exitSignalId: 'S5_UP_PF5',
          targetPlatform: 5,
          segmentIds: ['UP_THROAT_W', 'UP_LEAD_W_PF5', 'PF5_SEG'],
          requiredPoints: [
            { pointId: 'PT-101', position: 'NORMAL' },
            { pointId: 'PT-105', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'UP Home (S1) → Platform 5 (UP Loop 2)',
          safetyNote: 'Diverging turnout PT-105 REVERSE (30 km/h max). Use YELLOW (Caution).',
          aiReason: 'Platform 5 secondary UP loop available for overflow or freight stabling.',
          priorityScore: train.category === 'FREIGHT' ? 98 : 65,
        });
      }
    } else {
      // DOWN Corridor (East -> West)
      if (!train.requiresStop) {
        candidates.push({
          purpose: 'THROUGH',
          entrySignalId: 'S2_DN_HOME',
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
          summary: 'DN Home (S2) → Through Main Line (PF-3) → DN Departure',
          safetyNote: 'Straight main-line through route. Clear S6 Starter first, then S2 GREEN.',
          aiReason: `Non-stop ${train.name} routed straight through DOWN Main Line for uninterrupted run.`,
          priorityScore: isFastExpress ? 120 : 80,
        });
      }

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S2_DN_HOME',
        exitSignalId: 'S6_DN_PF3',
        targetPlatform: 3,
        segmentIds: ['DN_THROAT_E', 'PF3_SEG'],
        requiredPoints: [
          { pointId: 'PT-201', position: 'NORMAL' },
          ...(hasPF6 ? [{ pointId: 'PT-205', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'DN Home (S2) → Platform 3 (DOWN Main)',
        safetyNote: 'Stopping at PF-3 with Starter S6 at RED. Clear S2 to YELLOW (Caution).',
        aiReason: isFastExpress
          ? 'Platform 3 DOWN Main provides priority reception for express halt.'
          : 'Platform 3 DOWN Main is clear and ready for reception.',
        priorityScore: isFastExpress ? 105 : isFreightOrLocal ? 65 : 90,
      });

      candidates.push({
        purpose: 'ARRIVAL',
        entrySignalId: 'S2_DN_HOME',
        exitSignalId: 'S7_DN_PF4',
        targetPlatform: 4,
        segmentIds: ['DN_THROAT_E', 'DN_LEAD_E_PF4', 'PF4_SEG'],
        requiredPoints: [
          { pointId: 'PT-201', position: 'REVERSE' },
          ...(hasPF6 ? [{ pointId: 'PT-205', position: 'NORMAL' as const }] : []),
        ],
        maxAllowedAspect: 'YELLOW',
        summary: 'DN Home (S2) → Platform 4 (DOWN Loop)',
        safetyNote: 'Diverging turnout PT-201 REVERSE (35 km/h max). Clear S2 to YELLOW (Caution).',
        aiReason: isFreightOrLocal
          ? 'Routing onto DOWN Loop PF-4 keeps DOWN Main PF-3 open for faster express traffic.'
          : 'Platform 4 DOWN Loop is clear and conflict-free.',
        priorityScore: isFreightOrLocal ? 100 : 82,
      });

      if (hasPF6) {
        candidates.push({
          purpose: 'ARRIVAL',
          entrySignalId: 'S2_DN_HOME',
          exitSignalId: 'S8_DN_PF6',
          targetPlatform: 6,
          segmentIds: ['DN_THROAT_E', 'DN_LEAD_E_PF6', 'PF6_SEG'],
          requiredPoints: [
            { pointId: 'PT-201', position: 'NORMAL' },
            { pointId: 'PT-205', position: 'REVERSE' },
          ],
          maxAllowedAspect: 'YELLOW',
          summary: 'DN Home (S2) → Platform 6 (DOWN Loop 2)',
          safetyNote: 'Diverging turnout PT-205 REVERSE (30 km/h max). Use YELLOW (Caution).',
          aiReason: 'Platform 6 secondary DOWN loop selected to avoid congestion.',
          priorityScore: train.category === 'FREIGHT' ? 98 : 65,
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
        });
      }
    }
  }

  return candidates;
}
