import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearMemoryCacheForRestartTest,
  ensureDatabaseLoaded,
  getAuditReport,
  getStationByCode,
  getStationServices,
  queryStations,
  queryTrains,
} from '../server/db/store.ts';
import { buildStationYard } from '../src/engine/trackBuilder.ts';
import {
  acceptRouteProposal,
  changeSignalAspect,
  createInitialSimulationState,
  spawnTrainIntoState,
  stepSimulation,
} from '../src/engine/simulationEngine.ts';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// =============================================================================
// PART A: STATION DATABASE COMPLETENESS & AUDIT TESTS (Tests 1 - 10)
// =============================================================================

runTest('DB-1 & DB-2: Source import verification & source vs DB count reconciliation (zero silent drops)', () => {
  const dmRaw = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'sources', 'datameet_stations.json'), 'utf8')
  );
  const prRaw = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'sources', 'prasenjit_stations.json'), 'utf8')
  );

  const audit = getAuditReport();
  assert.ok(audit.totalImportedStations >= dmRaw.features.length, 'DB must retain >= all raw DataMeet stations');
  assert.equal(audit.sourceComparison.length >= 3, true);

  for (const src of audit.sourceComparison) {
    assert.equal(
      src.missingFromTargetCount,
      0,
      `Source ${src.sourceName} has ${src.missingFromTargetCount} dropped records`
    );
    assert.equal(
      src.importedRecordCount + src.duplicatesMerged,
      src.rawRecordCount,
      `Count mismatch for source ${src.sourceName}`
    );
  }
  assert.ok(prRaw.length > 8000);
});

runTest('DB-3: Audit metrics cover active, passenger, halt, goods-only, unverified, duplicates & missing fields', () => {
  const audit = getAuditReport();
  assert.ok(audit.totalImportedStations > 8900);
  assert.ok(audit.activeOperationalStations > 7000);
  assert.ok(audit.passengerServingStations > 7000);
  assert.ok(audit.haltStations > 400);
  assert.ok(audit.goodsOnlyStations > 0);
  assert.ok(audit.unverifiedRecords > 0);
  assert.ok(audit.duplicateRecordsRemoved > 8000);
  assert.ok(audit.recordsPendingVerification > 0);
  assert.ok(audit.stateCoverage.length >= 30, 'Must cover all Indian states/UTs');
  assert.ok(audit.zoneCoverage.length >= 16, 'Must cover all Indian Railway zones');
  assert.ok(audit.totalRealTrainsImported > 5000);
  assert.ok(audit.totalScheduleStopsImported > 400000);
});

runTest('DB-4: Small stations (HALTs) searchable across multiple states', () => {
  const halts = queryStations({ category: 'HALT', pageSize: 200 });
  assert.ok(halts.total > 400, 'Expected 400+ HALT stations in database');
  const statesWithHalts = new Set(halts.items.map((s) => s.state));
  assert.ok(statesWithHalts.size >= 8, 'Halts must span multiple Indian states');

  const sanchi = queryStations({ q: 'Sanchi' });
  assert.ok(sanchi.items.some((s) => s.code === 'SCI' && s.stationCategory === 'HALT'));
});

runTest('DB-5: Search by station code and alternative/historical names', () => {
  const byCodeSC = queryStations({ q: 'SC' });
  assert.equal(byCodeSC.items[0]?.code, 'SC');

  const byOldHabibganj = queryStations({ q: 'Habibganj' });
  assert.ok(byOldHabibganj.items.some((s) => s.code === 'RKMP'));

  const byOldAllahabad = queryStations({ q: 'Allahabad' });
  assert.ok(byOldAllahabad.items.some((s) => s.code === 'PRYJ'));

  const byOldCSTM = queryStations({ q: 'CSTM' });
  assert.ok(byOldCSTM.items.some((s) => s.code === 'CSMT'));
});

runTest('DB-6: Complete directory pagination has zero truncation limits', () => {
  const page1 = queryStations({ page: 1, pageSize: 100 });
  const page89 = queryStations({ page: 89, pageSize: 100 });
  assert.ok(page1.total > 8900);
  assert.equal(page1.items.length, 100);
  assert.ok(page89.items.length > 0, 'Deep pagination beyond 8,800th record must return items');
  assert.notEqual(page1.items[0].code, page89.items[0].code);
});

