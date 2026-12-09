export type CameraView = 'OVERVIEW' | 'CONTROL_ROOM';

export type SignalAspect = 'RED' | 'YELLOW' | 'GREEN';

export type SignalKind = 'HOME' | 'STARTER' | 'ADVANCE_STARTER';

export type TrainCategory =
  | 'VANDE_BHARAT'
  | 'AMRIT_BHARAT'
  | 'RAJDHANI'
  | 'SHATABDI'
  | 'JAN_SHATABDI'
  | 'DURONTO'
  | 'GARIB_RATH'
  | 'HUMSAFAR'
  | 'ANTYODAYA'
  | 'SUPERFAST'
  | 'EXPRESS'
  | 'INTERCITY'
  | 'PASSENGER'
  | 'MEMU'
  | 'DEMU'
  | 'LOCAL_EMU'
  | 'SPECIAL'
  | 'FREIGHT';

export type TrainDirection = 'UP' | 'DOWN';

export type TrainOperationalStatus =
  | 'APPROACHING'
  | 'WAITING_ROUTE'
  | 'WAITING_SIGNAL'
  | 'ENTERING_STATION'
  | 'STOPPED_AT_PLATFORM'
  | 'READY_FOR_DEPARTURE'
  | 'DEPARTING'
  | 'THROUGH_PASS'
  | 'CLEARED';

export type TimetableStatus =
  | 'ON_TIME'
  | 'APPROACHING'
  | 'ARRIVED'
  | 'WAITING'
  | 'DELAYED'
  | 'DEPARTED'
  | 'CANCELLED'
  | 'DIVERTED';

export type WeatherCondition = 'CLEAR' | 'RAIN' | 'HEAVY_RAIN' | 'FOG';

export type TimeOfDay = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

export type DifficultyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

export type StationLayoutType =
  | 'DOUBLE_LINE_JUNCTION'
  | 'MAJOR_TERMINAL_CORRIDOR'
  | 'BUSY_QUAD_CORRIDOR'
  | 'SINGLE_LINE_CROSSING';

export type RadioCharacter =
  | 'STATION_MASTER'
  | 'LOCO_PILOT'
  | 'ASSISTANT_LOCO_PILOT'
  | 'TRAIN_GUARD'
  | 'SIGNAL_OPERATOR'
  | 'CONTROL_ROOM';

export type ResolvedLanguage =
  | 'Telugu'
  | 'Hindi'
  | 'Tamil'
  | 'Kannada'
  | 'Malayalam'
  | 'Marathi'
  | 'Bengali'
  | 'Gujarati'
  | 'Punjabi'
  | 'Odia'
  | 'Assamese'
  | 'Urdu'
  | 'English';

export type LanguagePreference = 'AUTO' | ResolvedLanguage;

export type IncidentType =
  | 'SIGNAL_FAILURE'
  | 'POINT_FAILURE'
  | 'TRACK_OBSTRUCTION'
  | 'TRAIN_BREAKDOWN'
  | 'POWER_DISRUPTION'
  | 'EMERGENCY_TRAIN'
  | 'PLATFORM_CONGESTION';

export type StationCategory =
  | 'MAJOR_TERMINAL'
  | 'JUNCTION'
  | 'SUBURBAN'
  | 'INTERMEDIATE'
  | 'HALT'
  | 'GOODS'
  | 'OPERATIONAL';

export type OperationalStatus =
  | 'ACTIVE'
  | 'HALT'
  | 'GOODS_ONLY'
  | 'CLOSED'
  | 'UNVERIFIED';

export interface RouteStopSummary {
  stationCode: string;
  stationName: string;
  arrivalTime: string;
  departureTime: string;
  day: number;
  scheduledStop: boolean;
}

export interface StationTrainService {
  number: string;
  name: string;
  category: TrainCategory;
  locoClass: string;
  maxSpeedKmh: number;
  lengthCoaches: number;
  defaultStopMinutes: number;
  originCode: string;
  origin: string;
  destinationCode: string;
  destination: string;
  direction: TrainDirection;
  requiresStop: boolean;
  stationArrivalTime: string;
  stationDepartureTime: string;
  stationDay: number;
  routeSequence: RouteStopSummary[];
  previousStationName: string;
  nextStationName: string;
  isSimulatedService: boolean;
  dataSource: string;
  lastUpdatedDate: string;
  zoneCode: string;
  distanceKm: number;
}

export interface StationDefinition {
  id?: string;
  code: string;
  name: string;
  hindiName: string;
  alternativeNames?: string[];
  stationCategory: StationCategory;
  operationalStatus?: OperationalStatus;
  state: string;
  stateCode: string;
  zone: string;
  zoneCode: string;
  division: string;
  district?: string;
  lat?: number | null;
  lng?: number | null;
  platforms: number;
  layoutType: StationLayoutType;
  electrified: boolean;
  upCorridor: string;
  downCorridor: string;
  junctionLines: string[];
  difficulty: DifficultyLevel;
  trafficPerHour: number;
  infrastructureStatus: 'VERIFIED_PROFILE' | 'SIMULATED_CONFIG';
  infrastructureNote: string;
  dataSource?: string;
  lastVerifiedDate?: string;
  servingTrainCount?: number;
  stoppingTrainCount?: number;
  connectedStationCodes?: string[];
  mapX: number;
  mapY: number;
  description: string;
}

