import fs from 'node:fs';
import path from 'node:path';
import type {
  OperationalStatus,
  RouteStopSummary,
  StationCategory,
  StationDefinition,
  StationTrainService,
  TrainCategory,
  TrainDirection,
} from '../../src/engine/types.ts';
import type {
  ImportedTrainRecord,
  PaginatedStationsResponse,
  StationAuditReport,
  StationServicesResponse,
} from '../../src/engine/dbTypes.ts';
import { runStationAndTrainImport, writeImportedDatabaseToDisk } from './importer.ts';

const IMPORTED_DIR = path.join(process.cwd(), 'data', 'imported');
const STATIONS_FILE = path.join(IMPORTED_DIR, 'stations.db.json');
const TRAINS_FILE = path.join(IMPORTED_DIR, 'trains.db.json');
const INDEX_FILE = path.join(IMPORTED_DIR, 'station_services_index.db.json');
const AUDIT_FILE = path.join(IMPORTED_DIR, 'audit.json');

const ALIAS_CODE_MAP: Record<string, string> = {
  CSTM: 'CSMT',
  HBJ: 'RKMP',
  ALD: 'PRYJ',
  MGS: 'DDU',
  JHS: 'VGLJ',
  BCT: 'MMCT',
};

interface DbCache {
  stations: StationDefinition[];
  stationByCode: Map<string, StationDefinition>;
  trains: ImportedTrainRecord[];
  trainByNumber: Map<string, ImportedTrainRecord>;
  stationServicesIndex: Record<string, { stopping: string[]; passing: string[] }>;
  audit: StationAuditReport;
  facets: PaginatedStationsResponse['facets'];
}

let cache: DbCache | null = null;