runTest('DB-7: Launch simulation at a small HALT (SCI) and a GOODS_ONLY/OPERATIONAL point (XX-BECE)', () => {
  for (const code of ['SCI', 'XX-BECE']) {
    const station = getStationByCode(code);
    assert.ok(station, `Station ${code} must exist`);
    const servicesRes = getStationServices(code, 30);
    assert.ok(servicesRes && servicesRes.services.length > 0, `Services needed for ${code}`);

    const yard = buildStationYard(station);
    assert.ok(yard.segments.length >= 10);

    let sim = createInitialSimulationState(
      station,
      'INTERMEDIATE',
      'CLEAR',
      false,
      'MORNING',
      null,
      servicesRes.services,
      { dataSource: servicesRes.dataSource, lastUpdatedDate: servicesRes.lastUpdatedDate }
    );
    assert.equal(sim.station.code, code);
    assert.ok(sim.trains.length >= 1);
    sim = stepSimulation(sim, 0.5).state;
    assert.ok(sim.trains.length >= 1);
  }
});

runTest('DB-8: Search does not return only major stations', () => {
  const res = queryStations({ q: 'Pur', pageSize: 100 });
  const categories = new Set(res.items.map((s) => s.stationCategory));
  assert.ok(
    categories.has('INTERMEDIATE') || categories.has('HALT'),
    'Search must include intermediate/halt stations, not just major terminals'
  );
});

runTest('DB-9: Zero silent exclusions (records with missing state/zone/geometry remain preserved as UNKNOWN)', () => {
  const db = ensureDatabaseLoaded();
  const missingStateSample = db.stations.find((s) => s.state === 'UNKNOWN');
  assert.ok(missingStateSample, 'Stations missing coordinates & state must be preserved with UNKNOWN');

  const missingZoneSample = db.stations.find((s) => s.zoneCode === 'UNKNOWN');
  assert.ok(missingZoneSample, 'Stations missing zone must be preserved with UNKNOWN');

  const xxYard = getStationByCode('XX-BECE');
  assert.ok(xxYard, 'Operational yard XX-BECE must not be skipped');
});

runTest('DB-10: Database persists across simulated server restart', () => {
  const beforeAudit = getAuditReport();
  clearMemoryCacheForRestartTest();
  const reloaded = ensureDatabaseLoaded();
  assert.equal(reloaded.stations.length, beforeAudit.totalImportedStations);
  assert.equal(reloaded.trains.length, beforeAudit.totalRealTrainsImported);
});

// =============================================================================
// PART B: REAL INDIAN TRAINS & DYNAMIC DISTRIBUTION TESTS
// =============================================================================

runTest('TR-1: Comprehensive real Indian Railways train categories exist in database', () => {
  const expectedCategories = [
    'VANDE_BHARAT',
    'AMRIT_BHARAT',
    'RAJDHANI',
    'SHATABDI',
    'JAN_SHATABDI',
    'DURONTO',
    'GARIB_RATH',
    'HUMSAFAR',
    'ANTYODAYA',
    'SUPERFAST',
    'EXPRESS',
    'INTERCITY',
    'PASSENGER',
    'MEMU',
    'DEMU',
    'LOCAL_EMU',
    'SPECIAL',
  ];
  for (const cat of expectedCategories) {
    const res = queryTrains('', cat, 1, 5);
    assert.ok(res.total > 0, `Expected real trains for category ${cat}`);
  }
});

