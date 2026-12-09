import React from 'react';
import {
  ArrowLeft,
  CloudFog,
  CloudRain,
  Eye,
  GraduationCap,
  Monitor,
  Pause,
  Play,
  Save,
  Sun,
} from 'lucide-react';
import { formatSimTime } from '../engine/safetyEngine';
import { CameraView, SimulationState, WeatherCondition } from '../engine/types';

interface TopBarProps {
  state: SimulationState;
  cameraView: CameraView;
  saveFlash: boolean;
  onToggleCamera: (view: CameraView) => void;
  onTogglePause: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onChangeWeather: (weather: WeatherCondition) => void;
  onSaveShift: () => void;
  onToggleTutorial: () => void;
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
  onSaveShift,
  onToggleTutorial,
  onExitToMap,
}) => {
  const nextWeather = (): WeatherCondition => {
    if (state.weather === 'CLEAR') return 'MONSOON_RAIN';
    if (state.weather === 'MONSOON_RAIN') return 'WINTER_FOG';
    return 'CLEAR';
  };

  const weatherLabel =
    state.weather === 'CLEAR'
      ? 'Clear'
      : state.weather === 'MONSOON_RAIN'
      ? 'Monsoon'
      : 'Dense Fog';

  return (
    <header className="border-b border-slate-800 bg-[#0F172A] px-3 sm:px-5 py-2.5">
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Exit & Station Name */}
        <div className="flex items-center gap-3 min-w-0">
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
              {state.station.zone} · {state.station.platforms} Platforms · Score{' '}
              <span className="text-amber-400 font-mono tabular-nums">
                {state.performance.score}
              </span>{' '}
              · Handled{' '}
              <span className="text-slate-200 font-mono tabular-nums">
                {state.performance.trainsHandled}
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
            <span>Station Overview</span>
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

        {/* Right: Clock, Weather, Speed, Pause, Save, Tutorial */}
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {/* Sim Clock */}
          <div className="px-2.5 py-1.5 rounded-lg bg-[#0B111A] border border-slate-800 font-mono text-xs sm:text-sm font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
            {formatSimTime(state.simTimeSec)}
          </div>

          {/* Weather Cycle Button */}
          <button
            type="button"
            onClick={() => onChangeWeather(nextWeather())}
            title="Change station weather conditions (affects braking & line speed)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            {state.weather === 'CLEAR' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : state.weather === 'MONSOON_RAIN' ? (
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <CloudFog className="w-3.5 h-3.5 text-slate-300" />
            )}
            <span className="hidden sm:inline">{weatherLabel}</span>
          </button>

          {/* Simulation Speed */}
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

          {/* Pause / Resume */}
          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              state.paused
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-100'
            }`}
          >
            {state.paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{state.paused ? 'Resume' : 'Pause'}</span>
          </button>

          {/* Save */}
          <button
            type="button"
            onClick={onSaveShift}
            title="Save current Station Master shift"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">{saveFlash ? 'Saved' : 'Save'}</span>
          </button>

          {/* Tutorial */}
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
        </div>
      </div>
    </header>
  );
};
