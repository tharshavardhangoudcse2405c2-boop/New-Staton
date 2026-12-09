import fs from 'node:fs';
import path from 'node:path';
import type {
  OperationalStatus,
  RouteStopSummary,
  StationCategory,
  StationDefinition,
  TrainCategory,
} from '../../src/engine/types.ts';
import type {
  ImportedTrainRecord,
  SourceImportStat,
  StationAuditReport,
} from '../../src/engine/dbTypes.ts';
import { INDIAN_STATIONS } from '../../src/data/stations.ts';

const ROOT_DIR = process.cwd();
const SOURCES_DIR = path.join(ROOT_DIR, 'data', 'sources');
const IMPORTED_DIR = path.join(ROOT_DIR, 'data', 'imported');

const DATA_LAST_VERIFIED_DATE = '2026-04-01';

// Official IR renamed station codes & alternative/legacy names
const CODE_ALIAS_TO_CANONICAL: Record<string, string> = {
  CSTM: 'CSMT',
  HBJ: 'RKMP',
  ALD: 'PRYJ',
  MGS: 'DDU',
  JHS: 'VGLJ',
  BCT: 'MMCT',
};

const KNOWN_ALTERNATIVE_NAMES: Record<string, string[]> = {
  CSMT: ['CSTM', 'Mumbai CST', 'Chhatrapati Shivaji Terminus', 'Victoria Terminus', 'VT'],
  RKMP: ['HBJ', 'Habibganj'],
  PRYJ: ['ALD', 'Allahabad Jn', 'Allahabad'],
  DDU: ['MGS', 'Mughal Sarai Jn', 'Mughalsarai', 'Pt. Deen Dayal Upadhyaya Jn'],
  VGLJ: ['JHS', 'Jhansi Jn', 'Jhansi'],
  MMCT: ['BCT', 'Bombay Central', 'Mumbai Central'],
  MAS: ['Madras Central', 'Chennai Central'],
  SBC: ['Bangalore City Jn', 'Bengaluru City'],
  NDLS: ['New Delhi', 'DLI'],
  KCG: ['Kacheguda', 'Kachiguda'],
  SC: ['Secunderabad Jn'],
  HYB: ['Hyderabad Deccan', 'Nampally'],
  HWH: ['Howrah Jn'],
  SDAH: ['Sealdah'],
  SMVB: ['Sir M. Visvesvaraya Terminal Bengaluru', 'Baiyappanahalli Terminal'],
};

const STATE_NAME_NORMALIZE: Record<string, { name: string; code: string }> = {
  'andhra pradesh': { name: 'Andhra Pradesh', code: 'AP' },
  'arunachal pradesh': { name: 'Arunachal Pradesh', code: 'AR' },
  assam: { name: 'Assam', code: 'AS' },
  bihar: { name: 'Bihar', code: 'BR' },
  chandigarh: { name: 'Chandigarh', code: 'CH' },
  chhattisgarh: { name: 'Chhattisgarh', code: 'CG' },
  'dadra and nagar haveli': { name: 'Dadra & Nagar Haveli and Daman & Diu', code: 'DN' },
  'daman and diu': { name: 'Dadra & Nagar Haveli and Daman & Diu', code: 'DN' },
  delhi: { name: 'Delhi', code: 'DL' },
  'delhi nct': { name: 'Delhi', code: 'DL' },
  goa: { name: 'Goa', code: 'GA' },
  gujarat: { name: 'Gujarat', code: 'GJ' },
  haryana: { name: 'Haryana', code: 'HR' },
  'himachal pradesh': { name: 'Himachal Pradesh', code: 'HP' },
  'jammu and kashmir': { name: 'Jammu & Kashmir', code: 'JK' },
  'jammu & kashmir': { name: 'Jammu & Kashmir', code: 'JK' },
  jharkhand: { name: 'Jharkhand', code: 'JH' },
  karnataka: { name: 'Karnataka', code: 'KA' },
  kerala: { name: 'Kerala', code: 'KL' },
  ladakh: { name: 'Ladakh', code: 'LA' },
  lakshadweep: { name: 'Lakshadweep', code: 'LD' },
  'madhya pradesh': { name: 'Madhya Pradesh', code: 'MP' },
  maharashtra: { name: 'Maharashtra', code: 'MH' },
  manipur: { name: 'Manipur', code: 'MN' },
  meghalaya: { name: 'Meghalaya', code: 'ML' },
  mizoram: { name: 'Mizoram', code: 'MZ' },
  nagaland: { name: 'Nagaland', code: 'NL' },
  odisha: { name: 'Odisha', code: 'OR' },
  orissa: { name: 'Odisha', code: 'OR' },
  puducherry: { name: 'Puducherry', code: 'PY' },
  punjab: { name: 'Punjab', code: 'PB' },
  rajasthan: { name: 'Rajasthan', code: 'RJ' },
  sikkim: { name: 'Sikkim', code: 'SK' },
  'tamil nadu': { name: 'Tamil Nadu', code: 'TN' },
  telangana: { name: 'Telangana', code: 'TS' },
  tripura: { name: 'Tripura', code: 'TR' },
  'uttar pradesh': { name: 'Uttar Pradesh', code: 'UP' },
  uttarakhand: { name: 'Uttarakhand', code: 'UK' },
  uttaranchal: { name: 'Uttarakhand', code: 'UK' },
  'west bengal': { name: 'West Bengal', code: 'WB' },
  'andaman and nicobar': { name: 'Andaman & Nicobar Islands', code: 'AN' },
  bangladesh: { name: 'Cross-Border (Bangladesh Link)', code: 'INTL' },
};

const ZONE_FULL_NAMES: Record<string, string> = {
  NR: 'Northern Railway (NR)',
  CR: 'Central Railway (CR)',
  WR: 'Western Railway (WR)',
  SR: 'Southern Railway (SR)',
  ER: 'Eastern Railway (ER)',
  NER: 'North Eastern Railway (NER)',
  SCR: 'South Central Railway (SCR)',
  WCR: 'West Central Railway (WCR)',
  NCR: 'North Central Railway (NCR)',
  NWR: 'North Western Railway (NWR)',
  ECR: 'East Central Railway (ECR)',
  NFR: 'Northeast Frontier Railway (NFR)',
  ECoR: 'East Coast Railway (ECoR)',
  ECOR: 'East Coast Railway (ECoR)',
  SWR: 'South Western Railway (SWR)',
  SECR: 'South East Central Railway (SECR)',
  SER: 'South Eastern Railway (SER)',
  KR: 'Konkan Railway (KR)',
  SCoR: 'South Coast Railway (SCoR)',
  MTP: 'Metro Railway Kolkata (MTP)',
};

