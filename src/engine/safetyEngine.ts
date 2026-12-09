import {
  InterlockingFeedback,
  RouteProposal,
  SignalAspect,
  SimulationState,
} from './types';

export function formatSimTime(totalSec: number): string {
  const norm = ((Math.floor(totalSec) % 86400) + 86400) % 86400;
  const hh = Math.floor(norm / 3600);
  const mm = Math.floor((norm % 3600) / 60);
  const ss = norm % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export interface SafetyValidationResult {
  safe: boolean;
  reason: string;
}

/**
 * Pure deterministic safety engine.
 * Verifies whether a route proposal can be safely locked without conflicting movements,
 * occupied blocks, or faulted point machines.
 */
export function validateRouteForLocking(
  state: SimulationState,
  proposal: RouteProposal
): SafetyValidationResult {
  const train = state.trains.find((t) => t.id === proposal.trainId);
  if (!train) {
    return { safe: false, reason: 'Train is no longer in station control limits.' };
  }

  for (const segId of proposal.segmentIds) {
    const seg = state.segments.find((s) => s.id === segId);
    if (!seg) {
      return { safe: false, reason: `Track circuit ${segId} missing from interlocking table.` };
    }
    if (seg.obstructed) {
      return {
        safe: false,
        reason: `Route blocked: Track obstruction reported on ${seg.label}. Clear obstruction before locking.`,
      };
    }
    if (seg.occupiedByTrainId && seg.occupiedByTrainId !== proposal.trainId) {
      const blocker = state.trains.find((t) => t.id === seg.occupiedByTrainId);
      return {
        safe: false,
        reason: `Route blocked: ${seg.label} is currently occupied by Train ${blocker?.number ?? seg.occupiedByTrainId}.`,
      };
    }
    if (seg.lockedByRouteId && seg.lockedByRouteId !== proposal.id) {
      return {
        safe: false,
        reason: `Conflicting route active: ${seg.label} is already locked for another movement.`,
      };
    }
  }

  if (train.brokenDown) {
    return {
      safe: false,
      reason: `Train ${train.number} has a locomotive mechanical breakdown. Dispatch fitters or clear breakdown before locking departure.`,
    };
  }

  if (state.station.electrified && !state.ohePowerOk && !train.locoClass.startsWith('WDP')) {
    return {
      safe: false,
      reason: `OHE 25kV power outage active: Electric loco ${train.locoClass} cannot move until traction power is restored.`,
    };
  }

  for (const reqPt of proposal.requiredPoints) {
    const pt = state.points.find((p) => p.id === reqPt.pointId);
    if (!pt) continue;
    if (pt.faulted) {
      return {
        safe: false,
        reason: `Point machine ${pt.name} has a mechanical/detection fault and cannot be thrown.`,
      };
    }
    if (pt.locked && pt.lockedByRouteId && pt.lockedByRouteId !== proposal.id) {
      return {
        safe: false,
        reason: `Point ${pt.name} is locked by a conflicting route.`,
      };
    }
  }

  return { safe: true, reason: 'All track circuits clear and points available for interlocking lock.' };
}

/**
 * Locks a player-approved route into the interlocking state.
 * Note: The entry signal remains RED; the player must manually clear it.
 */
export function lockAcceptedRoute(
  state: SimulationState,
  proposal: RouteProposal
): { nextState: SimulationState; result: SafetyValidationResult } {
  const validation = validateRouteForLocking(state, proposal);
  if (!validation.safe) {
    return { nextState: state, result: validation };
  }

  const nextSegments = state.segments.map((seg) => {
    const inRoute = proposal.segmentIds.includes(seg.id);
    return {
      ...seg,
      lockedByRouteId: inRoute ? proposal.id : seg.lockedByRouteId,
      proposedByRouteId: seg.proposedByRouteId === proposal.id ? null : seg.proposedByRouteId,
    };
  });

  const nextPoints = state.points.map((pt) => {
    const req = proposal.requiredPoints.find((r) => r.pointId === pt.id);
    if (!req) return pt;
    return {
      ...pt,
      position: req.position,
      locked: true,
      lockedByRouteId: proposal.id,
    };
  });

  const nextSignals = state.signals.map((sig) =>
    sig.id === proposal.entrySignalId ||
    (proposal.purpose === 'THROUGH' && proposal.exitSignalId && sig.id === proposal.exitSignalId)
      ? { ...sig, lockedRouteId: proposal.id, aspect: 'RED' as const }
      : sig
  );

  const nextProposals = state.proposals.map((p) =>
    p.id === proposal.id ? { ...p, status: 'ACCEPTED' as const } : p
  );

  const timeStr = formatSimTime(state.simTimeSec);
  const nextTrains = state.trains.map((t) => {
    if (t.id !== proposal.trainId) return t;
    const isOvertake = proposal.purpose === 'OVERTAKE_HOLD';
    const isHolding = proposal.purpose === 'HOLD_OUTSIDE';
    const eventText = isOvertake
      ? `Route locked for overtake hold (${proposal.summary})`
      : isHolding
      ? `Route locked to outside holding (${proposal.holdingAreaLabel ?? 'Outer Track'})`
      : `Route locked (${proposal.summary})`;
    return {
      ...t,
      lockedRouteId: proposal.id,
      assignedPlatform: proposal.targetPlatform ?? t.assignedPlatform,
      routeSegmentQueue: [...proposal.segmentIds],
      overtakeTargetTrainNumber: isOvertake
        ? (proposal.overtakeTargetTrainNumber ?? t.overtakeTargetTrainNumber)
        : t.overtakeTargetTrainNumber,
      overtakeHoldUntilSec: isOvertake ? state.simTimeSec + 28 : t.overtakeHoldUntilSec,
      holdingLocationLabel: isHolding
        ? (proposal.holdingAreaLabel ?? 'Outer Holding Area')
        : t.holdingLocationLabel,
      holdingReason: isHolding ? proposal.aiReason : t.holdingReason,
      holdingSinceSimSec: isHolding ? (t.holdingSinceSimSec ?? state.simTimeSec) : t.holdingSinceSimSec,
      movementHistory: [
        ...t.movementHistory,
        {
          simTimeStr: timeStr,
          event: eventText,
          segmentLabel: t.currentSegmentId,
          speedKmh: Math.round(t.currentSpeedKmh),
        },
      ],
      status:
        proposal.purpose === 'DEPARTURE'
          ? ('READY_FOR_DEPARTURE' as const)
          : ('WAITING_SIGNAL' as const),
    };
  });

  return {
    result: validation,
    nextState: {
      ...state,
      segments: nextSegments,
      points: nextPoints,
      signals: nextSignals,
      proposals: nextProposals,
      trains: nextTrains,
      selectedSignalId: proposal.entrySignalId,
      selectedTrainId: proposal.trainId,
      performance: {
        ...state.performance,
        routesAccepted: state.performance.routesAccepted + 1,
      },
    },
  };
}

/**
 * Deterministic Interlocking check when player attempts to set a signal to RED / YELLOW / GREEN.
 * Never permits unsafe signal clearing.
 */
export function evaluateSignalChange(
  state: SimulationState,
  signalId: string,
  targetAspect: SignalAspect
): { allowed: boolean; feedback: InterlockingFeedback } {
  const signal = state.signals.find((s) => s.id === signalId);
  const timeStr = formatSimTime(state.simTimeSec);

  if (!signal) {
    return {
      allowed: false,
      feedback: {
        id: `fb-${Date.now()}`,
        timestamp: timeStr,
        allowed: false,
        signalId,
        requestedAspect: targetAspect,
        reason: 'Selected signal does not exist on this interlocking panel.',
      },
    };
  }

  // Setting a signal back to RED (Stop) is always permitted by safety rules
  if (targetAspect === 'RED') {
    return {
      allowed: true,
      feedback: {
        id: `fb-${Date.now()}`,
        timestamp: timeStr,
        allowed: true,
        signalId,
        requestedAspect: 'RED',
        reason: `${signal.name} placed at RED (Stop). Movement authority withdrawn.`,
      },
    };
  }

  // Must have a locked route assigned to this signal
  if (!signal.lockedRouteId) {
    return {
      allowed: false,
      feedback: {
        id: `fb-${Date.now()}`,
        timestamp: timeStr,
        allowed: false,
        signalId,
        requestedAspect: targetAspect,
        reason: `Interlocking blocked ${targetAspect}: No accepted route is locked for ${signal.name}. Accept an AI route proposal first.`,
      },
    };
  }

  const route = state.proposals.find(
    (p) => p.id === signal.lockedRouteId && p.status === 'ACCEPTED'
  );
  if (!route) {
    return {
      allowed: false,
      feedback: {
        id: `fb-${Date.now()}`,
        timestamp: timeStr,
        allowed: false,
        signalId,
        requestedAspect: targetAspect,
        reason: `Interlocking blocked ${targetAspect}: Locked route record missing or expired.`,
      },
    };
  }

  const sigSegIdx = route.segmentIds.indexOf(signal.segmentId);
  const segmentsToCheck =
    sigSegIdx >= 0 ? route.segmentIds.slice(sigSegIdx + 1) : route.segmentIds;

  // Verify every track circuit ahead in the route is clear of other trains
  for (const segId of segmentsToCheck) {
    const seg = state.segments.find((s) => s.id === segId);
    if (!seg) continue;
    if (seg.obstructed) {
      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: targetAspect,
          reason: `Safety interlock prevented ${targetAspect}: Track obstruction on ${seg.label}.`,
        },
      };
    }
    if (seg.occupiedByTrainId && seg.occupiedByTrainId !== route.trainId) {
      const occ = state.trains.find((t) => t.id === seg.occupiedByTrainId);
      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: targetAspect,
          reason: `Safety interlock prevented ${targetAspect}: ${seg.label} is occupied by Train ${occ?.number ?? seg.occupiedByTrainId}.`,
        },
      };
    }
    if (seg.lockedByRouteId !== route.id) {
      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: targetAspect,
          reason: `Safety interlock prevented ${targetAspect}: Track circuit ${seg.label} lock conflict.`,
        },
      };
    }
  }

  if (state.station.electrified && !state.ohePowerOk) {
    const tr = state.trains.find((t) => t.id === route.trainId);
    if (tr && !tr.locoClass.startsWith('WDP')) {
      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: targetAspect,
          reason: `Safety interlock prevented ${targetAspect}: 25kV OHE power disruption active for electric train ${tr.number}.`,
        },
      };
    }
  }

  // Verify all required points (or remaining downstream points) are locked in exact position
  for (const reqPt of route.requiredPoints) {
    const pt = state.points.find((p) => p.id === reqPt.pointId);
    if (!pt) continue;
    if (sigSegIdx >= 0 && !segmentsToCheck.includes(pt.trunkSegmentId) && !segmentsToCheck.includes(pt.normalSegmentId) && !segmentsToCheck.includes(pt.reverseSegmentId)) {
      continue;
    }
    if (!pt.locked || pt.position !== reqPt.position || pt.faulted) {
      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: targetAspect,
          reason: `Point interlocking fault: ${pt?.name ?? reqPt.pointId} is not properly locked in ${reqPt.position} position.`,
        },
      };
    }
  }

  // Check GREEN-specific Indian Railway Signalling rules
  if (targetAspect === 'GREEN') {
    if (signal.greenAspectFault) {
      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: 'GREEN',
          reason: `Signal lamp fault on ${signal.name}: GREEN aspect bulb has failed. Use YELLOW (Caution) per Indian Railway G&SR rules.`,
        },
      };
    }

    if (route.maxAllowedAspect === 'YELLOW') {
      const reasonDetail =
        route.purpose === 'ARRIVAL'
          ? route.requiredPoints.some((p) => p.position === 'REVERSE')
            ? `Cannot clear GREEN for diverging turnout onto Loop Platform ${route.targetPlatform}. Select YELLOW (Caution) for 30 km/h turnout entry.`
            : `Cannot clear GREEN: Train must stop at Platform ${route.targetPlatform} where the Starter Signal ahead is RED. Select YELLOW (Caution).`
          : `Cannot clear GREEN over diverging turnout. Select YELLOW (Caution) for restricted speed.`;

      return {
        allowed: false,
        feedback: {
          id: `fb-${Date.now()}`,
          timestamp: timeStr,
          allowed: false,
          signalId,
          requestedAspect: 'GREEN',
          reason: reasonDetail,
        },
      };
    }

    // If THROUGH pass, ensure downstream exit starter (when clearing Home signal) is not RED
    if (route.purpose === 'THROUGH' && route.exitSignalId && route.exitSignalId !== signal.id) {
      const exitSig = state.signals.find((s) => s.id === route.exitSignalId);
      if (exitSig && exitSig.aspect === 'RED') {
        return {
          allowed: false,
          feedback: {
            id: `fb-${Date.now()}`,
            timestamp: timeStr,
            allowed: false,
            signalId,
            requestedAspect: 'GREEN',
            reason: `Starter signal ${exitSig.name} ahead is RED. Clear ${exitSig.name} first or show YELLOW (Caution) at Home signal.`,
          },
        };
      }
    }
  }

  const aspectNote =
    targetAspect === 'GREEN'
      ? `${signal.name} cleared to GREEN (Proceed). Full authorized line speed permitted.`
      : `${signal.name} cleared to YELLOW (Caution). Train authorized at restricted caution speed.`;

  return {
    allowed: true,
    feedback: {
      id: `fb-${Date.now()}`,
      timestamp: timeStr,
      allowed: true,
      signalId,
      requestedAspect: targetAspect,
      reason: aspectNote,
    },
  };
}
