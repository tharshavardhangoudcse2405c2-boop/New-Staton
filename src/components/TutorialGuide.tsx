import React from 'react';
import { CheckCircle2, GraduationCap, X } from 'lucide-react';

interface TutorialGuideProps {
  step: number;
  onDismiss: () => void;
}

const TUTORIAL_STEPS: Array<{ title: string; instruction: string }> = [
  {
    title: '1. Identify Approaching Train',
    instruction:
      'Watch the left approach track (or Trains panel). Train 12727 is approaching the Home Signal while the Loco Pilot reports in Hindi.',
  },
  {
    title: '2. Review AI Route Proposal',
    instruction:
      'In the AI Routes panel on the right, inspect the dashed amber route proposed by the AI assistant.',
  },
  {
    title: '3. Approve or Reject the Route',
    instruction:
      'Click ACCEPT ROUTE to throw and lock the points onto the platform (or click REJECT ROUTE to ask AI for an alternate platform).',
  },
  {
    title: '4. Clear Entry Signal Manually',
    instruction:
      'Now that the route is locked, use the bottom Signal Control Desk and click YELLOW (Caution) to authorize entry onto the stopping platform.',
  },
  {
    title: '5. Monitor Platform Arrival',
    instruction:
      'Watch the train glide safely over the locked emerald route, enter the platform, and halt for passenger boarding.',
  },
  {
    title: '6. Handle Departure Request',
    instruction:
      'Listen to the Train Guard report departure readiness. Accept the new Starter route in the AI panel, then clear the Starter Signal (YELLOW or GREEN)!',
  },
  {
    title: '7. Monitor Radio & Operations',
    instruction:
      'You are in full command! Listen to Hindi VHF radio updates with English subtitles below while handling upcoming trains.',
  },
  {
    title: 'Tutorial Complete',
    instruction:
      'Excellent work, Station Master! Your first train cleared the block safely. Continue managing live station traffic or dismiss this guide.',
  },
];

export const TutorialGuide: React.FC<TutorialGuideProps> = ({ step, onDismiss }) => {
  const idx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, step - 1));
  const current = TUTORIAL_STEPS[idx];
  const isDone = step >= 8;

  return (
    <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
          {isDone ? <CheckCircle2 className="w-4 h-4" /> : <GraduationCap className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-display font-bold text-emerald-300">
            Guided Training · {current.title}
          </div>
          <p className="text-xs text-slate-200 leading-snug mt-0.5">{current.instruction}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Close tutorial guide"
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 text-xs text-emerald-200 hover:bg-emerald-500/20 cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
        <span>{isDone ? 'Finish' : 'Hide Guide'}</span>
      </button>
    </div>
  );
};