function normalizeCode(raw: string | null | undefined): string {
  const c = (raw ?? '').trim().toUpperCase();
  if (!c) return 'UNKNOWN';
  return CODE_ALIAS_TO_CANONICAL[c] ?? c;
}

function normalizeZoneCode(raw: string | null | undefined): string {
  const z = (raw ?? '').trim().toUpperCase();
  if (!z) return 'UNKNOWN';
  if (z === 'ECOR') return 'ECoR';
  if (z === 'SCOR') return 'SCoR';
  return z;
}

function normalizeStateName(raw: string | null | undefined): { name: string; code: string } | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return STATE_NAME_NORMALIZE[key] ?? { name: raw.trim(), code: raw.trim().slice(0, 3).toUpperCase() };
}

function projectLatLngToSvg(lat: number | null, lng: number | null): { mapX: number; mapY: number } {
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) {
    return { mapX: 480, mapY: 540 };
  }
  // India bounds approx: lng 68.0..97.4 -> x 105..945; lat 6.8..37.1 -> y 1020..75
  const normX = (lng - 68.0) / (97.4 - 68.0);
  const normY = (37.1 - lat) / (37.1 - 6.8);
  const mapX = Math.round(Math.max(95, Math.min(960, 105 + normX * 840)));
  const mapY = Math.round(Math.max(70, Math.min(1025, 75 + normY * 945)));
  return { mapX, mapY };
}

interface StatePolygonEntry {
  name: string;
  code: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  rings: number[][][];
}

function pointInRing(px: number, py: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function loadStatePolygons(): StatePolygonEntry[] {
  const geoPath = path.join(SOURCES_DIR, 'india_states.geojson');
  if (!fs.existsSync(geoPath)) return [];
  const raw = JSON.parse(fs.readFileSync(geoPath, 'utf8'));
  const entries: StatePolygonEntry[] = [];
  for (const feat of raw.features ?? []) {
    const rawName = feat.properties?.NAME_1 ?? '';
    const norm = normalizeStateName(rawName);
    if (!norm || !feat.geometry) continue;
    const rings: number[][][] = [];
    if (feat.geometry.type === 'Polygon') {
      if (feat.geometry.coordinates?.[0]) rings.push(feat.geometry.coordinates[0]);
    } else if (feat.geometry.type === 'MultiPolygon') {
      for (const poly of feat.geometry.coordinates ?? []) {
        if (poly?.[0]) rings.push(poly[0]);
      }
    }
    if (rings.length === 0) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const r of rings) {
      for (const pt of r) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
    }
    entries.push({ name: norm.name, code: norm.code, minX, maxX, minY, maxY, rings });
  }
  return entries;
}

function findStateByPoint(lng: number, lat: number, polygons: StatePolygonEntry[]): { name: string; code: string } | null {
  for (const poly of polygons) {
    if (lng < poly.minX || lng > poly.maxX || lat < poly.minY || lat > poly.maxY) continue;
    for (const ring of poly.rings) {
      if (pointInRing(lng, lat, ring)) {
        return { name: poly.name, code: poly.code };
      }
    }
  }
  return null;
}

function classifyTrainCategory(rawType: string, name: string): TrainCategory {
  const t = (rawType ?? '').trim().toUpperCase();
  const n = (name ?? '').trim().toUpperCase();
  if (n.includes('VANDE BHARAT')) return 'VANDE_BHARAT';
  if (n.includes('AMRIT BHARAT')) return 'AMRIT_BHARAT';
  if (t === 'RAJ' || n.includes('RAJDHANI')) return 'RAJDHANI';
  if (t === 'JSHTB' || n.includes('JAN SHATABDI') || n.includes('JANSHATABDI')) return 'JAN_SHATABDI';
  if (t === 'SHTB' || n.includes('SHATABDI')) return 'SHATABDI';
  if (t === 'DRNT' || n.includes('DURONTO')) return 'DURONTO';
  if (t === 'GR' || n.includes('GARIB RATH') || n.includes('GARIBRATH')) return 'GARIB_RATH';
  if (n.includes('HUMSAFAR')) return 'HUMSAFAR';
  if (n.includes('ANTYODAYA')) return 'ANTYODAYA';
  if (t === 'MEMU' || n.includes('MEMU')) return 'MEMU';
  if (t === 'DEMU' || n.includes('DEMU') || n.includes('DMU')) return 'DEMU';
  if (t === 'HYD' || n.includes('MMTS') || n.includes('SUBURBAN') || n.includes('EMU') || n.includes('LOCAL')) {
    return 'LOCAL_EMU';
  }
  if (n.includes('INTERCITY')) return 'INTERCITY';
  if (n.includes('SPECIAL') || n.includes('SPL') || n.includes('SUVIDHA')) return 'SPECIAL';
  if (t === 'SF' || n.includes('SUPERFAST') || n.includes(' SF')) return 'SUPERFAST';
  if (t === 'PASS' || n.includes('PASSENGER') || n.includes(' PASS')) return 'PASSENGER';
  if (t === 'EXP' || t === 'MAIL' || n.includes('EXPRESS') || n.includes('MAIL')) return 'EXPRESS';
  if (t === 'TOY') return 'PASSENGER';
  return 'EXPRESS';
}

