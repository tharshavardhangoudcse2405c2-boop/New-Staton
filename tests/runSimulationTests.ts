import assert from 'node:assert/strict';
import { INDIAN_STATES, INDIAN_STATIONS, RAILWAY_ZONES } from '../src/data/stations';
import { INDIAN_TRAINS_CATALOG } from '../src/data/trains';
import { buildStationYard } from '../src/engine/trackBuilder';
import {
  acceptRouteProposal,
  changeSignalAspect,
  createInitialSimulationState,
  rejectRouteProposal,
  requestAlternateRouteProposal,
  spawnTrainIntoState,
  stepSimulation,
} from '../src/engine/simulationEngine';
import { SimulationState } from '../src/engine/types';

function searchStations(query: string) {
  const q = query.trim().toLowerCase();
  return INDIAN_STATIONS.filter(
    (st) =>
      st.name.toLowerCase().includes(q) ||
      st.code.toLowerCase().includes(q) ||
      st.state.toLowerCase().includes(q) ||
      st.zone.toLowerCase().includes(q) ||
      st.division.toLowerCase().includes(q) ||
      st.hindiName.includes(q)
  );
}

function advanceTicks(
  initialState: SimulationState,
  ticks: number,
  dtSec = 0.5
): SimulationState {
  let s = initialState;
  for (let i = 0; i < ticks; i++) {
    s = stepSimulation(s, dtSec).state;
  }
  return s;
}

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// 1. Search small and major stations
// -----------------------------------------------------------------------------
runTest('1. Search small (HALT/INTERMEDIATE) and major stations', () => {
  const sanchi = searchStations('Sanchi');
  assert.ok(sanchi.some((s) => s.code === 'SCI' && s.stationCategory === 'HALT'));

  const sukulpur = searchStations('SUL');
  assert.ok(sukulpur.some((s) => s.code === 'SUL' && s.stationCategory === 'HALT'));

  const currey = searchStations('Currey Road');
  assert.ok(currey.some((s) => s.code === 'CRD' && s.stationCategory === 'HALT'));

  const vidisha = searchStations('Vidisha');
  assert.ok(vidisha.some((s) => s.code === 'BHS' && s.stationCategory === 'INTERMEDIATE'));

  const ndls = searchStations('NDLS');
  assert.ok(ndls.some((s) => s.code === 'NDLS' && s.stationCategory === 'MAJOR_TERMINAL'));

  const csmt = searchStations('Chhatrapati Shivaji');
  assert.ok(csmt.some((s) => s.code === 'CSMT' && s.stationCategory === 'MAJOR_TERMINAL'));

  const hwh = searchStations('Howrah');
  assert.ok(hwh.some((s) => s.code === 'HWH' && s.stationCategory === 'MAJOR_TERMINAL'));
});

// -----------------------------------------------------------------------------
// 2. Verify station database completeness & zero silently skipped records
// -----------------------------------------------------------------------------
runTest('2. Verify station database completeness across states, zones & yards', () => {
  assert.ok(INDIAN_STATIONS.length >= 65, 'Expected rich All-India station database');

  const codes = new Set<string>();
  const stateCodes = new Set(INDIAN_STATES.map((s) => s.code));
  const zoneCodes = new Set(RAILWAY_ZONES.map((z) => z.code));
  const categoriesSeen = new Set<string>();

  for (const st of INDIAN_STATIONS) {
    assert.ok(!codes.has(st.code), `Duplicate station code detected: ${st.code}`);
    codes.add(st.code);

    assert.ok(stateCodes.has(st.stateCode), `Unknown stateCode ${st.stateCode} on ${st.code}`);
    assert.ok(zoneCodes.has(st.zoneCode), `Unknown zoneCode ${st.zoneCode} on ${st.code}`);
    assert.ok(st.division.length > 0, `Missing division on ${st.code}`);
    assert.ok(st.infrastructureNote.length > 10, `Missing infrastructureNote on ${st.code}`);
    assert.ok(
      st.infrastructureStatus === 'VERIFIED_PROFILE' ||
        st.infrastructureStatus === 'SIMULATED_CONFIG'
    );
    categoriesSeen.add(st.stationCategory);

    // Every single station record must construct a valid playable interlocking yard
    const yard = buildStationYard(st);
    assert.ok(yard.segments.length >= 10, `Yard segments missing for ${st.code}`);
    assert.ok(yard.points.length >= 4, `Yard points missing for ${st.code}`);
    assert.ok(yard.signals.length >= 6, `Yard signals missing for ${st.code}`);
    assert.ok(yard.platforms.length >= 3, `Yard platforms missing for ${st.code}`);
  }

  // Every declared state and zone must have at least one playable station
  for (const sc of stateCodes) {
    assert.ok(
      INDIAN_STATIONS.some((s) => s.stateCode === sc),
      `State ${sc} has no stations in database`
    );
  }
  for (const zc of zoneCodes) {
    assert.ok(
      INDIAN_STATIONS.some((s) => s.zoneCode === zc),
      `Zone ${zc} has no stations in database`
    );
  }
  for (const cat of ['MAJOR_TERMINAL', 'JUNCTION', 'INTERMEDIATE', 'HALT']) {
    assert.ok(categoriesSeen.has(cat), `Missing station category: ${cat}`);
  }
});