function buildFacets(stations: StationDefinition[]): PaginatedStationsResponse['facets'] {
  const stateMap = new Map<string, { code: string; name: string; count: number }>();
  const zoneMap = new Map<string, number>();
  const divMap = new Map<string, number>();
  const catMap = new Map<StationCategory, number>();
  const statMap = new Map<OperationalStatus, number>();

  for (const st of stations) {
    const sc = st.stateCode || 'UNK';
    const prevState = stateMap.get(sc) ?? { code: sc, name: st.state || 'UNKNOWN', count: 0 };
    prevState.count++;
    stateMap.set(sc, prevState);

    const zc = st.zoneCode || 'UNKNOWN';
    zoneMap.set(zc, (zoneMap.get(zc) ?? 0) + 1);

    const div = st.division || 'UNKNOWN';
    divMap.set(div, (divMap.get(div) ?? 0) + 1);

    catMap.set(st.stationCategory, (catMap.get(st.stationCategory) ?? 0) + 1);
    const op = st.operationalStatus ?? 'ACTIVE';
    statMap.set(op, (statMap.get(op) ?? 0) + 1);
  }

  return {
    states: Array.from(stateMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    zones: Array.from(zoneMap.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count),
    divisions: Array.from(divMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    categories: Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    statuses: Array.from(statMap.entries())
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count),
  };
}

function hydrateCache(
  stations: StationDefinition[],
  trains: ImportedTrainRecord[],
  stationServicesIndex: Record<string, { stopping: string[]; passing: string[] }>,
  audit: StationAuditReport
): DbCache {
  const stationByCode = new Map<string, StationDefinition>();
  for (const st of stations) {
    stationByCode.set(st.code.toUpperCase(), st);
  }
  const trainByNumber = new Map<string, ImportedTrainRecord>();
  for (const tr of trains) {
    trainByNumber.set(tr.number, tr);
  }
  return {
    stations,
    stationByCode,
    trains,
    trainByNumber,
    stationServicesIndex,
    audit,
    facets: buildFacets(stations),
  };
}

export function ensureDatabaseLoaded(): DbCache {
  if (cache) return cache;

  const filesExist =
    fs.existsSync(STATIONS_FILE) &&
    fs.existsSync(TRAINS_FILE) &&
    fs.existsSync(INDEX_FILE) &&
    fs.existsSync(AUDIT_FILE);

  if (filesExist) {
    const stations: StationDefinition[] = JSON.parse(fs.readFileSync(STATIONS_FILE, 'utf8'));
    const trains: ImportedTrainRecord[] = JSON.parse(fs.readFileSync(TRAINS_FILE, 'utf8'));
    const stationServicesIndex = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
    const audit: StationAuditReport = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8'));
    cache = hydrateCache(stations, trains, stationServicesIndex, audit);
    return cache;
  }

  const imported = runStationAndTrainImport();
  writeImportedDatabaseToDisk(imported);
  cache = hydrateCache(
    imported.stations,
    imported.trains,
    imported.stationServicesIndex,
    imported.audit
  );
  return cache;
}

export function refreshDatabaseFromSources(): StationAuditReport {
  const imported = runStationAndTrainImport();
  writeImportedDatabaseToDisk(imported);
  cache = hydrateCache(
    imported.stations,
    imported.trains,
    imported.stationServicesIndex,
    imported.audit
  );
  return imported.audit;
}

export function clearMemoryCacheForRestartTest(): void {
  cache = null;
}

export function getAuditReport(): StationAuditReport {
  return ensureDatabaseLoaded().audit;
}

export function getStationByCode(rawCode: string): StationDefinition | null {
  const db = ensureDatabaseLoaded();
  const up = rawCode.trim().toUpperCase();
  const canonical = ALIAS_CODE_MAP[up] ?? up;
  return db.stationByCode.get(canonical) ?? db.stationByCode.get(up) ?? null;
}

export interface StationQueryParams {
  q?: string;
  state?: string;
  zone?: string;
  division?: string;
  category?: string;
  status?: string;
  verifiedOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export function queryStations(params: StationQueryParams): PaginatedStationsResponse {
  const db = ensureDatabaseLoaded();
  const q = (params.q ?? '').trim().toLowerCase();
  const state = (params.state ?? 'ALL').trim();
  const zone = (params.zone ?? 'ALL').trim();
  const division = (params.division ?? 'ALL').trim();
  const category = (params.category ?? 'ALL').trim();
  const status = (params.status ?? 'ALL').trim();
  const verifiedOnly = Boolean(params.verifiedOnly);

  const filtered: Array<{ st: StationDefinition; score: number }> = [];

  for (const st of db.stations) {
    if (state !== 'ALL' && st.stateCode !== state && st.state.toLowerCase() !== state.toLowerCase()) {
      continue;
    }
    if (zone !== 'ALL' && st.zoneCode !== zone) continue;
    if (division !== 'ALL' && st.division !== division) continue;
    if (category !== 'ALL' && st.stationCategory !== category) continue;
    if (status !== 'ALL' && (st.operationalStatus ?? 'ACTIVE') !== status) continue;
    if (verifiedOnly && st.infrastructureStatus !== 'VERIFIED_PROFILE') continue;

    if (q) {
      const codeLow = st.code.toLowerCase();
      const nameLow = st.name.toLowerCase();
      const stateLow = st.state.toLowerCase();
      const divLow = st.division.toLowerCase();
      const distLow = (st.district ?? '').toLowerCase();
      const altMatch = (st.alternativeNames ?? []).some((a) => a.toLowerCase().includes(q));
      const exactCode = codeLow === q || (st.alternativeNames ?? []).some((a) => a.toLowerCase() === q);
      const prefixName = nameLow.startsWith(q);
      const matches =
        exactCode ||
        codeLow.includes(q) ||
        nameLow.includes(q) ||
        altMatch ||
        stateLow.includes(q) ||
        divLow.includes(q) ||
        distLow.includes(q) ||
        st.zoneCode.toLowerCase().includes(q) ||
        st.hindiName.includes(q);
      if (!matches) continue;

      const score = exactCode ? 1000 : codeLow.startsWith(q) ? 500 : prefixName ? 300 : 100;
      filtered.push({ st, score });
    } else {
      filtered.push({ st, score: 0 });
    }
  }

  if (q) {
    filtered.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.st.servingTrainCount ?? 0) - (a.st.servingTrainCount ?? 0);
    });
  }

  const pageSize = Math.max(1, Math.min(250, Number(params.pageSize) || 48));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(params.page) || 1));
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize).map((x) => x.st);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages,
    facets: db.facets,
  };
}