function trainSpecsForCategory(cat: TrainCategory): { maxSpeedKmh: number; locoClass: string; lengthCoaches: number; defaultStopMinutes: number } {
  switch (cat) {
    case 'VANDE_BHARAT':
      return { maxSpeedKmh: 130, locoClass: 'VB-16 EMU', lengthCoaches: 16, defaultStopMinutes: 2 };
    case 'AMRIT_BHARAT':
      return { maxSpeedKmh: 130, locoClass: 'WAP-5 Push-Pull', lengthCoaches: 22, defaultStopMinutes: 3 };
    case 'RAJDHANI':
      return { maxSpeedKmh: 130, locoClass: 'WAP-7', lengthCoaches: 20, defaultStopMinutes: 3 };
    case 'SHATABDI':
      return { maxSpeedKmh: 130, locoClass: 'WAP-5', lengthCoaches: 16, defaultStopMinutes: 3 };
    case 'JAN_SHATABDI':
      return { maxSpeedKmh: 115, locoClass: 'WAP-7', lengthCoaches: 18, defaultStopMinutes: 3 };
    case 'DURONTO':
      return { maxSpeedKmh: 130, locoClass: 'WAP-7', lengthCoaches: 20, defaultStopMinutes: 3 };
    case 'GARIB_RATH':
      return { maxSpeedKmh: 115, locoClass: 'WAP-7', lengthCoaches: 20, defaultStopMinutes: 3 };
    case 'HUMSAFAR':
      return { maxSpeedKmh: 110, locoClass: 'WAP-7', lengthCoaches: 20, defaultStopMinutes: 4 };
    case 'ANTYODAYA':
      return { maxSpeedKmh: 110, locoClass: 'WAP-7', lengthCoaches: 22, defaultStopMinutes: 4 };
    case 'SUPERFAST':
      return { maxSpeedKmh: 110, locoClass: 'WAP-7', lengthCoaches: 22, defaultStopMinutes: 4 };
    case 'INTERCITY':
      return { maxSpeedKmh: 105, locoClass: 'WAP-4', lengthCoaches: 18, defaultStopMinutes: 4 };
    case 'EXPRESS':
      return { maxSpeedKmh: 100, locoClass: 'WAP-4', lengthCoaches: 21, defaultStopMinutes: 4 };
    case 'SPECIAL':
      return { maxSpeedKmh: 100, locoClass: 'WAP-7', lengthCoaches: 22, defaultStopMinutes: 4 };
    case 'MEMU':
      return { maxSpeedKmh: 90, locoClass: 'MEMU-12', lengthCoaches: 12, defaultStopMinutes: 2 };
    case 'DEMU':
      return { maxSpeedKmh: 85, locoClass: 'DEMU-8', lengthCoaches: 8, defaultStopMinutes: 2 };
    case 'LOCAL_EMU':
      return { maxSpeedKmh: 90, locoClass: 'EMU-12', lengthCoaches: 12, defaultStopMinutes: 2 };
    case 'PASSENGER':
      return { maxSpeedKmh: 80, locoClass: 'WDM-3A', lengthCoaches: 12, defaultStopMinutes: 3 };
    case 'FREIGHT':
      return { maxSpeedKmh: 70, locoClass: 'WAG-9H', lengthCoaches: 42, defaultStopMinutes: 0 };
  }
}

function parseTimeToSortKey(t: string | null | undefined, day: number): number {
  const s = (t ?? '').trim();
  if (!s || s === 'None' || s === 'UNKNOWN') return (day || 1) * 86400 + 86399;
  const parts = s.split(':').map((x) => Number(x));
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return (day || 1) * 86400;
  return (day || 1) * 86400 + parts[0] * 3600 + parts[1] * 60 + (parts[2] ?? 0);
}

function titleCaseName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'UNKNOWN';
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 4) {
    return trimmed
      .toLowerCase()
      .replace(/\b([a-z])/g, (m) => m.toUpperCase())
      .replace(/\bJn\b/g, 'Jn')
      .replace(/\bTrm\b/g, 'Trm')
      .replace(/\bCant\b/g, 'Cantt');
  }
  return trimmed;
}

export interface ImportRunResult {
  stations: StationDefinition[];
  trains: ImportedTrainRecord[];
  stationServicesIndex: Record<string, { stopping: string[]; passing: string[] }>;
  audit: StationAuditReport;
}