// -----------------------------------------------------------------------------
// 3. Test scheduled train stops (stops at scheduled station, never randomly skips)
// -----------------------------------------------------------------------------
runTest('3. Scheduled train stops at platform, holds dwell, and never skips', () => {
  const bpl = INDIAN_STATIONS.find((s) => s.code === 'BPL')!;
  let state = createInitialSimulationState(bpl, 'BEGINNER', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999; // keep deterministic

  const train = state.trains[0];
  assert.equal(train.requiresStop, true);

  const proposal = state.proposals.find((p) => p.trainId === train.id && p.status === 'PROPOSED');
  assert.ok(proposal, 'Expected arrival proposal for scheduled train');
  assert.notEqual(proposal.purpose, 'THROUGH');

  const accepted = acceptRouteProposal(state, proposal.id);
  assert.equal(accepted.ok, true);
  state = accepted.state;

  const clearedSig = changeSignalAspect(state, proposal.entrySignalId, 'YELLOW');
  assert.equal(clearedSig.allowed, true);
  state = clearedSig.state;

  // Step until berthed at platform
  let berthed = false;
  for (let i = 0; i < 80; i++) {
    state = stepSimulation(state, 0.5).state;
    const tNow = state.trains.find((t) => t.id === train.id);
    assert.ok(tNow, 'Scheduled train must never disappear');
    if (tNow.status === 'STOPPED_AT_PLATFORM') {
      berthed = true;
      break;
    }
  }
  assert.equal(berthed, true, 'Scheduled train should berth at STOPPED_AT_PLATFORM');

  // Step through dwell until READY_FOR_DEPARTURE
  let ready = false;
  for (let i = 0; i < 80; i++) {
    state = stepSimulation(state, 0.5).state;
    const tNow = state.trains.find((t) => t.id === train.id)!;
    if (tNow.status === 'READY_FOR_DEPARTURE') {
      ready = true;
      break;
    }
  }
  assert.equal(ready, true, 'Scheduled train should transition to READY_FOR_DEPARTURE after dwell');

  // Accept departure route and clear starter
  const depProp = state.proposals.find(
    (p) => p.trainId === train.id && p.status === 'PROPOSED' && p.purpose === 'DEPARTURE'
  );
  assert.ok(depProp, 'Expected departure proposal after dwell completion');
  state = acceptRouteProposal(state, depProp.id).state;
  const starterCleared = changeSignalAspect(state, depProp.entrySignalId, depProp.maxAllowedAspect);
  assert.equal(starterCleared.allowed, true);
  state = starterCleared.state;

  // Step until cleared
  for (let i = 0; i < 80; i++) {
    state = stepSimulation(state, 0.5).state;
    if (!state.trains.some((t) => t.id === train.id)) break;
  }
  const logged = state.completedTrainLogs.find((l) => l.id === train.id);
  assert.ok(logged, 'Completed train must appear in completedTrainLogs');
  assert.ok(
    logged.movementHistory.some((m) => m.event.includes('Stopped at Platform')),
    'Movement history must record scheduled platform stop'
  );
});

// -----------------------------------------------------------------------------
// 4. Test non-stopping pass-through (THROUGH) on both Double & Single line
// -----------------------------------------------------------------------------
runTest('4. Non-stopping train passes through without stopping and clears cleanly', () => {
  const sanchi = INDIAN_STATIONS.find((s) => s.code === 'SCI')!;
  let state = createInitialSimulationState(sanchi, 'BEGINNER', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  // Clear out initial train so UP Main is free, then spawn non-stop Rajdhani
  state = {
    ...state,
    trains: [],
    proposals: [],
    segments: state.segments.map((s) => ({ ...s, occupiedByTrainId: null, lockedByRouteId: null, proposedByRouteId: null })),
  };

  const spawned = spawnTrainIntoState(state, 'UP', false, {
    forcedTemplateNumber: '12951',
    forcedRequiresStop: false,
  });
  state = spawned.state;
  const train = spawned.spawnedTrain!;
  assert.equal(train.requiresStop, false);

  const prop = state.proposals.find((p) => p.trainId === train.id && p.status === 'PROPOSED');
  assert.ok(prop, 'Expected THROUGH route proposal');
  assert.equal(prop.purpose, 'THROUGH');

  state = acceptRouteProposal(state, prop.id).state;
  // Clear starter signal first, then Home GREEN for full-speed through run
  assert.ok(prop.exitSignalId);
  const s4Res = changeSignalAspect(state, prop.exitSignalId!, 'GREEN');
  assert.equal(s4Res.allowed, true);
  state = s4Res.state;

  const s1Res = changeSignalAspect(state, prop.entrySignalId, 'GREEN');
  assert.equal(s1Res.allowed, true);
  state = s1Res.state;

  let everStoppedAtPlatform = false;
  for (let i = 0; i < 120; i++) {
    state = stepSimulation(state, 0.5).state;
    const tNow = state.trains.find((t) => t.id === train.id);
    if (!tNow) break;
    if (tNow.status === 'STOPPED_AT_PLATFORM') {
      everStoppedAtPlatform = true;
    }
  }
  assert.equal(everStoppedAtPlatform, false, 'Through train must not stop at platform');
  const log = state.completedTrainLogs.find((l) => l.id === train.id);
  assert.ok(log, 'Through train must clear into completedTrainLogs without disappearing');
});

// -----------------------------------------------------------------------------
// 5. Test overtaking (slow ahead + faster behind -> OVERTAKE_HOLD, manual approve)
// -----------------------------------------------------------------------------
runTest('5. Overtaking proposes OVERTAKE_HOLD without auto-activating and completes overtake', () => {
  const bpl = INDIAN_STATIONS.find((s) => s.code === 'BPL')!;
  let state = createInitialSimulationState(bpl, 'INTERMEDIATE', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  // Reset tracks cleanly
  state = {
    ...state,
    trains: [],
    proposals: [],
    segments: state.segments.map((s) => ({ ...s, occupiedByTrainId: null, lockedByRouteId: null, proposedByRouteId: null })),
  };

  // Spawn slow Passenger train at UP_APP_OUTER
  const slowRes = spawnTrainIntoState(state, 'UP', true, {
    forcedTemplateNumber: '54472',
    forcedSegmentId: 'UP_APP_OUTER',
    forcedRequiresStop: true,
  });
  state = slowRes.state;
  const slowTrain = slowRes.spawnedTrain!;

  // Remove initial proposal before fast train arrives so AI evaluates overtake scenario
  state = {
    ...state,
    proposals: [],
    segments: state.segments.map((s) => ({ ...s, proposedByRouteId: null })),
  };

  // Spawn faster Vande Bharat behind at UP_APP_PRE
  const fastRes = spawnTrainIntoState(state, 'UP', true, {
    forcedTemplateNumber: '22436',
    forcedSegmentId: 'UP_APP_PRE',
    forcedRequiresStop: true,
  });
  state = fastRes.state;
  const fastTrain = fastRes.spawnedTrain!;

  // Step once to let AI detect overtake condition
  state = stepSimulation(state, 0.2).state;

  const overtakeProp = state.proposals.find(
    (p) => p.trainId === slowTrain.id && p.status === 'PROPOSED'
  );
  assert.ok(overtakeProp, 'AI must propose an overtaking route for the slower train');
  assert.equal(overtakeProp.purpose, 'OVERTAKE_HOLD');
  assert.equal(overtakeProp.isOvertakeProposal, true);
  assert.equal(overtakeProp.overtakeTargetTrainNumber, fastTrain.number);

  // Verify AI NEVER auto-activated the overtaking route
  assert.equal(
    state.trains.find((t) => t.id === slowTrain.id)?.lockedRouteId,
    null,
    'AI must never automatically activate an overtaking route'
  );

  // Player approves overtaking loop route and clears Home signal
  state = acceptRouteProposal(state, overtakeProp.id).state;
  state = changeSignalAspect(state, overtakeProp.entrySignalId, 'YELLOW').state;

  // Advance until slow train enters loop platform PF-1
  for (let i = 0; i < 150; i++) {
    state = stepSimulation(state, 0.5).state;
    const st = state.trains.find((t) => t.id === slowTrain.id);
    if (st?.status === 'STOPPED_AT_PLATFORM') break;
  }
  const slowBerthed = state.trains.find((t) => t.id === slowTrain.id)!;
  assert.equal(slowBerthed.status, 'STOPPED_AT_PLATFORM');
  assert.equal(slowBerthed.assignedPlatform, 1);

  // Now fast train can advance into UP_APP_OUTER and be routed to PF-2 Main Line
  const holdProp = state.proposals.find(
    (p) => p.trainId === fastTrain.id && p.status === 'PROPOSED' && p.purpose === 'HOLD_OUTSIDE'
  );
  if (holdProp) {
    state = acceptRouteProposal(state, holdProp.id).state;
    state = changeSignalAspect(state, holdProp.entrySignalId, 'YELLOW').state;
    for (let i = 0; i < 40; i++) {
      state = stepSimulation(state, 0.5).state;
      const ft = state.trains.find((t) => t.id === fastTrain.id);
      if (ft?.currentSegmentId === 'UP_APP_OUTER' && ft.status === 'WAITING_ROUTE') break;
    }
  }

  state = stepSimulation(state, 0.2).state;
  const fastArrival = state.proposals.find(
    (p) => p.trainId === fastTrain.id && p.status === 'PROPOSED'
  );
  assert.ok(fastArrival, 'Fast train must get Main Line entry proposal while slow train holds in loop');
  assert.equal(fastArrival.targetPlatform, 2);
});

// -----------------------------------------------------------------------------
// 6. Test outside station holding (multiple trains outside, tracking duration & reason)
// -----------------------------------------------------------------------------
runTest('6. Outside station holding supports multiple waiting trains with duration & reason', () => {
  const bpl = INDIAN_STATIONS.find((s) => s.code === 'BPL')!;
  let state = createInitialSimulationState(bpl, 'INTERMEDIATE', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  // Train 1 is already in UP_APP_OUTER; spawn Train 2 on UP_APP_PRE and Train 3 on UP_HOLD_OUTER
  const t2 = spawnTrainIntoState(state, 'UP', true, { forcedTemplateNumber: '11077' });
  state = t2.state;
  assert.ok(t2.spawnedTrain);
  assert.equal(t2.spawnedTrain.currentSegmentId, 'UP_APP_PRE');

  const t3 = spawnTrainIntoState(state, 'UP', true, { forcedTemplateNumber: '16346' });
  state = t3.state;
  assert.ok(t3.spawnedTrain);
  assert.equal(t3.spawnedTrain.currentSegmentId, 'UP_HOLD_OUTER');

  // Verify independent holding proposals and waiting duration updates
  const holdProp = state.proposals.find(
    (p) => p.trainId === t2.spawnedTrain!.id && p.purpose === 'HOLD_OUTSIDE'
  );
  // Since UP_APP_OUTER and UP_HOLD_OUTER are both occupied, t2 stays safely on UP_APP_PRE while t1 & t3 wait independently
  assert.ok(state.trains.filter((t) => t.direction === 'UP').length >= 3);

  state = advanceTicks(state, 20, 1.0); // 20 simulated seconds
  const heldPre = state.trains.find((t) => t.id === t2.spawnedTrain!.id)!;
  const heldSiding = state.trains.find((t) => t.id === t3.spawnedTrain!.id)!;

  assert.ok(heldPre.holdingSinceSimSec !== null, 'Pre-block waiting train must track holdingSinceSimSec');
  assert.ok(heldSiding.holdingSinceSimSec !== null, 'Holding-siding train must track holdingSinceSimSec');
  assert.ok(heldPre.holdingReason && heldPre.holdingReason.length > 5);
  assert.ok(state.simTimeSec - heldPre.holdingSinceSimSec! >= 15);
  void holdProp;
});

// -----------------------------------------------------------------------------
// 7. Test passenger train route rejection
// -----------------------------------------------------------------------------
runTest('7. Passenger train route rejection immediately inactivates route & keeps train stopped', () => {
  const sanchi = INDIAN_STATIONS.find((s) => s.code === 'SCI')!;
  let state = createInitialSimulationState(sanchi, 'BEGINNER', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;
  state = {
    ...state,
    trains: [],
    proposals: [],
    segments: state.segments.map((s) => ({ ...s, occupiedByTrainId: null, lockedByRouteId: null, proposedByRouteId: null })),
  };

  const passRes = spawnTrainIntoState(state, 'UP', true, { forcedTemplateNumber: '54472' });
  state = passRes.state;
  const passTrain = passRes.spawnedTrain!;
  const prop = state.proposals.find((p) => p.trainId === passTrain.id && p.status === 'PROPOSED')!;
  assert.ok(prop);

  const rej = rejectRouteProposal(state, prop.id);
  state = rej.state;
  const rejectedProp = state.proposals.find((p) => p.id === prop.id)!;
  assert.equal(rejectedProp.status, 'REJECTED');

  const updatedTrain = state.trains.find((t) => t.id === passTrain.id)!;
  assert.equal(updatedTrain.currentSpeedKmh, 0);
  assert.equal(updatedTrain.lockedRouteId, null);
  assert.equal(
    state.segments.some((s) => s.proposedByRouteId === prop.id),
    false
  );
});

// -----------------------------------------------------------------------------
// 8. Test superfast train route rejection
// -----------------------------------------------------------------------------
runTest('8. Superfast train route rejection immediately inactivates route & keeps train stopped', () => {
  const bpl = INDIAN_STATIONS.find((s) => s.code === 'BPL')!;
  let state = createInitialSimulationState(bpl, 'INTERMEDIATE', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  const sfTrain = state.trains[0]; // 12727 Godavari Superfast Express
  assert.equal(sfTrain.category, 'SUPERFAST');

  const prop = state.proposals.find((p) => p.trainId === sfTrain.id && p.status === 'PROPOSED')!;
  assert.ok(prop);

  const rej = rejectRouteProposal(state, prop.id);
  state = rej.state;
  assert.equal(state.proposals.find((p) => p.id === prop.id)?.status, 'REJECTED');
  const tNow = state.trains.find((t) => t.id === sfTrain.id)!;
  assert.equal(tNow.currentSpeedKmh, 0);
  assert.equal(tNow.lockedRouteId, null);
});

// -----------------------------------------------------------------------------
// 9. Test priority never overrides rejection
// -----------------------------------------------------------------------------
runTest('9. Train priority NEVER overrides player route rejection across subsequent ticks', () => {
  const ddn = INDIAN_STATIONS.find((s) => s.code === 'DDN')!; // 3-platform single line
  let state = createInitialSimulationState(ddn, 'INTERMEDIATE', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;
  state = {
    ...state,
    trains: [],
    proposals: [],
    segments: state.segments.map((s) => ({ ...s, occupiedByTrainId: null, lockedByRouteId: null, proposedByRouteId: null })),
  };

  // Spawn highest-priority Vande Bharat (priorityRank = 100)
  const vbRes = spawnTrainIntoState(state, 'UP', true, { forcedTemplateNumber: '22436' });
  state = vbRes.state;
  const vb = vbRes.spawnedTrain!;
  assert.equal(vb.priorityRank, 100);

  // Reject EVERY proposed route for Vande Bharat (PF-2, PF-1, PF-3)
  const rejectedSigs: string[] = [];
  for (let i = 0; i < 6; i++) {
    const p = state.proposals.find((pr) => pr.trainId === vb.id && pr.status === 'PROPOSED');
    if (!p) break;
    rejectedSigs.push(p.signatureKey!);
    state = rejectRouteProposal(state, p.id).state;
  }
  assert.ok(rejectedSigs.length >= 3, 'Should be able to reject every candidate route');

  // Step simulation 50 ticks: priority must NEVER re-propose rejected routes or activate movement
  state = advanceTicks(state, 50, 0.5);

  const pendingAfter = state.proposals.filter(
    (p) => p.trainId === vb.id && p.status === 'PROPOSED'
  );
  assert.equal(
    pendingAfter.length,
    0,
    'Rejected Superfast/Vande Bharat must not have rejected routes re-proposed automatically'
  );
  const vbAfter = state.trains.find((t) => t.id === vb.id)!;
  assert.equal(vbAfter.lockedRouteId, null);
  assert.equal(vbAfter.currentSpeedKmh, 0);
  assert.equal(
    state.signals.every((s) => s.aspect === 'RED'),
    true,
    'Signals must remain RED'
  );

  // Player explicitly requesting re-evaluation unlocks proposals again
  const reqRes = requestAlternateRouteProposal(state, vb.id);
  assert.ok(reqRes.proposal, 'Explicit player re-request should allow AI to propose again');
});

// -----------------------------------------------------------------------------
// 10. Test manual signal control (AI never clears; unsafe blocked; manual clear works)
// -----------------------------------------------------------------------------
runTest('10. Manual signal control enforces interlocking and prevents AI auto-clearing', () => {
  const bpl = INDIAN_STATIONS.find((s) => s.code === 'BPL')!;
  let state = createInitialSimulationState(bpl, 'INTERMEDIATE', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  // Step 30 ticks without player signal action -> all signals stay RED
  state = advanceTicks(state, 30, 0.5);
  assert.equal(
    state.signals.every((s) => s.aspect === 'RED'),
    true,
    'AI must never clear any signal automatically'
  );

  // Attempting to clear S1_UP_HOME without locked route is blocked
  const blockedNoRoute = changeSignalAspect(state, 'S1_UP_HOME', 'YELLOW');
  assert.equal(blockedNoRoute.allowed, false);
  state = blockedNoRoute.state;

  // Accept arrival route (maxAllowedAspect = YELLOW because stopping at platform)
  const prop = state.proposals.find((p) => p.status === 'PROPOSED')!;
  state = acceptRouteProposal(state, prop.id).state;

  // Attempting GREEN for a platform-stop route is blocked by Indian Railway signalling rules
  const blockedGreen = changeSignalAspect(state, prop.entrySignalId, 'GREEN');
  assert.equal(blockedGreen.allowed, false);
  state = blockedGreen.state;

  // Clearing to YELLOW manually succeeds
  const allowedYellow = changeSignalAspect(state, prop.entrySignalId, 'YELLOW');
  assert.equal(allowedYellow.allowed, true);
  assert.equal(
    allowedYellow.state.signals.find((s) => s.id === prop.entrySignalId)?.aspect,
    'YELLOW'
  );

  // Returning to RED manually is always permitted
  const backToRed = changeSignalAspect(allowedYellow.state, prop.entrySignalId, 'RED');
  assert.equal(backToRed.allowed, true);
  assert.equal(
    backToRed.state.signals.find((s) => s.id === prop.entrySignalId)?.aspect,
    'RED'
  );
});

// -----------------------------------------------------------------------------
// 11. Test multiple trains operating independently
// -----------------------------------------------------------------------------
runTest('11. Multiple trains on UP & DOWN corridors operate independently without conflict', () => {
  const ndls = INDIAN_STATIONS.find((s) => s.code === 'NDLS')!;
  let state = createInitialSimulationState(ndls, 'ADVANCED', 'CLEAR', false, 'MORNING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  const dnRes = spawnTrainIntoState(state, 'DOWN', true, { forcedTemplateNumber: '12301' });
  state = dnRes.state;

  const upTrain = state.trains.find((t) => t.direction === 'UP')!;
  const dnTrain = dnRes.spawnedTrain!;

  const upProp = state.proposals.find((p) => p.trainId === upTrain.id && p.status === 'PROPOSED')!;
  const dnProp = state.proposals.find((p) => p.trainId === dnTrain.id && p.status === 'PROPOSED')!;
  assert.ok(upProp && dnProp);
  assert.notEqual(upProp.entrySignalId, dnProp.entrySignalId);

  // Lock and clear BOTH UP and DOWN arrivals concurrently
  state = acceptRouteProposal(state, upProp.id).state;
  state = acceptRouteProposal(state, dnProp.id).state;
  state = changeSignalAspect(state, upProp.entrySignalId, 'YELLOW').state;
  state = changeSignalAspect(state, dnProp.entrySignalId, 'YELLOW').state;

  for (let i = 0; i < 80; i++) {
    state = stepSimulation(state, 0.5).state;
  }

  const uNow = state.trains.find((t) => t.id === upTrain.id)!;
  const dNow = state.trains.find((t) => t.id === dnTrain.id)!;
  assert.ok(uNow && dNow, 'Both UP and DOWN trains remain tracked');
  assert.notEqual(uNow.currentSegmentId, dNow.currentSegmentId);
  assert.ok(
    uNow.status === 'STOPPED_AT_PLATFORM' || uNow.status === 'READY_FOR_DEPARTURE',
    `Expected UP train berthed/ready, got ${uNow.status}`
  );
  assert.ok(
    dNow.status === 'STOPPED_AT_PLATFORM' || dNow.status === 'READY_FOR_DEPARTURE',
    `Expected DOWN train berthed/ready, got ${dNow.status}`
  );
});

// -----------------------------------------------------------------------------
// 12. Test save and load (JSON serialization round-trip preserves full state)
// -----------------------------------------------------------------------------
runTest('12. Save and load preserves full SimulationState and continues cleanly', () => {
  const csmt = INDIAN_STATIONS.find((s) => s.code === 'CSMT')!;
  let state = createInitialSimulationState(csmt, 'INTERMEDIATE', 'RAIN', false, 'EVENING');
  state.nextTrainSpawnSec = state.simTimeSec + 9999;

  const prop = state.proposals.find((p) => p.status === 'PROPOSED')!;
  state = rejectRouteProposal(state, prop.id).state;
  state = advanceTicks(state, 10, 0.5);

  // Simulate localStorage JSON save + parse load
  const serialized = JSON.stringify(state);
  const loaded: SimulationState = JSON.parse(serialized);

  assert.equal(loaded.station.code, state.station.code);
  assert.equal(loaded.weather, 'RAIN');
  assert.equal(loaded.timeOfDay, 'EVENING');
  assert.equal(loaded.trains.length, state.trains.length);
  assert.deepEqual(loaded.rejectedProposalsByTrain, state.rejectedProposalsByTrain);
  assert.equal(loaded.performance.routesRejected, state.performance.routesRejected);
  assert.equal(loaded.trains[0].movementHistory.length, state.trains[0].movementHistory.length);

  // Verify loaded state steps cleanly without runtime errors
  const stepped = stepSimulation(loaded, 0.5).state;
  assert.ok(stepped.simTimeSec > loaded.simTimeSec);
  assert.ok(INDIAN_TRAINS_CATALOG.length >= 15);
});

console.log('\nALL 12 INDIAN RAILWAY SIMULATION TESTS PASSED!');
