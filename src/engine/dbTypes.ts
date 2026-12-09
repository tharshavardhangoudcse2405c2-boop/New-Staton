import {
  OperationalStatus,
  RouteStopSummary,
  StationCategory,
  StationDefinition,
  StationTrainService,
  TrainCategory,
} from './types';

export interface SourceImportStat {
  sourceId: string;
  sourceName: string;
  sourceUrlOrPath: string;
  rawRecordCount: number;
  importedRecordCount: number;
  duplicatesMerged: number;
  missingFieldWarnings: number;
  missingFromTargetCount: number;
  lastSyncedDate: string;
}

export interface StationAuditReport {
  generatedAtIso: string;
  dataSourcesSummary: string;
  lastVerifiedDate: string;
  totalImportedStations: number;
  activeOperationalStations: number;
  passengerServingStations: number;
  haltStations: number;
  goodsOnlyStations: number;
  closedStations: number;
  unverifiedRecords: number;
  duplicateRecordsRemoved: number;
  missingStationCodes: number;
  missingStateCount: number;
  missingZoneCount: number;
  missingCoordinatesCount: number;
  recordsPendingVerification: number;
  verifiedTrackProfiles: number;
  simulatedTrackLayouts: number;
  totalRealTrainsImported: number;
  totalScheduleStopsImported: number;
  stateCoverage: Array<{ state: string; stateCode: string; count: number }>;
  zoneCoverage: Array<{ zoneCode: string; count: number }>;
  categoryCounts: Record<StationCategory, number>;
  statusCounts: Record<OperationalStatus, number>;
  trainCategoryCounts: Record<string, number>;
  sourceComparison: SourceImportStat[];
}

export interface ImportedTrainRecord {
  number: string;
  name: string;
  category: TrainCategory;
  rawType: string;
  zoneCode: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  distanceKm: number;
  maxSpeedKmh: number;
  locoClass: string;
  lengthCoaches: number;
  defaultStopMinutes: number;
  isSimulatedService: boolean;
  dataSource: string;
  lastUpdatedDate: string;
  stops: RouteStopSummary[];
}

export interface PaginatedStationsResponse {
  items: StationDefinition[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: {
    states: Array<{ code: string; name: string; count: number }>;
    zones: Array<{ code: string; count: number }>;
    divisions: Array<{ name: string; count: number }>;
    categories: Array<{ category: StationCategory; count: number }>;
    statuses: Array<{ status: OperationalStatus; count: number }>;
  };
}

export interface StationServicesResponse {
  stationCode: string;
  stationName: string;
  services: StationTrainService[];
  stoppingCount: number;
  passingCount: number;
  simulatedCount: number;
  connectedStations: Array<{
    code: string;
    name: string;
    stationCategory: StationCategory;
    state: string;
  }>;
  dataSource: string;
  lastUpdatedDate: string;
}
