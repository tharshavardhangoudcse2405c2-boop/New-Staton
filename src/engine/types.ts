export type CameraView = 'OVERVIEW' | 'CONTROL_ROOM';

export type SignalAspect = 'RED' | 'YELLOW' | 'GREEN';

export type SignalKind = 'HOME' | 'STARTER' | 'ADVANCE_STARTER';

export type TrainCategory =
  | 'VANDE_BHARAT'
  | 'RAJDHANI'
  | 'SHATABDI'
  | 'SUPERFAST'
  | 'EXPRESS'
  | 'PASSENGER'
  | 'LOCAL_EMU'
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

export type WeatherCondition = 'CLEAR' | 'MONSOON_RAIN' | 'WINTER_FOG';

export type DifficultyLevel = 'BEGINNER' | 'STANDARD' | 'EXPERT';

export type StationLayoutType =
  | 'DOUBLE_LINE_JUNCTION'
  | 'MAJOR_TERMINAL_CORRIDOR'
  | 'BUSY_QUAD_CORRIDOR'
  | 'SINGLE_LINE_CROSSING';

export type RadioCharacter = 'STATION_MASTER' | 'LOCO_PILOT' | 'TRAIN_GUARD';

export interface StationDefinition {
  code: string;
  name: string;
  hindiName: string;
  state: string;
  stateCode: string;
  zone: string;
  division: string;
  platforms: number;
  layoutType: StationLayoutType;
  electrified: boolean;
  upCorridor: string;
  downCorridor: string;
  junctionLines: string[];
  difficulty: DifficultyLevel;
  trafficPerHour: number;
  /** Explicit disclosure per realism requirement */
  infrastructureStatus: 'VERIFIED_PROFILE' | 'SIMULATED_CONFIG';
  infrastructureNote: string;
  mapX: number; // 0..1000 SVG coordinate on India Map
  mapY: number; // 0..1100 SVG coordinate on India Map
  description: string;
}

export interface TrainTemplate {
  number: string;
  name: string;
  category: TrainCategory;
  locoClass: string;
  maxSpeedKmh: number;
  lengthCoaches: number;
  defaultStopMinutes: number; // 0 for non-stop through / freight overtake optional
  origin: string;
  destination: string;
}

export interface TrackSegment {
  id: string;
  label: string;
  /** Logical lane index (0 = top loop/platform, 1 = UP main, 2 = DN main, etc.) */
  lane: number;
  x1: number; // 0..1200 normalized schematic space
  y1: number; // 0..560 normalized schematic space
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
  /** Signal aspect failure (e.g., green bulb fused -> max YELLOW) */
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
}

export interface RouteProposal {
  id: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  purpose: 'ARRIVAL' | 'THROUGH' | 'DEPARTURE';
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
  status: 'PROPOSED' | 'ACCEPTED' | 'REJECTED';
  createdAtSimSec: number;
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
  scheduledArrivalSec: number;
  scheduledDepartureSec: number;
  delayMinutes: number;
  assignedPlatform: number | null;
  requiresStop: boolean;
  status: TrainOperationalStatus;
  currentSegmentId: string;
  /** 0.0 to 1.0 progress along currentSegmentId */
  segmentProgress: number;
  routeSegmentQueue: string[];
  lockedRouteId: string | null;
  dwellRemainingSec: number;
  guardReadyReported: boolean;
  approachReported: boolean;
  hornPlayed: boolean;
  x: number;
  y: number;
  angleRad: number;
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
  englishText: string;
  hindiSpeechText: string;
  isPlaying?: boolean;
  source: 'GEMINI' | 'LOCAL';
}

export interface OperationalEvent {
  id: string;
  simTimeStr: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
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
}

export interface SimulationState {
  station: StationDefinition;
  difficulty: DifficultyLevel;
  weather: WeatherCondition;
  simTimeSec: number; // Seconds since 00:00
  speedMultiplier: 1 | 2 | 4;
  paused: boolean;
  segments: TrackSegment[];
  points: PointSwitch[];
  signals: RailwaySignal[];
  platforms: PlatformInfo[];
  trains: ActiveTrain[];
  proposals: RouteProposal[];
  selectedTrainId: string | null;
  selectedSignalId: string | null;
  lastInterlockingFeedback: InterlockingFeedback | null;
  events: OperationalEvent[];
  performance: SimulationPerformance;
  tutorialActive: boolean;
  tutorialStep: number;
  nextTrainSpawnSec: number;
  nextFaultCheckSec: number;
}

export interface SaveSlot {
  id: string;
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
  stationsCommanded: string[];
  rank: string;
}