runTest('TR-2: 5 diverse stations receive distinct route-authentic trains (no generic repetition)', () => {
  const codes = ['SC', 'MAS', 'CSMT', 'SCI', 'NDLS'];
  const trainSets = new Map<string, Set<string>>();

  for (const code of codes) {
    const svcRes = getStationServices(code, 40);
    assert.ok(svcRes, `Services missing for ${code}`);
    const realNums = new Set(
      svcRes.services.filter((s) => !s.isSimulatedService).map((s) => s.number)
    );
    assert.ok(realNums.size >= 10, `Expected >=10 real trains for ${code}, got ${realNums.size}`);
    trainSets.set(code, realNums);
  }

  // Verify Chennai (MAS) and New Delhi (NDLS) and Mumbai (CSMT) do NOT share identical service lists
  const masSet = trainSets.get('MAS')!;
  const ndlsSet = trainSets.get('NDLS')!;
  const csmtSet = trainSets.get('CSMT')!;
  const scSet = trainSets.get('SC')!;

  const masVsNdlsOverlap = [...masSet].filter((n) => ndlsSet.has(n)).length;
  const scVsCsmtOverlap = [...scSet].filter((n) => csmtSet.has(n)).length;
  assert.ok(masVsNdlsOverlap < masSet.size * 0.4, 'MAS and NDLS must have distinct regional services');
  assert.ok(scVsCsmtOverlap < scSet.size * 0.4, 'SC and CSMT must have distinct regional services');

  // Hyderabad/Secunderabad should include real SCR trains & Vande Bharat 20701 or 20833 or Telangana/AP expresses
  const scServices = getStationServices('SC', 60)!;
  assert.ok(
    scServices.services.some((s) => s.zoneCode === 'SCR' || s.name.toLowerCase().includes('secunderabad') || s.name.toLowerCase().includes('hyderabad')),
    'Secunderabad must include authentic SCR/Secunderabad trains'
  );
});

runTest('TR-3: Complete train journeys include ordered intermediate stations & stopping vs passing flags', () => {
  const svcRes = getStationServices('CRD', 30)!;
  assert.ok(svcRes.passingCount > 0, 'Currey Road (CRD) must have verified non-stop pass-through trains');
  const passTrain = svcRes.services.find((s) => !s.requiresStop && !s.isSimulatedService);
  assert.ok(passTrain, 'Expected verified THROUGH pass train at CRD');
  assert.ok(passTrain.routeSequence.length >= 3, 'Pass-through train must expose route sequence');
  assert.ok(passTrain.dataSource.length > 5);
  assert.ok(passTrain.lastUpdatedDate.length >= 8);

  const scRes = getStationServices('SC', 30)!;
  const vbOrExp = scRes.services.find((s) => s.requiresStop && !s.isSimulatedService && s.routeSequence.length >= 4);
  assert.ok(vbOrExp, 'Expected stopping train at SC with multi-station route sequence');
});

runTest('TR-4: Dynamic multi-train spawning & route movement along real station services without duplicates', () => {
  const sc = getStationByCode('SC')!;
  const svcRes = getStationServices('SC', 50)!;
  let sim = createInitialSimulationState(
    sc,
    'INTERMEDIATE',
    'CLEAR',
    false,
    'MORNING',
    null,
    svcRes.services,
    { dataSource: svcRes.dataSource, lastUpdatedDate: svcRes.lastUpdatedDate }
  );
  sim.nextTrainSpawnSec = sim.simTimeSec + 9999;

  for (let i = 0; i < 3; i++) {
    sim = spawnTrainIntoState(sim).state;
  }

  assert.ok(sim.trains.length >= 3, 'Expected multiple simultaneous trains');
  const trainNums = sim.trains.map((t) => t.number);
  assert.equal(new Set(trainNums).size, trainNums.length, 'Active trains must never duplicate numbers');

  // Accept first proposal and clear signal to confirm real train advances smoothly
  const prop = sim.proposals.find((p) => p.status === 'PROPOSED');
  assert.ok(prop);
  sim = acceptRouteProposal(sim, prop.id).state;
  sim = changeSignalAspect(sim, prop.entrySignalId, 'YELLOW').state;
  const xBefore = sim.trains.find((t) => t.id === prop.trainId)!.x;
  for (let i = 0; i < 12; i++) {
    sim = stepSimulation(sim, 0.5).state;
  }
  const xAfter = sim.trains.find((t) => t.id === prop.trainId)?.x;
  assert.ok(xAfter !== undefined && xAfter !== xBefore, 'Real train must move smoothly along tracks');
});

runTest('TR-5: Unverified station with zero schedule rows clearly labels simulated fallback services', () => {
  const unverifiedServices = getStationServices('AEX', 20)!;
  assert.ok(unverifiedServices.services.length > 0);
  assert.equal(unverifiedServices.stoppingCount, 0);
  assert.equal(unverifiedServices.passingCount, 0);
  assert.ok(
    unverifiedServices.services.every((s) => s.isSimulatedService === true),
    'Unverified station with zero schedule rows must explicitly flag fallback services as simulated'
  );
});

console.log('\nALL STATION COMPLETENESS & REAL TRAIN DISTRIBUTION TESTS PASSED!');
