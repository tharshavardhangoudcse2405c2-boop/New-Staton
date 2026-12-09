import React from 'react';
import {
  ArrowLeft,
  CloudFog,
  CloudRain,
  CloudRainWind,
  Eye,
  GraduationCap,
  Monitor,
  Moon,
  Pause,
  Play,
  Save,
  Settings,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { formatSimTime } from '../engine/safetyEngine';
import { CameraView, SimulationState, TimeOfDay, WeatherCondition } from '../engine/types';

interface TopBarProps {
  state: SimulationState;
  cameraView: CameraView;
  saveFlash: boolean;
  onToggleCamera: (view: CameraView) => void;
  onTogglePause: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onChangeWeather: (weather: WeatherCondition) => void;
  onChangeTimeOfDay: (tod: TimeOfDay) => void;
  onSaveShift: () => void;
  onToggleTutorial: () => void;
  onOpenSettings: () => void;
  onExitToMap: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  state,
  cameraView,
  saveFlash,
  onToggleCamera,
  onTogglePause,
  onChangeSpeed,
  onChangeWeather,
  onChangeTimeOfDay,
  onSaveShift,
  onToggleTutorial,
  onOpenSettings,
  onExitToMap,
}) => {
  const nextWeather = (): WeatherCondition => {
    if (state.weather === 'CLEAR') return 'RAIN';
    if (state.weather === 'RAIN') return 'HEAVY_RAIN';
    if (state.weather === 'HEAVY_RAIN') return 'FOG';
    return 'CLEAR';
  };

  const nextTimeOfDay = (): TimeOfDay => {
    if (state.timeOfDay === 'MORNING') return 'AFTERNOON';
    if (state.timeOfDay === 'AFTERNOON') return 'EVENING';
    if (state.timeOfDay === 'EVENING') return 'NIGHT';
    return 'MORNING';
  };

  const weatherLabel =
    state.weather === 'CLEAR'
      ? 'Clear'
      : state.weather === 'RAIN'
      ? 'Rain'
      : state.weather === 'HEAVY_RAIN'
      ? 'Heavy Rain'
      : 'Dense Fog';

  const todLabel =
    state.timeOfDay === 'MORNING'
      ? 'Morning'
      : state.timeOfDay === 'AFTERNOON'
      ? 'Afternoon'
      : state.timeOfDay === 'EVENING'
      ? 'Evening'
      : 'Night';

  return (
    <header className="border-b border-slate-800 bg-[#0F172A] px-3 sm:px-5 py-2.5">
      <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Exit & Station Name */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExitToMap}
            title="Return to All-India Station Selector"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Stations</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-amber-400 shrink-0">
                {state.station.code}
              </span>
              <span className="font-display font-semibold text-sm sm:text-base text-white truncate">
                {state.station.name}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate hidden md:block">
              {state.scenario ? `${state.scenario.title} · ` : `${state.station.zoneCode} · `}
              Score{' '}
              <span className="text-amber-400 font-mono tabular-nums">
                {state.performance.score}
              </span>{' '}
              · Handled{' '}
              <span className="text-slate-200 font-mono tabular-nums">
                {state.performance.trainsHandled}
                {state.scenario ? `/${state.scenario.objectiveTrains}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Camera View Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B111A] border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => onToggleCamera('OVERVIEW')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              cameraView === 'OVERVIEW'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>3D Station Overview</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleCamera('CONTROL_ROOM')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              cameraView === 'CONTROL_ROOM'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Control Room</span>
          </button>
        </div>

        {/* Right: Clock, Time of Day, Weather, Speed, Pause, Save, Tutorial, Settings */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 shrink-0">
          <div className="px-2.5 py-1.5 rounded-lg bg-[#0B111A] border border-slate-800 font-mono text-xs sm:text-sm font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
            {formatSimTime(state.simTimeSec)}
          </div>

          <button
            type="button"
            onClick={() => onChangeTimeOfDay(nextTimeOfDay())}
            title="Cycle Time of Day lighting"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            {state.timeOfDay === 'MORNING' ? (
              <Sunrise className="w-3.5 h-3.5 text-amber-300" />
            ) : state.timeOfDay === 'AFTERNOON' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : state.timeOfDay === 'EVENING' ? (
              <Sunset className="w-3.5 h-3.5 text-orange-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-sky-300" />
            )}
            <span className="hidden lg:inline">{todLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeWeather(nextWeather())}
            title="Change station weather conditions (affects braking & visibility)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            {state.weather === 'CLEAR' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : state.weather === 'RAIN' ? (
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
            ) : state.weather === 'HEAVY_RAIN' ? (
              <CloudRainWind className="w-3.5 h-3.5 text-sky-300" />
            ) : (
              <CloudFog className="w-3.5 h-3.5 text-slate-300" />
            )}
            <span className="hidden lg:inline">{weatherLabel}</span>
          </button>

          <div className="flex items-center rounded-lg bg-[#0B111A] border border-slate-800 p-0.5">
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`px-2 py-1.5 text-xs font-mono rounded transition-colors cursor-pointer ${
                  state.speedMultiplier === spd
                    ? 'bg-slate-700 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              state.paused
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-100'
            }`}
          >
            {state.paused ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{state.paused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={onSaveShift}
            title="Save current Station Master shift"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden xl:inline">{saveFlash ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTutorial}
            title="Toggle interactive beginner tutorial"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              state.tutorialActive
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-300'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Audio, Display & Operations Guide (H)"
            className="p-2 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
