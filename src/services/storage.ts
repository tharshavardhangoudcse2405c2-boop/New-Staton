import { formatSimTime } from '../engine/safetyEngine';
import { CareerStats, SaveSlot, SimulationState } from '../engine/types';

const SAVES_KEY = 'brc_indian_rail_saves_v1';
const CAREER_KEY = 'brc_indian_rail_career_v1';

export function computeCareerRank(totalTrains: number, totalScore: number): string {
  if (totalTrains >= 60 && totalScore >= 1600) return 'Divisional Operations Manager';
  if (totalTrains >= 35 && totalScore >= 900) return 'Chief Yard Master';
  if (totalTrains >= 18 && totalScore >= 450) return 'Senior Station Master';
  if (totalTrains >= 6 && totalScore >= 150) return 'Station Master';
  return 'Assistant Station Master (Probation)';
}

export function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(CAREER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CareerStats;
      return {
        ...parsed,
        rank: computeCareerRank(parsed.totalTrainsHandled, parsed.totalScore),
      };
    }
  } catch {
    // Ignore parse errors
  }
  return {
    totalScore: 0,
    totalTrainsHandled: 0,
    totalOnTime: 0,
    totalSafetyMistakes: 0,
    stationsCommanded: [],
    rank: 'Assistant Station Master (Probation)',
  };
}

export function recordSessionCareerProgress(
  stationCode: string,
  deltaScore: number,
  deltaTrains: number,
  deltaOnTime: number,
  deltaMistakes: number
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

export function saveSimulationShift(state: SimulationState): SaveSlot[] {
  const slots = loadSaveSlots();
  const newSlot: SaveSlot = {
    id: `save-${state.station.code}-${Date.now()}`,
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

export function deleteSaveSlot(slotId: string): SaveSlot[] {
  const updated = loadSaveSlots().filter((s) => s.id !== slotId);
  localStorage.setItem(SAVES_KEY, JSON.stringify(updated));
  return updated;
}
