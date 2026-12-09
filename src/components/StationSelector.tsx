import React, { useMemo, useState } from 'react';
import {
  CloudFog,
  CloudRain,
  CloudRainWind,
  Compass,
  FolderOpen,
  GraduationCap,
  MapPin,
  Moon,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  TrainFront,
} from 'lucide-react';
import { SIMULATION_SCENARIOS } from '../data/scenarios';
import { INDIAN_STATES, INDIAN_STATIONS, RAILWAY_ZONES } from '../data/stations';
import {
  CareerStats,
  DifficultyLevel,
  SaveSlot,
  ScenarioDefinition,
  StationCategory,
  StationDefinition,
  TimeOfDay,
  WeatherCondition,
} from '../engine/types';

interface StationSelectorProps {
  careerStats: CareerStats;
  saveSlots: SaveSlot[];
  autoSaveSlot: SaveSlot | null;
  onStartStation: (
    station: StationDefinition,
    difficulty: DifficultyLevel,
    weather: WeatherCondition,
    tutorialActive: boolean,
    timeOfDay: TimeOfDay,
    scenario: ScenarioDefinition | null
  ) => void;
  onLoadSave: (slot: SaveSlot) => void;
  onDeleteSave: (slotId: string) => void;
}

const INDIA_OUTLINE_PATH =
  'M 295 75 L 348 80 L 392 108 L 415 152 L 385 185 L 408 228 L 456 262 L 535 300 L 622 332 L 690 342 L 732 325 L 775 298 L 832 288 L 908 264 L 955 292 L 948 345 L 912 375 L 892 428 L 866 465 L 836 420 L 818 378 L 778 386 L 758 430 L 758 492 L 742 542 L 705 572 L 664 622 L 598 674 L 542 715 L 502 778 L 494 845 L 468 905 L 434 958 L 384 1025 L 352 995 L 318 925 L 280 842 L 245 772 L 214 686 L 195 605 L 185 546 L 146 538 L 106 502 L 104 456 L 152 442 L 158 412 L 136 376 L 164 335 L 208 288 L 245 238 L 266 175 L 254 118 Z';

const TRUNK_LINES: Array<[string, string]> = [
  ['NDLS', 'CNB'],
  ['CNB', 'PNBE'],
  ['PNBE', 'HWH'],
  ['NDLS', 'KOTA'],
  ['KOTA', 'BRC'],
  ['BRC', 'ST'],
  ['ST', 'CSMT'],
  ['BRC', 'ADI'],
  ['NDLS', 'BPL'],
  ['BPL', 'ET'],
  ['ET', 'NGP'],
  ['NGP', 'SC'],
  ['SC', 'BZA'],
  ['BZA', 'MAS'],
  ['MAS', 'SBC'],
  ['SBC', 'ERS'],
  ['CSMT', 'PUNE'],
  ['PUNE', 'SBC'],
  ['CSMT', 'MAO'],
  ['HWH', 'BBS'],
  ['BBS', 'VSKP'],
  ['VSKP', 'BZA'],
  ['HWH', 'GHY'],
  ['NDLS', 'CDG'],
  ['CDG', 'ASR'],
  ['ASR', 'JAT'],
  ['NDLS', 'JP'],
  ['JP', 'JU'],
  ['NGP', 'R'],
  ['R', 'HWH'],
];