export interface ScenarioDefinition {
  id: string;
  title: string;
  subtitle: string;
  difficulty: DifficultyLevel;
  weather: WeatherCondition;
  timeOfDay: TimeOfDay;
  trafficMultiplier: number;
  incidentRate: number;
  freightBias: boolean;
  delayBiasMinutes: number;
  objectiveTrains: number;
  recommendedStationCode: string;
  briefing: string;
}

export interface TrainTemplate {
  number: string;
  name: string;
  category: TrainCategory;
  locoClass: string;
  maxSpeedKmh: number;
  lengthCoaches: number;
  defaultStopMinutes: number;
  origin: string;
  destination: string;
}

export interface TrackSegment {
  id: string;
  label: string;
  lane: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speedLimitKmh: number;
  isPlatformTrack: boolean;
  platformNumber?: number;
  isLoopLine?: boolean;
  directionHint: TrainDirection | 'BOTH';
  occupiedByTrainId: string | null;
  lockedByRouteId: string | null;
  proposedByRouteId: string | null;
  obstructed: boolean;
  nextSegmentIds: string[];
  prevSegmentIds: string[];
}

export interface PointSwitch {
  id: string;
  name: string;
  x: number;
  y: number;
  normalSegmentId: string;
  reverseSegmentId: string;
  trunkSegmentId: string;
  position: 'NORMAL' | 'REVERSE';
  locked: boolean;
  lockedByRouteId: string | null;
  faulted: boolean;
}

export interface RailwaySignal {
  id: string;
  name: string;
  kind: SignalKind;
  direction: TrainDirection;
  segmentId: string;
  x: number;
  y: number;
  aspect: SignalAspect;
  greenAspectFault: boolean;
  lockedRouteId: string | null;
  protectedPlatform?: number;
}

export interface PlatformInfo {
  number: number;
  label: string;
  segmentId: string;
  x1: number;
  x2: number;
  y: number;
  side: 'TOP' | 'BOTTOM' | 'ISLAND';
  occupiedByTrainId: string | null;
  crowdLevel: number; // 0..100 simulated waiting passengers
}

export interface RouteProposal {
  id: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  purpose: 'ARRIVAL' | 'THROUGH' | 'DEPARTURE' | 'OVERTAKE_HOLD' | 'HOLD_OUTSIDE';
  direction: TrainDirection;
  entrySignalId: string;
  exitSignalId: string | null;
  targetPlatform: number | null;
  segmentIds: string[];
  requiredPoints: Array<{ pointId: string; position: 'NORMAL' | 'REVERSE' }>;
  maxAllowedAspect: SignalAspect;
  summary: string;
  safetyNote: string;
  aiReason: string;
  isOvertakeProposal?: boolean;
  overtakeTargetTrainNumber?: string;
  isHoldingProposal?: boolean;
  holdingAreaLabel?: string;
  priorityRank?: number;
  signatureKey?: string;
  status: 'PROPOSED' | 'ACCEPTED' | 'REJECTED';
  createdAtSimSec: number;
}

export interface TrainMovementLogEntry {
  simTimeStr: string;
  event: string;
  segmentLabel: string;
  speedKmh: number;
}

export interface UpcomingStopInfo {
  stationCode: string;
  stationName: string;
  scheduledStop: boolean;
}

export interface ActiveTrain {
  id: string;
  number: string;
  name: string;
  category: TrainCategory;
  locoClass: string;
  direction: TrainDirection;
  origin: string;
  destination: string;
  maxSpeedKmh: number;
  currentSpeedKmh: number;
  lengthCoaches: number;
  priorityRank: number;
  scheduledArrivalSec: number;
  estimatedArrivalSec: number;
  scheduledDepartureSec: number;
  delayMinutes: number;
  assignedPlatform: number | null;
  requiresStop: boolean;
  status: TrainOperationalStatus;
  currentSegmentId: string;
  segmentProgress: number;
  routeSegmentQueue: string[];
  lockedRouteId: string | null;
  dwellRemainingSec: number;
  holdingSinceSimSec: number | null;
  holdingReason: string | null;
  holdingLocationLabel: string | null;
  overtakeHoldUntilSec: number | null;
  overtakeTargetTrainNumber: string | null;
  upcomingStops: UpcomingStopInfo[];
  routeSequence?: RouteStopSummary[];
  previousStationName?: string;
  nextStationName?: string;
  isSimulatedService?: boolean;
  dataSource?: string;
  lastUpdatedDate?: string;
  movementHistory: TrainMovementLogEntry[];
  guardReadyReported: boolean;
  approachReported: boolean;
  hornPlayed: boolean;
  brokenDown: boolean;
  x: number;
  y: number;
  angleRad: number;
}