function inferDirectionFromTrain(train: ImportedTrainRecord, stationCode: string): TrainDirection {
  const digits = train.number.replace(/\D/g, '');
  const lastDigit = digits.length > 0 ? Number(digits[digits.length - 1]) : 0;
  if (Number.isFinite(lastDigit) && lastDigit > 0) {
    return lastDigit % 2 === 1 ? 'UP' : 'DOWN';
  }
  const idx = train.stops.findIndex((s) => s.stationCode === stationCode);
  return idx % 2 === 0 ? 'UP' : 'DOWN';
}

function categoryShowcaseWeight(cat: TrainCategory): number {
  switch (cat) {
    case 'VANDE_BHARAT':
      return 120;
    case 'AMRIT_BHARAT':
      return 115;
    case 'RAJDHANI':
      return 110;
    case 'SHATABDI':
      return 108;
    case 'DURONTO':
      return 105;
    case 'JAN_SHATABDI':
      return 100;
    case 'HUMSAFAR':
      return 98;
    case 'GARIB_RATH':
      return 95;
    case 'ANTYODAYA':
      return 92;
    case 'SUPERFAST':
      return 88;
    case 'INTERCITY':
      return 84;
    case 'EXPRESS':
      return 80;
    case 'MEMU':
      return 74;
    case 'DEMU':
      return 72;
    case 'LOCAL_EMU':
      return 70;
    case 'PASSENGER':
      return 68;
    case 'SPECIAL':
      return 50;
    case 'FREIGHT':
      return 30;
  }
}

function buildTrainServiceForStation(
  train: ImportedTrainRecord,
  station: StationDefinition,
  requiresStop: boolean
): StationTrainService {
  const stopIdx = train.stops.findIndex((s) => s.stationCode === station.code);
  let routeSequence: RouteStopSummary[];
  let prevName = station.upCorridor.split('/')[0].trim() || `${station.name} Outer`;
  let nextName = station.downCorridor.split('/')[0].trim() || `${station.name} Next`;
  let arrTime = '--:--';
  let depTime = '--:--';
  let day = 1;

  if (stopIdx >= 0) {
    const stStop = train.stops[stopIdx];
    arrTime = stStop.arrivalTime;
    depTime = stStop.departureTime;
    day = stStop.day;
    if (stopIdx > 0) prevName = train.stops[stopIdx - 1].stationName;
    if (stopIdx < train.stops.length - 1) nextName = train.stops[stopIdx + 1].stationName;

    // Extract representative journey window (Origin, up to 3 before, current, up to 4 after, Destination)
    if (train.stops.length <= 14) {
      routeSequence = train.stops;
    } else {
      const picked = new Map<number, RouteStopSummary>();
      picked.set(0, train.stops[0]);
      for (let i = Math.max(0, stopIdx - 3); i <= Math.min(train.stops.length - 1, stopIdx + 4); i++) {
        picked.set(i, train.stops[i]);
      }
      picked.set(train.stops.length - 1, train.stops[train.stops.length - 1]);
      routeSequence = Array.from(picked.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, v]) => v);
    }
  } else {
    // Pass-through detected along train route polyline: show origin -> current (non-stop) -> destination
    const mid: RouteStopSummary = {
      stationCode: station.code,
      stationName: `${station.name} (Non-Stop Pass)`,
      arrivalTime: 'PASS',
      departureTime: 'PASS',
      day: 1,
      scheduledStop: false,
    };
    const firstStops = train.stops.slice(0, 3);
    const lastStops = train.stops.slice(-3);
    routeSequence = [...firstStops, mid, ...lastStops];
    if (firstStops.length > 0) prevName = firstStops[firstStops.length - 1].stationName;
    if (lastStops.length > 0) nextName = lastStops[0].stationName;
  }

  return {
    number: train.number,
    name: train.name,
    category: train.category,
    locoClass: train.locoClass,
    maxSpeedKmh: train.maxSpeedKmh,
    lengthCoaches: train.lengthCoaches,
    defaultStopMinutes: requiresStop ? Math.max(2, train.defaultStopMinutes || 2) : 0,
    originCode: train.originCode,
    origin: train.originName,
    destinationCode: train.destinationCode,
    destination: train.destinationName,
    direction: inferDirectionFromTrain(train, station.code),
    requiresStop,
    stationArrivalTime: arrTime,
    stationDepartureTime: depTime,
    stationDay: day,
    routeSequence,
    previousStationName: prevName,
    nextStationName: nextName,
    isSimulatedService: train.isSimulatedService,
    dataSource: train.dataSource,
    lastUpdatedDate: train.lastUpdatedDate,
    zoneCode: train.zoneCode,
    distanceKm: train.distanceKm,
  };
}