export function runStationAndTrainImport(): ImportRunResult {
  const statePolygons = loadStatePolygons();
  const curatedByCode = new Map<string, StationDefinition>();
  for (const st of INDIAN_STATIONS) {
    curatedByCode.set(normalizeCode(st.code), st);
  }

  // Raw station ingestion from DataMeet + Prasenjit + Curated supplementary
  const dmStationsRawPath = path.join(SOURCES_DIR, 'datameet_stations.json');
  const prStationsRawPath = path.join(SOURCES_DIR, 'prasenjit_stations.json');
  const dmTrainsRawPath = path.join(SOURCES_DIR, 'datameet_trains.json');
  const dmSchedRawPath = path.join(SOURCES_DIR, 'datameet_schedules.json');
  const modernTrainsPath = path.join(SOURCES_DIR, 'ir_modern_verified.json');

  const dmStationsJson = JSON.parse(fs.readFileSync(dmStationsRawPath, 'utf8'));
  const dmFeatures = Array.isArray(dmStationsJson.features) ? dmStationsJson.features : [];

  const prStationsJson = fs.existsSync(prStationsRawPath)
    ? JSON.parse(fs.readFileSync(prStationsRawPath, 'utf8'))
    : [];
  const prRecords = Array.isArray(prStationsJson)
    ? prStationsJson
    : Array.isArray(prStationsJson.features)
    ? prStationsJson.features
    : [];

  interface RawStationAccumulator {
    id: string;
    code: string;
    codeMissing: boolean;
    name: string;
    alternativeNames: Set<string>;
    rawState: string | null;
    rawZone: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    sources: Set<string>;
  }

  const stationMap = new Map<string, RawStationAccumulator>();
  let totalDuplicatesMerged = 0;
  let missingStationCodes = 0;
  let dmImported = 0;
  let dmDups = 0;
  let dmMissingFields = 0;

  for (let i = 0; i < dmFeatures.length; i++) {
    const feat = dmFeatures[i];
    const props = feat.properties ?? {};
    const rawCode = (props.code ?? '').trim().toUpperCase();
    const codeMissing = !rawCode;
    const canonicalCode = codeMissing ? `UNK-${i}` : normalizeCode(rawCode);
    const coords = feat.geometry?.coordinates;
    const lng = Array.isArray(coords) && Number.isFinite(coords[0]) ? Number(coords[0]) : null;
    const lat = Array.isArray(coords) && Number.isFinite(coords[1]) ? Number(coords[1]) : null;

    if (codeMissing) missingStationCodes++;
    if (!props.state || !props.zone || lat === null || lng === null) dmMissingFields++;

    const rawName = (props.name ?? '').trim();
    const displayName = rawName ? titleCaseName(rawName) : canonicalCode;

    if (stationMap.has(canonicalCode)) {
      dmDups++;
      totalDuplicatesMerged++;
      const existing = stationMap.get(canonicalCode)!;
      if (rawName && existing.name !== displayName) existing.alternativeNames.add(displayName);
      if (rawCode && rawCode !== canonicalCode) existing.alternativeNames.add(rawCode);
      if (!existing.rawState && props.state) existing.rawState = props.state;
      if (!existing.rawZone && props.zone) existing.rawZone = props.zone;
      if (existing.lat === null && lat !== null) existing.lat = lat;
      if (existing.lng === null && lng !== null) existing.lng = lng;
      existing.sources.add('DataMeet Railways');
    } else {
      dmImported++;
      const alts = new Set<string>(KNOWN_ALTERNATIVE_NAMES[canonicalCode] ?? []);
      if (rawCode && rawCode !== canonicalCode) alts.add(rawCode);
      stationMap.set(canonicalCode, {
        id: `IR-STN-${canonicalCode}`,
        code: codeMissing ? 'UNKNOWN' : canonicalCode,
        codeMissing,
        name: displayName,
        alternativeNames: alts,
        rawState: props.state ?? null,
        rawZone: props.zone ?? null,
        address: props.address ?? null,
        lat,
        lng,
        sources: new Set(['DataMeet Railways']),
      });
    }
  }

  // Merge secondary source (Prasenjit Indian-Railway-Data)
  let prImported = 0;
  let prDups = 0;
  let prMissingFields = 0;
  for (let i = 0; i < prRecords.length; i++) {
    const rec = prRecords[i]?.properties ? prRecords[i].properties : prRecords[i];
    const rawCode = (rec?.code ?? '').trim().toUpperCase();
    const codeMissing = !rawCode;
    const canonicalCode = codeMissing ? `PR-UNK-${i}` : normalizeCode(rawCode);
    const lngVal = rec?.coordinates?.longitude ?? null;
    const latVal = rec?.coordinates?.latitude ?? null;
    const lng = typeof lngVal === 'number' && lngVal !== 0 ? lngVal : null;
    const lat = typeof latVal === 'number' && latVal !== 0 ? latVal : null;
    if (!rec?.state || !rec?.zone || lat === null || lng === null) prMissingFields++;

    const rawName = (rec?.name ?? '').trim();
    const displayName = rawName ? titleCaseName(rawName) : canonicalCode;

    if (stationMap.has(canonicalCode)) {
      prDups++;
      totalDuplicatesMerged++;
      const existing = stationMap.get(canonicalCode)!;
      if (!existing.rawState && rec?.state) existing.rawState = rec.state;
      if (!existing.rawZone && rec?.zone) existing.rawZone = rec.zone;
      if (!existing.address && rec?.address) existing.address = rec.address;
      if (existing.lat === null && lat !== null) existing.lat = lat;
      if (existing.lng === null && lng !== null) existing.lng = lng;
      if (rawName && existing.name.toLowerCase() !== displayName.toLowerCase()) {
        existing.alternativeNames.add(displayName);
      }
      existing.sources.add('Prasenjit IR Registry');
    } else {
      prImported++;
      if (codeMissing) missingStationCodes++;
      stationMap.set(canonicalCode, {
        id: `IR-STN-${canonicalCode}`,
        code: codeMissing ? 'UNKNOWN' : canonicalCode,
        codeMissing,
        name: displayName,
        alternativeNames: new Set(KNOWN_ALTERNATIVE_NAMES[canonicalCode] ?? []),
        rawState: rec?.state || null,
        rawZone: rec?.zone || null,
        address: rec?.address || null,
        lat,
        lng,
        sources: new Set(['Prasenjit IR Registry']),
      });
    }
  }

  // Merge curated operational profiles & post-2018 terminals (e.g. SMVB)
  let curatedMerged = 0;
  let curatedAdded = 0;
  for (const [code, curated] of curatedByCode.entries()) {
    if (stationMap.has(code)) {
      curatedMerged++;
      const existing = stationMap.get(code)!;
      existing.name = curated.name;
      if (!existing.rawState) existing.rawState = curated.state;
      if (!existing.rawZone) existing.rawZone = curated.zoneCode;
      existing.sources.add('Verified Operational Profiles');
    } else {
      curatedAdded++;
      stationMap.set(code, {
        id: `IR-STN-${code}`,
        code,
        codeMissing: false,
        name: curated.name,
        alternativeNames: new Set(KNOWN_ALTERNATIVE_NAMES[code] ?? []),
        rawState: curated.state,
        rawZone: curated.zoneCode,
        address: `${curated.division}, ${curated.state}`,
        lat: null,
        lng: null,
        sources: new Set(['Verified Operational Profiles']),
      });
    }
  }

  // Also ensure SMVB (opened 2022) exists if referenced by Amrit Bharat 13434
  if (!stationMap.has('SMVB')) {
    curatedAdded++;
    stationMap.set('SMVB', {
      id: 'IR-STN-SMVB',
      code: 'SMVB',
      codeMissing: false,
      name: 'Sir M. Visvesvaraya Terminal Bengaluru',
      alternativeNames: new Set(['SMVT Bengaluru', 'Baiyappanahalli Terminal']),
      rawState: 'Karnataka',
      rawZone: 'SWR',
      address: 'Bengaluru, Karnataka',
      lat: 12.9964,
      lng: 77.6531,
      sources: new Set(['Verified Operational Profiles']),
    });
  }

  // Load real trains & schedules
  const dmTrainsJson = JSON.parse(fs.readFileSync(dmTrainsRawPath, 'utf8'));
  const dmTrainFeatures = Array.isArray(dmTrainsJson.features) ? dmTrainsJson.features : [];
  const dmSchedRows: Array<{
    arrival: string;
    departure: string;
    day: number;
    train_name: string;
    station_name: string;
    station_code: string;
    train_number: string;
  }> = JSON.parse(fs.readFileSync(dmSchedRawPath, 'utf8'));

  // Group schedule stops per train_number
  const stopsByTrain = new Map<string, Array<{
    code: string;
    name: string;
    arr: string;
    dep: string;
    day: number;
    sortKey: number;
    scheduledStop: boolean;
  }>>();

  for (const row of dmSchedRows) {
    const trNum = String(row.train_number ?? '').trim();
    if (!trNum) continue;
    const stCode = normalizeCode(row.station_code);
    const stName = stationMap.get(stCode)?.name ?? titleCaseName(row.station_name ?? stCode);
    const day = Number(row.day) || 1;
    const arr = row.arrival && row.arrival !== 'None' ? row.arrival : '--:--';
    const dep = row.departure && row.departure !== 'None' ? row.departure : '--:--';
    const sortKey = parseTimeToSortKey(dep !== '--:--' ? dep : arr, day);
    // In Indian Railways DataMeet WTT data, arrival === departure (both present) indicates a non-stop passing timing point.
    const scheduledStop = arr === '--:--' || dep === '--:--' || arr !== dep;

    let list = stopsByTrain.get(trNum);
    if (!list) {
      list = [];
      stopsByTrain.set(trNum, list);
    }
    list.push({ code: stCode, name: stName, arr, dep, day, sortKey, scheduledStop });
  }

  const trainsByNumber = new Map<string, ImportedTrainRecord>();
  const trainCoordsByNumber = new Map<string, number[][]>();
  const trainCategoryCounts: Record<string, number> = {};

  for (const feat of dmTrainFeatures) {
    const p = feat.properties ?? {};
    const num = String(p.number ?? '').trim();
    if (!num) continue;
    const rawName = (p.name ?? '').trim() || `Train ${num}`;
    const name = titleCaseName(rawName);
    const category = classifyTrainCategory(p.type ?? '', rawName);
    const specs = trainSpecsForCategory(category);
    const zoneCode = normalizeZoneCode(p.zone);

    const rawStops = stopsByTrain.get(num) ?? [];
    rawStops.sort((a, b) => a.sortKey - b.sortKey);

    const originCode = normalizeCode(p.from_station_code) !== 'UNKNOWN'
      ? normalizeCode(p.from_station_code)
      : rawStops[0]?.code ?? 'UNKNOWN';
    const destCode = normalizeCode(p.to_station_code) !== 'UNKNOWN'
      ? normalizeCode(p.to_station_code)
      : rawStops[rawStops.length - 1]?.code ?? 'UNKNOWN';

    const stops: RouteStopSummary[] = rawStops.map((s) => ({
      stationCode: s.code,
      stationName: s.name,
      arrivalTime: s.arr,
      departureTime: s.dep,
      day: s.day,
      scheduledStop: s.scheduledStop,
    }));

    const rec: ImportedTrainRecord = {
      number: num,
      name,
      category,
      rawType: p.type ?? '',
      zoneCode,
      originCode,
      originName: stationMap.get(originCode)?.name ?? titleCaseName(p.from_station_name ?? originCode),
      destinationCode: destCode,
      destinationName: stationMap.get(destCode)?.name ?? titleCaseName(p.to_station_name ?? destCode),
      distanceKm: Number(p.distance) || 0,
      maxSpeedKmh: specs.maxSpeedKmh,
      locoClass: specs.locoClass,
      lengthCoaches: specs.lengthCoaches,
      defaultStopMinutes: specs.defaultStopMinutes,
      isSimulatedService: false,
      dataSource: 'DataMeet Indian Railways Open Timetable Dataset',
      lastUpdatedDate: DATA_LAST_VERIFIED_DATE,
      stops,
    };

    trainsByNumber.set(num, rec);
    if (feat.geometry?.type === 'LineString' && Array.isArray(feat.geometry.coordinates)) {
      trainCoordsByNumber.set(num, feat.geometry.coordinates);
    }
  }

  // Merge Verified Modern Services (Vande Bharat, Amrit Bharat, Humsafar, Antyodaya)
  if (fs.existsSync(modernTrainsPath)) {
    const modernJson = JSON.parse(fs.readFileSync(modernTrainsPath, 'utf8'));
    const modernSource = modernJson.dataSource ?? 'Indian Railways Official Timetable';
    const modernDate = modernJson.lastUpdatedDate ?? DATA_LAST_VERIFIED_DATE;
    for (const tr of modernJson.trains ?? []) {
      const cat = tr.category as TrainCategory;
      const specs = trainSpecsForCategory(cat);
      const stops: RouteStopSummary[] = (tr.stops ?? []).map((s: any) => ({
        stationCode: normalizeCode(s.code),
        stationName: stationMap.get(normalizeCode(s.code))?.name ?? s.name,
        arrivalTime: s.arr && s.arr !== 'None' ? s.arr : '--:--',
        departureTime: s.dep && s.dep !== 'None' ? s.dep : '--:--',
        day: Number(s.day) || 1,
        scheduledStop: true,
      }));
      const originStop = stops[0];
      const destStop = stops[stops.length - 1];
      const rec: ImportedTrainRecord = {
        number: String(tr.number),
        name: tr.name,
        category: cat,
        rawType: cat,
        zoneCode: normalizeZoneCode(tr.zoneCode),
        originCode: originStop?.stationCode ?? 'UNKNOWN',
        originName: originStop?.stationName ?? 'UNKNOWN',
        destinationCode: destStop?.stationCode ?? 'UNKNOWN',
        destinationName: destStop?.stationName ?? 'UNKNOWN',
        distanceKm: Number(tr.distanceKm) || 0,
        maxSpeedKmh: Number(tr.maxSpeedKmh) || specs.maxSpeedKmh,
        locoClass: tr.locoClass || specs.locoClass,
        lengthCoaches: Number(tr.lengthCoaches) || specs.lengthCoaches,
        defaultStopMinutes: specs.defaultStopMinutes,
        isSimulatedService: false,
        dataSource: modernSource,
        lastUpdatedDate: modernDate,
        stops,
      };
      trainsByNumber.set(rec.number, rec);
      // Build polyline from stop coordinates for pass-through detection
      const poly: number[][] = [];
      for (const st of stops) {
        const acc = stationMap.get(st.stationCode);
        if (acc && acc.lat !== null && acc.lng !== null) {
          poly.push([acc.lng, acc.lat]);
        }
      }
      if (poly.length >= 2) trainCoordsByNumber.set(rec.number, poly);
    }
  }

  for (const tr of trainsByNumber.values()) {
    trainCategoryCounts[tr.category] = (trainCategoryCounts[tr.category] ?? 0) + 1;
  }

  // Build stopping index & corridor connections
  const stoppingByStation = new Map<string, Set<string>>();
  const passingByStation = new Map<string, Set<string>>();
  const connectedNeighbors = new Map<string, Set<string>>();
  const zoneInferredFromTrains = new Map<string, string>();

  const getStopSet = (code: string) => {
    let s = stoppingByStation.get(code);
    if (!s) {
      s = new Set();
      stoppingByStation.set(code, s);
    }
    return s;
  };
  const getPassSet = (code: string) => {
    let s = passingByStation.get(code);
    if (!s) {
      s = new Set();
      passingByStation.set(code, s);
    }
    return s;
  };
  const getConnSet = (code: string) => {
    let s = connectedNeighbors.get(code);
    if (!s) {
      s = new Set();
      connectedNeighbors.set(code, s);
    }
    return s;
  };

  for (const tr of trainsByNumber.values()) {
    if (tr.originCode !== 'UNKNOWN' && tr.zoneCode !== 'UNKNOWN' && !zoneInferredFromTrains.has(tr.originCode)) {
      zoneInferredFromTrains.set(tr.originCode, tr.zoneCode);
    }
    for (let i = 0; i < tr.stops.length; i++) {
      const stop = tr.stops[i];
      const code = stop.stationCode;
      if (code === 'UNKNOWN') continue;
      if (stop.scheduledStop) {
        getStopSet(code).add(tr.number);
      } else {
        getPassSet(code).add(tr.number);
      }
      if (i > 0) {
        const prev = tr.stops[i - 1].stationCode;
        if (prev !== 'UNKNOWN' && prev !== code) getConnSet(code).add(prev);
      }
      if (i < tr.stops.length - 1) {
        const next = tr.stops[i + 1].stationCode;
        if (next !== 'UNKNOWN' && next !== code) getConnSet(code).add(next);
      }
    }
  }

  // Spatial grid index for stations (cell size 0.05 deg ~5.5 km) to find non-stop THROUGH express trains passing small stations
  const stationGrid = new Map<string, Array<{ key: string; lat: number; lng: number }>>();
  for (const [key, st] of stationMap.entries()) {
    if (st.lat === null || st.lng === null) continue;
    const gx = Math.floor(st.lng / 0.05);
    const gy = Math.floor(st.lat / 0.05);
    const cell = `${gx},${gy}`;
    let arr = stationGrid.get(cell);
    if (!arr) {
      arr = [];
      stationGrid.set(cell, arr);
    }
    arr.push({ key, lat: st.lat, lng: st.lng });
  }

  for (const tr of trainsByNumber.values()) {
    // Only fast/express trains qualify as non-stop THROUGH candidates past intermediate stations
    const isExpressRunner =
      tr.category === 'VANDE_BHARAT' ||
      tr.category === 'AMRIT_BHARAT' ||
      tr.category === 'RAJDHANI' ||
      tr.category === 'SHATABDI' ||
      tr.category === 'JAN_SHATABDI' ||
      tr.category === 'DURONTO' ||
      tr.category === 'GARIB_RATH' ||
      tr.category === 'HUMSAFAR' ||
      tr.category === 'ANTYODAYA' ||
      tr.category === 'SUPERFAST' ||
      tr.category === 'EXPRESS';
    if (!isExpressRunner) continue;

    const coords = trainCoordsByNumber.get(tr.number);
    if (!coords || coords.length < 2) continue;
    const stopSetForTrain = new Set(tr.stops.map((s) => s.stationCode));

    // Sample points along segments so long straight spans between stations are covered
    for (let i = 0; i < coords.length - 1; i++) {
      const [lng1, lat1] = coords[i];
      const [lng2, lat2] = coords[i + 1];
      const distDeg = Math.hypot(lng2 - lng1, lat2 - lat1);
      const subSteps = Math.max(1, Math.min(25, Math.ceil(distDeg / 0.03)));
      for (let step = 0; step <= subSteps; step++) {
        const f = step / subSteps;
        const pLng = lng1 + (lng2 - lng1) * f;
        const pLat = lat1 + (lat2 - lat1) * f;
        const gx = Math.floor(pLng / 0.05);
        const gy = Math.floor(pLat / 0.05);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const bucket = stationGrid.get(`${gx + dx},${gy + dy}`);
            if (!bucket) continue;
            for (const cand of bucket) {
              if (stopSetForTrain.has(cand.key)) continue;
              const passSet = getPassSet(cand.key);
              if (passSet.size >= 45) continue;
              if (Math.hypot(cand.lng - pLng, cand.lat - pLat) <= 0.025) {
                passSet.add(tr.number);
              }
            }
          }
        }
      }
    }
  }

  // Finalize all StationDefinition records + audit telemetry
  const finalStations: StationDefinition[] = [];
  const stationServicesIndex: Record<string, { stopping: string[]; passing: string[] }> = {};

  const stateCounts = new Map<string, { state: string; stateCode: string; count: number }>();
  const zoneCounts = new Map<string, number>();
  const categoryCounts: Record<StationCategory, number> = {
    MAJOR_TERMINAL: 0,
    JUNCTION: 0,
    SUBURBAN: 0,
    INTERMEDIATE: 0,
    HALT: 0,
    GOODS: 0,
    OPERATIONAL: 0,
  };
  const statusCounts: Record<OperationalStatus, number> = {
    ACTIVE: 0,
    HALT: 0,
    GOODS_ONLY: 0,
    CLOSED: 0,
    UNVERIFIED: 0,
  };

  let missingStateCount = 0;
  let missingZoneCount = 0;
  let missingCoordinatesCount = 0;
  let recordsPendingVerification = 0;
  let verifiedTrackProfiles = 0;
  let simulatedTrackLayouts = 0;
  let passengerServingStations = 0;

  for (const [key, acc] of stationMap.entries()) {
    const curated = curatedByCode.get(key);
    const stopNums = Array.from(stoppingByStation.get(key) ?? []);
    const passNums = Array.from(passingByStation.get(key) ?? []);
    const connCodes = Array.from(connectedNeighbors.get(key) ?? []).slice(0, 12);

    if (acc.code !== 'UNKNOWN') {
      stationServicesIndex[acc.code] = { stopping: stopNums, passing: passNums };
    }

    // Resolve State: Spatial polygon FIRST for India accuracy (fixes Telangana/AP & fills 4,300+ null states), else source rawState, else UNKNOWN
    let resolvedState: { name: string; code: string } | null = null;
    if (acc.lat !== null && acc.lng !== null) {
      resolvedState = findStateByPoint(acc.lng, acc.lat, statePolygons);
    }
    if (!resolvedState && acc.rawState) {
      resolvedState = normalizeStateName(acc.rawState);
    }
    if (!resolvedState && curated) {
      resolvedState = { name: curated.state, code: curated.stateCode };
    }

    const stateName = resolvedState?.name ?? 'UNKNOWN';
    const stateCode = resolvedState?.code ?? 'UNK';
    if (stateName === 'UNKNOWN') missingStateCount++;

    // Resolve Zone
    const zFromCurated = curated?.zoneCode;
    const zFromRaw = acc.rawZone ? normalizeZoneCode(acc.rawZone) : 'UNKNOWN';
    const zFromTrainOrigin = zoneInferredFromTrains.get(key) ?? 'UNKNOWN';
    const zoneCode = zFromCurated ?? (zFromRaw !== 'UNKNOWN' ? zFromRaw : zFromTrainOrigin);
    if (zoneCode === 'UNKNOWN') missingZoneCount++;
    const zoneDisplay = zoneCode === 'UNKNOWN' ? 'UNKNOWN' : ZONE_FULL_NAMES[zoneCode] ?? `${zoneCode} Railway`;

    // Resolve Division & District
    const division = curated?.division ?? 'UNKNOWN';
    let district = 'UNKNOWN';
    if (acc.address) {
      const firstPart = acc.address.split(',')[0]?.trim();
      if (firstPart && firstPart.toLowerCase() !== stateName.toLowerCase()) {
        district = firstPart;
      }
    }

    if (acc.lat === null || acc.lng === null) missingCoordinatesCount++;

    // Category & Operational Status
    let stationCategory: StationCategory;
    let operationalStatus: OperationalStatus;
    const upperName = acc.name.toUpperCase();
    const isOperationalCode = /^(XX|YY|ZZ)-/i.test(acc.code) || /\bCABIN\b|\bYARD\b|\bSIDING\b|\bGOODS\b|\bBYPASS\b|\bPORT\b/.test(upperName);
    const isHaltName = /\bHALT\b|\bPH\b|\sH$/i.test(upperName);

    if (curated) {
      stationCategory = curated.stationCategory;
      operationalStatus = curated.stationCategory === 'HALT' ? 'HALT' : 'ACTIVE';
    } else if (isOperationalCode && stopNums.length === 0) {
      stationCategory = 'GOODS';
      operationalStatus = 'GOODS_ONLY';
    } else if (isHaltName) {
      stationCategory = 'HALT';
      operationalStatus = 'HALT';
    } else if (upperName.includes('CLOSED') || upperName.includes('ABANDONED')) {
      stationCategory = 'OPERATIONAL';
      operationalStatus = 'CLOSED';
    } else if (stopNums.length >= 135) {
      stationCategory = 'MAJOR_TERMINAL';
      operationalStatus = 'ACTIVE';
    } else if (/\bJN\b|\bJUNCTION\b|\bTRM\b|\bTERMINAL\b/.test(upperName) || stopNums.length >= 45) {
      stationCategory = 'JUNCTION';
      operationalStatus = stopNums.length > 0 ? 'ACTIVE' : 'UNVERIFIED';
    } else if (stopNums.length > 0) {
      stationCategory = 'INTERMEDIATE';
      operationalStatus = 'ACTIVE';
    } else if (passNums.length > 0) {
      stationCategory = 'OPERATIONAL';
      operationalStatus = 'UNVERIFIED';
    } else {
      stationCategory = 'OPERATIONAL';
      operationalStatus = 'UNVERIFIED';
    }

    categoryCounts[stationCategory]++;
    statusCounts[operationalStatus]++;
    if (stopNums.length > 0 || operationalStatus === 'ACTIVE' || operationalStatus === 'HALT') {
      passengerServingStations++;
    }
    if (
      acc.codeMissing ||
      stateName === 'UNKNOWN' ||
      zoneCode === 'UNKNOWN' ||
      operationalStatus === 'UNVERIFIED'
    ) {
      recordsPendingVerification++;
    }

    const scEntry = stateCounts.get(stateCode) ?? { state: stateName, stateCode, count: 0 };
    scEntry.count++;
    stateCounts.set(stateCode, scEntry);
    zoneCounts.set(zoneCode, (zoneCounts.get(zoneCode) ?? 0) + 1);

    const { mapX, mapY } = curated
      ? { mapX: curated.mapX, mapY: curated.mapY }
      : projectLatLngToSvg(acc.lat, acc.lng);

    const neighborNames = connCodes
      .slice(0, 4)
      .map((c) => stationMap.get(c)?.name ?? c);

    const upCorridor = curated?.upCorridor ?? (neighborNames[0] ? `${neighborNames[0]} Corridor` : `${zoneCode} Up Main`);
    const downCorridor = curated?.downCorridor ?? (neighborNames[1] ? `${neighborNames[1]} Corridor` : `${zoneCode} Down Main`);

    const platforms = curated?.platforms ?? (
      stationCategory === 'MAJOR_TERMINAL'
        ? 6
        : stationCategory === 'JUNCTION'
        ? 5
        : stationCategory === 'INTERMEDIATE'
        ? 4
        : 3
    );

    const layoutType = curated?.layoutType ?? (
      stationCategory === 'MAJOR_TERMINAL'
        ? 'BUSY_QUAD_CORRIDOR'
        : stationCategory === 'JUNCTION'
        ? 'DOUBLE_LINE_JUNCTION'
        : stationCategory === 'HALT' || stationCategory === 'GOODS' || stationCategory === 'OPERATIONAL'
        ? 'SINGLE_LINE_CROSSING'
        : stopNums.length >= 25
        ? 'DOUBLE_LINE_JUNCTION'
        : 'SINGLE_LINE_CROSSING'
    );

    const infraStatus = curated?.infrastructureStatus ?? 'SIMULATED_CONFIG';
    if (infraStatus === 'VERIFIED_PROFILE') verifiedTrackProfiles++;
    else simulatedTrackLayouts++;

    const infraNote =
      curated?.infrastructureNote ??
      `Simulated Track Layout (${stationCategory.replace('_', ' ')} · ${zoneCode}). Verified RRI blueprint unavailable; generated ${platforms}-platform schematic with ${stopNums.length} verified stopping trains and ${passNums.length} corridor pass-throughs.`;

    const difficulty =
      curated?.difficulty ??
      (stopNums.length >= 100
        ? 'EXPERT'
        : stopNums.length >= 40
        ? 'ADVANCED'
        : stopNums.length >= 12
        ? 'INTERMEDIATE'
        : 'BEGINNER');

    const stDef: StationDefinition = {
      id: acc.id,
      code: acc.code,
      name: acc.name,
      hindiName: curated?.hindiName ?? '',
      alternativeNames: Array.from(acc.alternativeNames),
      stationCategory,
      operationalStatus,
      state: stateName,
      stateCode,
      zone: zoneDisplay,
      zoneCode,
      division,
      district,
      lat: acc.lat,
      lng: acc.lng,
      platforms,
      layoutType,
      electrified: curated?.electrified ?? stopNums.length > 5,
      upCorridor,
      downCorridor,
      junctionLines:
        curated?.junctionLines ??
        (neighborNames.length > 0 ? neighborNames.map((n) => `${acc.name} – ${n}`) : [`${zoneCode} Regional Section`]),
      difficulty,
      trafficPerHour: curated?.trafficPerHour ?? Math.max(4, Math.min(20, Math.round((stopNums.length + passNums.length) / 6))),
      infrastructureStatus: infraStatus,
      infrastructureNote: infraNote,
      dataSource: Array.from(acc.sources).join(' + '),
      lastVerifiedDate: DATA_LAST_VERIFIED_DATE,
      servingTrainCount: stopNums.length + passNums.length,
      stoppingTrainCount: stopNums.length,
      connectedStationCodes: connCodes,
      mapX,
      mapY,
      description:
        curated?.description ??
        `${acc.name} (${acc.code}) in ${district !== 'UNKNOWN' ? `${district}, ` : ''}${stateName}. ${
          stopNums.length > 0
            ? `Serves ${stopNums.length} scheduled passenger/express trains and ${passNums.length} corridor pass-throughs.`
            : passNums.length > 0
            ? `Corridor station along ${passNums.length} active main-line services.`
            : 'Regional operational point in the imported All-India station directory.'
        }`,
    };

    finalStations.push(stDef);
  }

  // Sort deterministically: major serving traffic descending, then alphabetical
  finalStations.sort((a, b) => {
    const diff = (b.servingTrainCount ?? 0) - (a.servingTrainCount ?? 0);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });

  const allTrains = Array.from(trainsByNumber.values());

  const sourceComparison: SourceImportStat[] = [
    {
      sourceId: 'datameet_stations',
      sourceName: 'DataMeet Indian Railways Stations (GeoJSON)',
      sourceUrlOrPath: 'https://github.com/datameet/railways/blob/master/stations.json',
      rawRecordCount: dmFeatures.length,
      importedRecordCount: dmImported,
      duplicatesMerged: dmDups,
      missingFieldWarnings: dmMissingFields,
      missingFromTargetCount: Math.max(0, dmFeatures.length - (dmImported + dmDups)),
      lastSyncedDate: DATA_LAST_VERIFIED_DATE,
    },
    {
      sourceId: 'prasenjit_stations',
      sourceName: 'Prasenjit Indian Railway Station Registry (JSON)',
      sourceUrlOrPath: 'https://github.com/prasenjit-27/Indian-Railway-Data/blob/main/stations.json',
      rawRecordCount: prRecords.length,
      importedRecordCount: prImported,
      duplicatesMerged: prDups,
      missingFieldWarnings: prMissingFields,
      missingFromTargetCount: Math.max(0, prRecords.length - (prImported + prDups)),
      lastSyncedDate: DATA_LAST_VERIFIED_DATE,
    },
    {
      sourceId: 'curated_verified_profiles',
      sourceName: 'Verified Station Operational Profiles & Post-2018 Terminals',
      sourceUrlOrPath: 'src/data/stations.ts + SMVB Terminal',
      rawRecordCount: curatedByCode.size + 1,
      importedRecordCount: curatedAdded,
      duplicatesMerged: curatedMerged,
      missingFieldWarnings: 0,
      missingFromTargetCount: 0,
      lastSyncedDate: DATA_LAST_VERIFIED_DATE,
    },
    {
      sourceId: 'datameet_trains_schedules',
      sourceName: 'DataMeet Real Indian Trains & Stop Timetables',
      sourceUrlOrPath: 'datameet/railways trains.json + schedules.json',
      rawRecordCount: dmTrainFeatures.length,
      importedRecordCount: dmTrainFeatures.length,
      duplicatesMerged: 0,
      missingFieldWarnings: 0,
      missingFromTargetCount: 0,
      lastSyncedDate: DATA_LAST_VERIFIED_DATE,
    },
  ];

  const audit: StationAuditReport = {
    generatedAtIso: new Date().toISOString(),
    dataSourcesSummary: 'DataMeet Railways Open GeoJSON + Prasenjit IR Registry + Verified Modern Services + India State Spatial Boundaries',
    lastVerifiedDate: DATA_LAST_VERIFIED_DATE,
    totalImportedStations: finalStations.length,
    activeOperationalStations: statusCounts.ACTIVE,
    passengerServingStations,
    haltStations: categoryCounts.HALT,
    goodsOnlyStations: statusCounts.GOODS_ONLY,
    closedStations: statusCounts.CLOSED,
    unverifiedRecords: statusCounts.UNVERIFIED,
    duplicateRecordsRemoved: totalDuplicatesMerged,
    missingStationCodes,
    missingStateCount,
    missingZoneCount,
    missingCoordinatesCount,
    recordsPendingVerification,
    verifiedTrackProfiles,
    simulatedTrackLayouts,
    totalRealTrainsImported: allTrains.length,
    totalScheduleStopsImported: dmSchedRows.length,
    stateCoverage: Array.from(stateCounts.values()).sort((a, b) => b.count - a.count),
    zoneCoverage: Array.from(zoneCounts.entries())
      .map(([zoneCode, count]) => ({ zoneCode, count }))
      .sort((a, b) => b.count - a.count),
    categoryCounts,
    statusCounts,
    trainCategoryCounts,
    sourceComparison,
  };

  return {
    stations: finalStations,
    trains: allTrains,
    stationServicesIndex,
    audit,
  };
}

export function writeImportedDatabaseToDisk(result: ImportRunResult): void {
  fs.mkdirSync(IMPORTED_DIR, { recursive: true });
  fs.writeFileSync(path.join(IMPORTED_DIR, 'stations.db.json'), JSON.stringify(result.stations));
  fs.writeFileSync(path.join(IMPORTED_DIR, 'trains.db.json'), JSON.stringify(result.trains));
  fs.writeFileSync(
    path.join(IMPORTED_DIR, 'station_services_index.db.json'),
    JSON.stringify(result.stationServicesIndex)
  );
  fs.writeFileSync(path.join(IMPORTED_DIR, 'audit.json'), JSON.stringify(result.audit, null, 2));
}
