import { formatSimTime } from '../engine/safetyEngine';
import { CareerStats, GameSettings, SaveSlot, SimulationState } from '../engine/types';

const SAVES_KEY = 'brc_indian_rail_saves_v2';
const AUTOSAVE_KEY = 'brc_indian_rail_autosave_v2';
const CAREER_KEY = 'brc_indian_rail_career_v2';
const SETTINGS_KEY = 'brc_indian_rail_settings_v2';

export const DEFAULT_SETTINGS: GameSettings = {
  radioEnabled: true,
  announcementsEnabled: true,
  radioVolume: 0.8,
  announcementVolume: 0.72,
  ambientVolume: 0.45,
  highContrastDiagram: false,
  graphicsQuality: 'HIGH',
  preferOfflineVoice: false,
  languagePreference: 'AUTO',
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function computeCareerRank(totalTrains: number, totalScore: number): string {
  if (totalTrains >= 75 && totalScore >= 2000) return 'Divisional Operations Manager';
  if (totalTrains >= 40 && totalScore >= 1000) return 'Chief Yard Master';
  if (totalTrains >= 20 && totalScore >= 500) return 'Senior Station Master';
  if (totalTrains >= 6 && totalScore >= 160) return 'Station Master';
  return 'Assistant Station Master (Probation)';
}

export function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(CAREER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CareerStats;
      return {
        ...parsed,
        totalIncidentsResolved: parsed.totalIncidentsResolved ?? 0,
        rank: computeCareerRank(parsed.totalTrainsHandled, parsed.totalScore),
      };
    }
  } catch {
    // ignore
  }
  return {
    totalScore: 0,
    totalTrainsHandled: 0,
    totalOnTime: 0,
    totalSafetyMistakes: 0,
    totalIncidentsResolved: 0,
    stationsCommanded: [],
    rank: 'Assistant Station Master (Probation)',
  };
}

export function recordSessionCareerProgress(
  stationCode: string,
  deltaScore: number,
  deltaTrains: number,
  deltaOnTime: number,
  deltaMistakes: number,
  deltaIncidents: number = 0
): CareerStats {
  const prev = loadCareerStats();
  const nextTrains = prev.totalTrainsHandled + deltaTrains;
  const nextScore = Math.max(0, prev.totalScore + deltaScore);
  const nextStations = prev.stationsCommanded.includes(stationCode)
    ? prev.stationsCommanded
    : [...prev.stationsCommanded, stationCode];

  const updated: CareerStats = {
    totalScore: nextScore,
    totalTrainsHandled: nextTrains,
    totalOnTime: prev.totalOnTime + deltaOnTime,
    totalSafetyMistakes: prev.totalSafetyMistakes + deltaMistakes,
    totalIncidentsResolved: prev.totalIncidentsResolved + deltaIncidents,
    stationsCommanded: nextStations,
    rank: computeCareerRank(nextTrains, nextScore),
  };
  localStorage.setItem(CAREER_KEY, JSON.stringify(updated));
  return updated;
}

export function loadSaveSlots(): SaveSlot[] {
  try {
    const raw = localStorage.getItem(SAVES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SaveSlot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSimulationShift(state: SimulationState, label?: string): SaveSlot[] {
  const slots = loadSaveSlots();
  const newSlot: SaveSlot = {
    id: `save-${state.station.code}-${Date.now()}`,
    label: label || `${state.station.code} · ${formatSimTime(state.simTimeSec)}`,
    isAutoSave: false,
    savedAtIso: new Date().toISOString(),
    stationCode: state.station.code,
    stationName: state.station.name,
    simTimeStr: formatSimTime(state.simTimeSec),
    score: state.performance.score,
    trainsHandled: state.performance.trainsHandled,
    difficulty: state.difficulty,
    state,
  };
  const updated = [newSlot, ...slots].slice(0, 8);
  localStorage.setItem(SAVES_KEY, JSON.stringify(updated));
  return updated;
}

export function saveAutoShift(state: SimulationState): void {
  try {
    const slot: SaveSlot = {
      id: 'autosave-latest',
      label: `Auto-Save · ${state.station.name}`,
      isAutoSave: true,
      savedAtIso: new Date().toISOString(),
      stationCode: state.station.code,
      stationName: state.station.name,
      simTimeStr: formatSimTime(state.simTimeSec),
      score: state.performance.score,
      trainsHandled: state.performance.trainsHandled,
      difficulty: state.difficulty,
      state,
    };
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(slot));
  } catch {
    // ignore
  }
}

export function loadAutoShift(): SaveSlot | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SaveSlot;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: string): SaveSlot[] {
  const updated = loadSaveSlots().filter((s) => s.id !== slotId);
  localStorage.setItem(SAVES_KEY, JSON.stringify(updated));
  return updated;
}