export function getStationServices(
  rawCode: string,
  limit = 60
): StationServicesResponse | null {
  const db = ensureDatabaseLoaded();
  const station = getStationByCode(rawCode);
  if (!station) return null;

  const entry = db.stationServicesIndex[station.code] ?? { stopping: [], passing: [] };
  const stoppingTrains = entry.stopping
    .map((n) => db.trainByNumber.get(n))
    .filter((t): t is ImportedTrainRecord => Boolean(t));
  const passingTrains = entry.passing
    .map((n) => db.trainByNumber.get(n))
    .filter((t): t is ImportedTrainRecord => Boolean(t));

  // Pick a category-diverse cross-section of real stopping & passing services
  const diversify = (list: ImportedTrainRecord[], maxCount: number): ImportedTrainRecord[] => {
    const byCategory = new Map<TrainCategory, ImportedTrainRecord[]>();
    const sorted = [...list].sort(
      (a, b) => categoryShowcaseWeight(b.category) - categoryShowcaseWeight(a.category)
    );
    for (const tr of sorted) {
      const bucket = byCategory.get(tr.category) ?? [];
      bucket.push(tr);
      byCategory.set(tr.category, bucket);
    }
    const result: ImportedTrainRecord[] = [];
    const buckets = Array.from(byCategory.values());
    let round = 0;
    while (result.length < maxCount && buckets.some((b) => round < b.length)) {
      for (const b of buckets) {
        if (round < b.length && result.length < maxCount) {
          result.push(b[round]);
        }
      }
      round++;
    }
    return result;
  };

  const pickedStopping = diversify(stoppingTrains, Math.max(20, Math.floor(limit * 0.7)));
  const pickedPassing = diversify(passingTrains, Math.max(12, Math.floor(limit * 0.3)));

  const services: StationTrainService[] = [];
  const usedNumbers = new Set<string>();

  for (const tr of pickedStopping) {
    if (usedNumbers.has(tr.number)) continue;
    usedNumbers.add(tr.number);
    services.push(buildTrainServiceForStation(tr, station, true));
  }
  for (const tr of pickedPassing) {
    if (usedNumbers.has(tr.number)) continue;
    usedNumbers.add(tr.number);
    services.push(buildTrainServiceForStation(tr, station, false));
  }

  // Add simulated freight or simulated fallback service ONLY when needed & clearly flagged
  const connected = (station.connectedStationCodes ?? [])
    .map((c) => db.stationByCode.get(c))
    .filter((s): s is StationDefinition => Boolean(s));

  const prevLabel = connected[0]?.name ?? station.upCorridor.split('/')[0].trim() ?? `${station.zoneCode} Yard`;
  const nextLabel = connected[1]?.name ?? station.downCorridor.split('/')[0].trim() ?? `${station.zoneCode} Main`;

  if (services.length === 0) {
    // Station has zero verified passenger schedule rows (e.g., Goods yard, unscheduled halt, or unverified branch point)
    services.push(
      {
        number: `SIM-P-${station.code.slice(0, 4)}1`,
        name: `${prevLabel} – ${station.name} Simulated Passenger`,
        category: 'PASSENGER',
        locoClass: 'WDM-3A',
        maxSpeedKmh: 80,
        lengthCoaches: 10,
        defaultStopMinutes: 3,
        originCode: connected[0]?.code ?? 'ORIG',
        origin: prevLabel,
        destinationCode: connected[1]?.code ?? station.code,
        destination: nextLabel !== station.name ? nextLabel : station.name,
        direction: 'UP',
        requiresStop: station.operationalStatus !== 'GOODS_ONLY',
        stationArrivalTime: '08:40:00',
        stationDepartureTime: '08:43:00',
        stationDay: 1,
        routeSequence: [
          { stationCode: connected[0]?.code ?? 'ORIG', stationName: prevLabel, arrivalTime: '--:--', departureTime: '08:15:00', day: 1, scheduledStop: true },
          { stationCode: station.code, stationName: station.name, arrivalTime: '08:40:00', departureTime: '08:43:00', day: 1, scheduledStop: station.operationalStatus !== 'GOODS_ONLY' },
          { stationCode: connected[1]?.code ?? 'DEST', stationName: nextLabel, arrivalTime: '09:10:00', departureTime: '--:--', day: 1, scheduledStop: true },
        ],
        previousStationName: prevLabel,
        nextStationName: nextLabel,
        isSimulatedService: true,
        dataSource: 'Simulated Operational Timetable (No verified schedule rows in source)',
        lastUpdatedDate: station.lastVerifiedDate ?? '2026-04-01',
        zoneCode: station.zoneCode,
        distanceKm: 42,
      },
      {
        number: `SIM-M-${station.code.slice(0, 4)}2`,
        name: `${nextLabel} – ${prevLabel} Simulated MEMU Shuttle`,
        category: 'MEMU',
        locoClass: 'MEMU-8',
        maxSpeedKmh: 85,
        lengthCoaches: 8,
        defaultStopMinutes: 2,
        originCode: connected[1]?.code ?? 'ORIG',
        origin: nextLabel,
        destinationCode: connected[0]?.code ?? 'DEST',
        destination: prevLabel,
        direction: 'DOWN',
        requiresStop: station.operationalStatus !== 'GOODS_ONLY',
        stationArrivalTime: '09:15:00',
        stationDepartureTime: '09:17:00',
        stationDay: 1,
        routeSequence: [
          { stationCode: connected[1]?.code ?? 'ORIG', stationName: nextLabel, arrivalTime: '--:--', departureTime: '08:50:00', day: 1, scheduledStop: true },
          { stationCode: station.code, stationName: station.name, arrivalTime: '09:15:00', departureTime: '09:17:00', day: 1, scheduledStop: station.operationalStatus !== 'GOODS_ONLY' },
          { stationCode: connected[0]?.code ?? 'DEST', stationName: prevLabel, arrivalTime: '09:42:00', departureTime: '--:--', day: 1, scheduledStop: true },
        ],
        previousStationName: nextLabel,
        nextStationName: prevLabel,
        isSimulatedService: true,
        dataSource: 'Simulated Operational Timetable (No verified schedule rows in source)',
        lastUpdatedDate: station.lastVerifiedDate ?? '2026-04-01',
        zoneCode: station.zoneCode,
        distanceKm: 42,
      }
    );
  }

  // Always include 2 corridor freight rakes clearly tagged as simulated freight operations (required for overtaking & freight scenarios)
  const freightOrigin = connected[0]?.name ?? station.upCorridor.split('/')[0].trim() ?? `${station.zoneCode} Freight Yard`;
  const freightDest = connected[1]?.name ?? station.downCorridor.split('/')[0].trim() ?? `${station.zoneCode} ICD Yard`;
  services.push({
    number: `FRT-${station.code.slice(0, 4)}1`,
    name: `${station.zoneCode} BOXN Corridor Freight`,
    category: 'FREIGHT',
    locoClass: 'WAG-9H',
    maxSpeedKmh: 70,
    lengthCoaches: 42,
    defaultStopMinutes: 0,
    originCode: connected[0]?.code ?? 'YD1',
    origin: freightOrigin,
    destinationCode: connected[1]?.code ?? 'YD2',
    destination: freightDest,
    direction: 'UP',
    requiresStop: false,
    stationArrivalTime: 'PASS',
    stationDepartureTime: 'PASS',
    stationDay: 1,
    routeSequence: [
      { stationCode: connected[0]?.code ?? 'YD1', stationName: `${freightOrigin} Yard`, arrivalTime: '--:--', departureTime: '07:50:00', day: 1, scheduledStop: true },
      { stationCode: station.code, stationName: `${station.name} (Freight Through)`, arrivalTime: 'PASS', departureTime: 'PASS', day: 1, scheduledStop: false },
      { stationCode: connected[1]?.code ?? 'YD2', stationName: `${freightDest} Yard`, arrivalTime: '11:20:00', departureTime: '--:--', day: 1, scheduledStop: true },
    ],
    previousStationName: freightOrigin,
    nextStationName: freightDest,
    isSimulatedService: true,
    dataSource: 'Simulated IR Corridor Freight Operations (Public freight WTT not published)',
    lastUpdatedDate: station.lastVerifiedDate ?? '2026-04-01',
    zoneCode: station.zoneCode,
    distanceKm: 120,
  });

  // Interleave stopping, passing, and occasional freight so simulation spawns varied station-authentic traffic
  const stoppingList = services.filter((s) => s.requiresStop && !s.isSimulatedService);
  const passingList = services.filter((s) => !s.requiresStop && !s.isSimulatedService);
  const simulatedList = services.filter((s) => s.isSimulatedService);

  const ordered: StationTrainService[] = [];
  const maxLen = Math.max(stoppingList.length, passingList.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < stoppingList.length) ordered.push(stoppingList[i]);
    if (i % 2 === 1 && Math.floor(i / 2) < passingList.length) {
      ordered.push(passingList[Math.floor(i / 2)]);
    }
  }
  for (const p of passingList) {
    if (!ordered.includes(p)) ordered.push(p);
  }
  for (const sim of simulatedList) {
    ordered.push(sim);
  }

  return {
    stationCode: station.code,
    stationName: station.name,
    services: ordered,
    stoppingCount: stoppingTrains.length,
    passingCount: passingTrains.length,
    simulatedCount: simulatedList.length,
    connectedStations: connected.map((c) => ({
      code: c.code,
      name: c.name,
      stationCategory: c.stationCategory,
      state: c.state,
    })),
    dataSource:
      stoppingTrains.length + passingTrains.length > 0
        ? 'DataMeet Indian Railways Open Timetable + Official Modern Services Registry'
        : 'Simulated Operational Timetable (No verified passenger rows in source)',
    lastUpdatedDate: station.lastVerifiedDate ?? '2026-04-01',
  };
}

export function queryTrains(q = '', category = 'ALL', page = 1, pageSize = 40) {
  const db = ensureDatabaseLoaded();
  const ql = q.trim().toLowerCase();
  const filtered = db.trains.filter((t) => {
    if (category !== 'ALL' && t.category !== category) return false;
    if (!ql) return true;
    return (
      t.number.toLowerCase().includes(ql) ||
      t.name.toLowerCase().includes(ql) ||
      t.originCode.toLowerCase().includes(ql) ||
      t.destinationCode.toLowerCase().includes(ql) ||
      t.originName.toLowerCase().includes(ql) ||
      t.destinationName.toLowerCase().includes(ql)
    );
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const start = (safePage - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

export function getTrainByNumber(trainNumber: string): ImportedTrainRecord | null {
  const db = ensureDatabaseLoaded();
  return db.trainByNumber.get(trainNumber.trim()) ?? null;
}
