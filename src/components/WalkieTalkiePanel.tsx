import React from 'react';
import { Megaphone, Radio, Volume2, VolumeX } from 'lucide-react';
import { RadioCharacter, RadioMessage } from '../engine/types';

interface WalkieTalkiePanelProps {
  messages: RadioMessage[];
  radioEnabled: boolean;
  announcementsEnabled: boolean;
  volume: number;
  onToggleRadio: () => void;
  onToggleAnnouncements: () => void;
  onChangeVolume: (vol: number) => void;
}

const CHARACTERS: Array<{ id: RadioCharacter; name: string; role: string }> = [
  { id: 'STATION_MASTER', name: 'Station Master AI', role: 'Panel & Interlocking' },
  { id: 'LOCO_PILOT', name: 'Loco Pilot AI', role: 'Cab Radio' },
  { id: 'TRAIN_GUARD', name: 'Train Guard AI', role: 'Brake Van' },
];

export const WalkieTalkiePanel: React.FC<WalkieTalkiePanelProps> = ({
  messages,
  radioEnabled,
  announcementsEnabled,
  volume,
  onToggleRadio,
  onToggleAnnouncements,
  onChangeVolume,
}) => {
  const activeSpeaking = messages.find((m) => m.isPlaying) ?? null;
  const latestMessage = activeSpeaking ?? messages[0] ?? null;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 flex flex-col gap-3">
      {/* Radio Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Radio className={`w-4 h-4 ${radioEnabled ? 'text-emerald-400' : 'text-slate-500'}`} />
          <h3 className="font-display font-semibold text-sm text-white">
            Railway VHF Radio & Station PA
          </h3>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            · Spoken Hindi Voice · English Subtitles
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <div className="flex items-center gap-2">
            {radioEnabled || announcementsEnabled ? (
              <Volume2 className="w-4 h-4 text-slate-300" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              aria-label="Walkie-talkie radio volume"
              className="w-20 sm:w-24 accent-amber-500 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onToggleRadio}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              radioEnabled
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            }`}
          >
            {radioEnabled ? 'Radio ON' : 'Radio OFF'}
          </button>

          <button
            type="button"
            onClick={onToggleAnnouncements}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              announcementsEnabled
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>{announcementsEnabled ? 'PA ON' : 'PA OFF'}</span>
          </button>
        </div>
      </div>

      {/* 3 AI Character Speaking Indicators + Live English Subtitle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-5 grid grid-cols-3 gap-2">
          {CHARACTERS.map((ch) => {
            const isSpeaking =
              activeSpeaking?.speaker === ch.id && activeSpeaking?.kind !== 'ANNOUNCEMENT';
            return (
              <div
                key={ch.id}
                className={`p-2 rounded-lg border text-xs transition-colors ${
                  isSpeaking
                    ? 'border-amber-500 bg-amber-500/15 text-white'
                    : 'border-slate-800 bg-[#0B111A] text-slate-400'
                }`}
              >
                <div className="font-semibold truncate text-[11px] text-slate-200">
                  {ch.name}
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                  {isSpeaking ? 'Speaking (Hindi)...' : ch.role}
                </div>
              </div>
            );
          })}
        </div>

        {/* Current Live English Subtitle Readout */}
        <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#0B111A] px-3.5 py-2.5 flex flex-col justify-center">
          {latestMessage ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
                <span
                  className={
                    latestMessage.kind === 'ANNOUNCEMENT' ? 'text-sky-300' : 'text-amber-400'
                  }
                >
                  {latestMessage.speakerLabel}
                  {latestMessage.trainNumber ? ` · Train ${latestMessage.trainNumber}` : ''}
                  {latestMessage.isPlaying ? ' · Hindi Audio Active' : ''}
                </span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {latestMessage.simTimeStr}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-100 mt-0.5 leading-snug">
                “{latestMessage.englishText}”
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-400">
              VHF Channel 16 & Platform PA Standby — AI staff radio and passenger announcements play in Hindi with live English subtitles.
            </p>
          )}
        </div>
      </div>

      {/* Compact English Communication History */}
      {messages.length > 0 && (
        <div className="max-h-24 overflow-y-auto border-t border-slate-800/80 pt-2 space-y-1.5 pr-1">
          {messages.slice(0, 14).map((msg) => (
            <div
              key={msg.id}
              className="flex items-baseline justify-between gap-3 text-[11px] text-slate-300"
            >
              <div className="min-w-0">
                <span
                  className={`font-semibold ${
                    msg.kind === 'ANNOUNCEMENT' ? 'text-sky-300' : 'text-amber-300'
                  }`}
                >
                  {msg.speakerLabel}:{' '}
                </span>
                <span className="text-slate-200">{msg.englishText}</span>
              </div>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                {msg.simTimeStr}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