export interface TimetableEntry {
  id: string;
  trainNumber: string;
  trainName: string;
  category: TrainCategory;
  direction: TrainDirection;
  origin: string;
  destination: string;
  scheduledArrivalSec: number;
  scheduledDepartureSec: number;
  platformNumber: number | null;
  delayMinutes: number;
  status: TimetableStatus;
  isSimulatedSchedule: boolean;
  isSimulatedService?: boolean;
  dataSource?: string;
  lastUpdatedDate?: string;
  requiresStop?: boolean;
  viaSummary?: string;
}

export interface ActiveIncident {
  id: string;
  type: IncidentType;
  title: string;
  description: string;
  aiAdvice: string;
  affectedTargetId: string;
  affectedLabel: string;
  createdAtSimSec: number;
  resolved: boolean;
  actions: Array<{
    id: string;
    label: string;
    effectKind: 'REPAIR_SIGNAL' | 'REPAIR_POINT' | 'CLEAR_OBSTRUCTION' | 'RESTART_TRAIN' | 'RESTORE_POWER' | 'HOLD_AND_REROUTE';
  }>;
}

export interface SignalHistoryEntry {
  id: string;
  simTimeStr: string;
  signalId: string;
  signalName: string;
  requestedAspect: SignalAspect;
  allowed: boolean;
  reason: string;
}

export interface InterlockingFeedback {
  id: string;
  timestamp: string;
  allowed: boolean;
  signalId: string;
  requestedAspect: SignalAspect;
  reason: string;
}

export interface RadioMessage {
  id: string;
  simTimeStr: string;
  speaker: RadioCharacter;
  speakerLabel: string;
  trainNumber?: string;
  text: string;
  language: ResolvedLanguage;
  languageLabel: string;
  bcp47: string;
  isPlaying?: boolean;
  source: 'GEMINI' | 'LOCAL';
  kind?: 'RADIO' | 'ANNOUNCEMENT';
}

export interface OperationalEvent {
  id: string;
  simTimeStr: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  detail: string;
}

export interface TrafficRecommendation {
  id: string;
  severity: 'INFO' | 'WARNING';
  title: string;
  detail: string;
}

export interface SimulationPerformance {
  score: number;
  trainsHandled: number;
  onTimeCount: number;
  delayedCount: number;
  safetyViolationsAttempted: number;
  routesAccepted: number;
  routesRejected: number;
  incidentsResolved: number;
  totalWaitingSec: number;
}

export interface GameSettings {
  radioEnabled: boolean;
  announcementsEnabled: boolean;
  radioVolume: number;
  announcementVolume: number;
  ambientVolume: number;
  highContrastDiagram: boolean;
  graphicsQuality: 'HIGH' | 'BALANCED';
  preferOfflineVoice: boolean;
  languagePreference: LanguagePreference;
}

export interface SimulationState {
  station: StationDefinition;
  scenario: ScenarioDefinition | null;
  difficulty: DifficultyLevel;
  weather: WeatherCondition;
  timeOfDay: TimeOfDay;
  simTimeSec: number;
  speedMultiplier: 1 | 2 | 4;
  paused: boolean;
  segments: TrackSegment[];
  points: PointSwitch[];
  signals: RailwaySignal[];
  platforms: PlatformInfo[];
  trains: ActiveTrain[];
  timetable: TimetableEntry[];
  proposals: RouteProposal[];
  rejectedProposalsByTrain: Record<string, string[]>;
  completedTrainLogs: Array<{
    id: string;
    trainNumber: string;
    trainName: string;
    category: TrainCategory;
    status: string;
    movementHistory: TrainMovementLogEntry[];
  }>;
  incidents: ActiveIncident[];
  signalHistory: SignalHistoryEntry[];
  selectedTrainId: string | null;
  selectedSignalId: string | null;
  lastInterlockingFeedback: InterlockingFeedback | null;
  events: OperationalEvent[];
  performance: SimulationPerformance;
  tutorialActive: boolean;
  tutorialStep: number;
  nextTrainSpawnSec: number;
  nextFaultCheckSec: number;
  ohePowerOk: boolean;
  stationServices?: StationTrainService[];
  nextServiceCursor?: number;
  servicesDataSource?: string;
  servicesLastUpdatedDate?: string;
}

export interface SaveSlot {
  id: string;
  label: string;
  isAutoSave?: boolean;
  savedAtIso: string;
  stationCode: string;
  stationName: string;
  simTimeStr: string;
  score: number;
  trainsHandled: number;
  difficulty: DifficultyLevel;
  state: SimulationState;
}

export interface CareerStats {
  totalScore: number;
  totalTrainsHandled: number;
  totalOnTime: number;
  totalSafetyMistakes: number;
  totalIncidentsResolved: number;
  stationsCommanded: string[];
  rank: string;
}