export const StationSelector: React.FC<StationSelectorProps> = ({
  careerStats,
  saveSlots,
  autoSaveSlot,
  onStartStation,
  onLoadSave,
  onDeleteSave,
}) => {
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | StationCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStation, setSelectedStation] = useState<StationDefinition>(
    INDIAN_STATIONS.find((s) => s.code === 'BPL') ?? INDIAN_STATIONS[0]
  );
  const [launchMode, setLaunchMode] = useState<'FREE_PLAY' | 'SCENARIO'>('FREE_PLAY');
  const [selectedScenario, setSelectedScenario] = useState<ScenarioDefinition>(
    SIMULATION_SCENARIOS[0]
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('INTERMEDIATE');
  const [weather, setWeather] = useState<WeatherCondition>('CLEAR');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('MORNING');
  const [showSavesModal, setShowSavesModal] = useState(false);

  const stationByCode = useMemo(() => {
    const map = new Map<string, StationDefinition>();
    INDIAN_STATIONS.forEach((s) => map.set(s.code, s));
    return map;
  }, []);

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INDIAN_STATIONS.filter((st) => {
      const matchesState = selectedState === 'ALL' || st.stateCode === selectedState;
      const matchesZone = selectedZone === 'ALL' || st.zoneCode === selectedZone;
      const matchesCategory =
        selectedCategory === 'ALL' || st.stationCategory === selectedCategory;
      const matchesQuery =
        !q ||
        st.name.toLowerCase().includes(q) ||
        st.code.toLowerCase().includes(q) ||
        st.state.toLowerCase().includes(q) ||
        st.zone.toLowerCase().includes(q) ||
        st.division.toLowerCase().includes(q) ||
        st.hindiName.includes(q);
      return matchesState && matchesZone && matchesCategory && matchesQuery;
    });
  }, [selectedState, selectedZone, selectedCategory, searchQuery]);

  const handleStateChange = (stateCode: string) => {
    setSelectedState(stateCode);
    if (stateCode !== 'ALL') {
      const firstInState = INDIAN_STATIONS.find((s) => s.stateCode === stateCode);
      if (firstInState) setSelectedStation(firstInState);
    }
  };

  const handleZoneChange = (zoneCode: string) => {
    setSelectedZone(zoneCode);
    if (zoneCode !== 'ALL') {
      const firstInZone = INDIAN_STATIONS.find((s) => s.zoneCode === zoneCode);
      if (firstInZone) setSelectedStation(firstInZone);
    }
  };

  const handleSelectScenario = (sc: ScenarioDefinition) => {
    setSelectedScenario(sc);
    setDifficulty(sc.difficulty);
    setWeather(sc.weather);
    setTimeOfDay(sc.timeOfDay);
    const recStation = stationByCode.get(sc.recommendedStationCode);
    if (recStation) setSelectedStation(recStation);
  };

  const getMarkerColor = (diff: DifficultyLevel) => {
    if (diff === 'BEGINNER') return '#10B981';
    if (diff === 'INTERMEDIATE') return '#F59E0B';
    if (diff === 'ADVANCED') return '#F97316';
    return '#EF4444';
  };

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 flex flex-col">
      {/* Clean 3-Zone Header */}
      <header className="border-b border-slate-800/80 bg-[#0F172A]/95 px-4 sm:px-8 py-4">
        <div className="max-w-[1480px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <TrainFront className="w-5 h-5" />
            </div>
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap">
              Bharatiya Rail Control
            </span>
          </div>

          <div className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm text-slate-400">
            <span className="whitespace-nowrap">
              Rank: <strong className="text-slate-100 font-medium">{careerStats.rank}</strong>
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-700">
              ·
            </span>
            <span className="hidden sm:inline tabular-nums whitespace-nowrap">
              Trains Handled: <strong className="text-slate-100">{careerStats.totalTrainsHandled}</strong>
            </span>
            <span aria-hidden="true" className="hidden md:inline text-slate-700">
              ·
            </span>
            <span className="hidden md:inline tabular-nums whitespace-nowrap">
              Score: <strong className="text-amber-400">{careerStats.totalScore}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {autoSaveSlot && (
              <button
                type="button"
                onClick={() => onLoadSave(autoSaveSlot)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Continue ({autoSaveSlot.stationCode})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSavesModal((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-amber-400" />
              <span>Saved Shifts ({saveSlots.length})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="flex-1 max-w-[1480px] w-full mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        {showSavesModal && (
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Saved Station Master Shifts
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Resume an in-progress railway simulation directly from local storage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSavesModal(false)}
                className="text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-lg border border-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
            {saveSlots.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                No manual saved shifts yet. Use the Save button inside the control room during any session.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {saveSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-800 bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-white truncate">
                        {slot.stationName} ({slot.stationCode})
                      </div>
                      <div className="text-xs text-slate-400 mt-1 tabular-nums">
                        {slot.simTimeStr} · {slot.trainsHandled} trains · Score {slot.score}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadSave(slot)}
                        className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSave(slot.id)}
                        aria-label="Delete saved shift"
                        className="p-1.5 rounded-md border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Interactive India Railway Map (5 cols) */}
          <section className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white text-balance">
                Select an Indian Railway Station
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1.5 mb-4">
                Click any station marker across India’s rail network or filter by State and Railway Zone.
              </p>
            </div>

            <div className="relative w-full aspect-[10/10.5] max-h-[540px] mx-auto bg-[#0A1018] rounded-lg border border-slate-800/80 overflow-hidden">
              <svg
                viewBox="40 40 940 1020"
                className="w-full h-full select-none"
                role="img"
                aria-label="Interactive India Railway Station Map"
              >
                <defs>
                  <radialGradient id="indiaBg" cx="50%" cy="48%" r="55%">
                    <stop offset="0%" stopColor="#162235" />
                    <stop offset="100%" stopColor="#090E16" />
                  </radialGradient>
                </defs>
                <rect x="40" y="40" width="940" height="1020" fill="url(#indiaBg)" />

                {[200, 380, 560, 740, 920].map((y) => (
                  <line
                    key={`lat-${y}`}
                    x1="40"
                    y1={y}
                    x2="980"
                    y2={y}
                    stroke="#1E293B"
                    strokeWidth="0.8"
                    strokeDasharray="4 6"
                  />
                ))}
                {[200, 380, 560, 740].map((x) => (
                  <line
                    key={`lon-${x}`}
                    x1={x}
                    y1="40"
                    x2={x}
                    y2="1060"
                    stroke="#1E293B"
                    strokeWidth="0.8"
                    strokeDasharray="4 6"
                  />
                ))}

                <path
                  d={INDIA_OUTLINE_PATH}
                  fill="#131E2E"
                  stroke="#334155"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />

                {TRUNK_LINES.map(([aCode, bCode]) => {
                  const a = stationByCode.get(aCode);
                  const b = stationByCode.get(bCode);
                  if (!a || !b) return null;
                  return (
                    <line
                      key={`${aCode}-${bCode}`}
                      x1={a.mapX}
                      y1={a.mapY}
                      x2={b.mapX}
                      y2={b.mapY}
                      stroke="#38BDF8"
                      strokeOpacity="0.22"
                      strokeWidth="2"
                    />
                  );
                })}

                {INDIAN_STATIONS.map((st) => {
                  const isSelected = st.code === selectedStation.code;
                  const isDimmed =
                    filteredStations.length > 0 &&
                    !filteredStations.some((f) => f.code === st.code);
                  const markerColor = getMarkerColor(st.difficulty);

                  return (
                    <g
                      key={st.code}
                      onClick={() => setSelectedStation(st)}
                      className="cursor-pointer"
                      opacity={isDimmed ? 0.25 : 1}
                    >
                      {isSelected && (
                        <circle
                          cx={st.mapX}
                          cy={st.mapY}
                          r={18}
                          fill="#F59E0B"
                          fillOpacity="0.22"
                          stroke="#F59E0B"
                          strokeWidth="1.5"
                        />
                      )}
                      <circle
                        cx={st.mapX}
                        cy={st.mapY}
                        r={isSelected ? 8 : 5.5}
                        fill={isSelected ? '#F59E0B' : markerColor}
                        stroke="#0B111A"
                        strokeWidth="2"
                      />
                      <text
                        x={st.mapX + 10}
                        y={st.mapY + 4}
                        fill={isSelected ? '#FDE68A' : '#CBD5E1'}
                        fontSize={isSelected ? '15' : '11.5'}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={isSelected ? '700' : '500'}
                      >
                        {st.code}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 bg-[#0B111A]/90 px-3 py-1.5 rounded border border-slate-800/80">
                <span>Complexity:</span>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Beginner
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Interm.
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                    Adv.
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-red-500" />
                    Expert
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Middle: State/Zone Filters & Station List (4 cols) */}
          <section className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#111827] p-5 flex flex-col">
            <div className="flex flex-col gap-3 mb-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search station name, code (e.g. NDLS, BPL)..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B111A] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="state-filter"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    State / UT
                  </label>
                  <select
                    id="state-filter"
                    value={selectedState}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg bg-[#0B111A] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="ALL">All States ({INDIAN_STATIONS.length})</option>
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="zone-filter"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Railway Zone
                  </label>
                  <select
                    id="zone-filter"
                    value={selectedZone}
                    onChange={(e) => handleZoneChange(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg bg-[#0B111A] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="ALL">All {RAILWAY_ZONES.length} Zones</option>
                    {RAILWAY_ZONES.map((z) => (
                      <option key={z.code} value={z.code}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="category-filter"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Station Class
                  </label>
                  <select
                    id="category-filter"
                    value={selectedCategory}
                    onChange={(e) =>
                      setSelectedCategory(e.target.value as 'ALL' | StationCategory)
                    }
                    className="w-full px-2 py-2 rounded-lg bg-[#0B111A] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="ALL">All Classes</option>
                    <option value="MAJOR_TERMINAL">Major Terminals</option>
                    <option value="JUNCTION">Junctions</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="HALT">Small / Halts</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-400 mb-2 flex items-center justify-between">
              <span>Complete Station Directory</span>
              <span className="tabular-nums">
                {filteredStations.length} of {INDIAN_STATIONS.length} shown
              </span>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[450px] space-y-2 pr-1">
              {filteredStations.length === 0 ? (
                <div className="text-sm text-slate-400 py-8 text-center">
                  No stations match your search. Clear filters to view all stations.
                </div>
              ) : (
                filteredStations.map((st) => {
                  const active = st.code === selectedStation.code;
                  const catLabel =
                    st.stationCategory === 'MAJOR_TERMINAL'
                      ? 'Terminal'
                      : st.stationCategory === 'JUNCTION'
                      ? 'Junction'
                      : st.stationCategory === 'INTERMEDIATE'
                      ? 'Intermediate'
                      : 'Halt';
                  return (
                    <button
                      key={st.code}
                      type="button"
                      onClick={() => setSelectedStation(st)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-500/10 border-amber-500/60 text-white'
                          : 'bg-[#0B111A]/60 border-slate-800 hover:border-slate-700 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm truncate">{st.name}</span>
                        <span className="font-mono text-xs font-semibold text-amber-400 shrink-0">
                          {st.code}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                        <span>{st.state}</span>
                        <span aria-hidden="true">·</span>
                        <span>{st.zoneCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{catLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{st.platforms} PF</span>
                        {st.infrastructureStatus === 'SIMULATED_CONFIG' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300/90">Simulated Layout</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Right: Station Briefing, Scenario / Mode & Launch (3 cols) */}
          <section className="lg:col-span-3 rounded-xl border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              {/* Mode Tabs: Free Play vs 10 Scenarios */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B111A] rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setLaunchMode('FREE_PLAY')}
                  className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    launchMode === 'FREE_PLAY'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Free Play
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLaunchMode('SCENARIO');
                    handleSelectScenario(selectedScenario);
                  }}
                  className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    launchMode === 'SCENARIO'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  10 Scenarios
                </button>
              </div>

              {launchMode === 'SCENARIO' && (
                <div className="space-y-2">
                  <label
                    htmlFor="scenario-select"
                    className="block text-[11px] font-medium text-slate-400"
                  >
                    Choose Operational Scenario
                  </label>
                  <select
                    id="scenario-select"
                    value={selectedScenario.id}
                    onChange={(e) => {
                      const sc = SIMULATION_SCENARIOS.find((x) => x.id === e.target.value);
                      if (sc) handleSelectScenario(sc);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0B111A] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    {SIMULATION_SCENARIOS.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.title} ({sc.difficulty})
                      </option>
                    ))}
                  </select>
                  <div className="p-2.5 rounded-lg bg-[#0B111A] border border-amber-500/30 text-[11px] space-y-1">
                    <div className="font-semibold text-amber-300">{selectedScenario.subtitle}</div>
                    <p className="text-slate-300 leading-relaxed">{selectedScenario.briefing}</p>
                    <div className="text-slate-400 font-mono">
                      Target: {selectedScenario.objectiveTrains} trains · Rec: {selectedScenario.recommendedStationCode}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-amber-400">
                    {selectedStation.code}
                  </span>
                  <span className="text-xs text-slate-400">{selectedStation.hindiName}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  {selectedStation.name}
                </h2>
                <div className="text-xs text-slate-400 mt-0.5">
                  {selectedStation.state} · {selectedStation.zoneCode} · {selectedStation.division}
                </div>
              </div>

              {/* Infrastructure Realism Disclosure */}
              <div className="p-2.5 rounded-lg bg-[#0B111A] border border-slate-800 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  {selectedStation.infrastructureStatus === 'VERIFIED_PROFILE' ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                  <span>
                    {selectedStation.infrastructureStatus === 'VERIFIED_PROFILE'
                      ? 'Verified Operational Profile'
                      : 'Simulated Track Layout'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {selectedStation.infrastructureNote}
                </p>
              </div>

              {/* Difficulty, Weather & Time of Day */}
              <div className="space-y-2.5">
                <div>
                  <span className="block text-[11px] font-medium text-slate-400 mb-1">
                    Difficulty Level
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B111A] rounded-lg border border-slate-800">
                    {(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'] as DifficultyLevel[]).map(
                      (lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setDifficulty(lvl)}
                          className={`py-1.5 text-[10px] font-medium rounded transition-colors cursor-pointer ${
                            difficulty === lvl
                              ? 'bg-amber-500 text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {lvl === 'BEGINNER'
                            ? 'Beg'
                            : lvl === 'INTERMEDIATE'
                            ? 'Int'
                            : lvl === 'ADVANCED'
                            ? 'Adv'
                            : 'Exp'}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-slate-400 mb-1">
                    Weather
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B111A] rounded-lg border border-slate-800">
                    {(
                      [
                        { id: 'CLEAR', label: 'Clear', Icon: Sun },
                        { id: 'RAIN', label: 'Rain', Icon: CloudRain },
                        { id: 'HEAVY_RAIN', label: 'Storm', Icon: CloudRainWind },
                        { id: 'FOG', label: 'Fog', Icon: CloudFog },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setWeather(id)}
                        className={`py-1.5 px-1 text-[10px] font-medium rounded inline-flex items-center justify-center gap-1 cursor-pointer ${
                          weather === id
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-slate-400 mb-1">
                    Time of Day
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B111A] rounded-lg border border-slate-800">
                    {(
                      [
                        { id: 'MORNING', label: 'Morn', Icon: Sunrise },
                        { id: 'AFTERNOON', label: 'Noon', Icon: Sun },
                        { id: 'EVENING', label: 'Eve', Icon: Sunset },
                        { id: 'NIGHT', label: 'Night', Icon: Moon },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTimeOfDay(id)}
                        className={`py-1.5 px-1 text-[10px] font-medium rounded inline-flex items-center justify-center gap-1 cursor-pointer ${
                          timeOfDay === id
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onStartStation(
                    selectedStation,
                    difficulty,
                    weather,
                    false,
                    timeOfDay,
                    launchMode === 'SCENARIO' ? selectedScenario : null
                  )
                }
                className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {launchMode === 'SCENARIO' ? 'Start Scenario Shift' : 'Start Station Master Shift'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onStartStation(selectedStation, 'BEGINNER', 'CLEAR', true, 'MORNING', null)
                }
                className="w-full py-2.5 px-4 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-slate-200 font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <GraduationCap className="w-4 h-4 text-emerald-400" />
                <span>Start Guided Tutorial</span>
              </button>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-800/70 pt-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span>
              Simulated Railway Operations Training · Player holds full route approval & signal authority
            </span>
          </div>
          <span>Desktop & Touch Controls Ready</span>
        </div>
      </main>
    </div>
  );
};
