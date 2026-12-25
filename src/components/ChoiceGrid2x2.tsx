import { Check, Star, X } from 'lucide-react';
import { ALL_CHOICES, CHOICE_META, type Choice, type QuestionKnowledge } from '../types';

interface ChoiceGrid2x2Props {
  knowledge: QuestionKnowledge;
  selected: Choice;
  previousSelected?: Choice;
  sharedChoice?: Choice;
  manualEditMode: boolean;
  onSelectChoice: (choice: Choice) => void;
  onToggleManualMark: (choice: Choice) => void;
}

export function ChoiceGrid2x2({
  knowledge,
  selected,
  previousSelected,
  sharedChoice,
  manualEditMode,
  onSelectChoice,
  onToggleManualMark,
}: ChoiceGrid2x2Props) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {ALL_CHOICES.map((choice) => {
        const meta = CHOICE_META[choice];
        const isConfirmed = knowledge.confirmed === choice;
        const isEliminated = knowledge.eliminated.includes(choice);
        const isSelected = selected === choice;
        const isChangedFromPrev =
          !manualEditMode &&
          previousSelected !== undefined &&
          isSelected &&
          previousSelected !== choice;
        const isSharedHint = sharedChoice === choice;

        let cardClass =
          'relative flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer ';

        if (isConfirmed) {
          cardClass += isSelected
            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400/50'
            : 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200';
        } else if (isSelected && !manualEditMode) {
          cardClass += isEliminated
            ? 'bg-amber-500/15 border-amber-400 text-amber-100 ring-2 ring-amber-400/40'
            : 'bg-indigo-600/30 border-indigo-400 text-white ring-2 ring-indigo-400/50';
        } else if (isEliminated) {
          cardClass += 'bg-slate-950/70 border-slate-800/80 text-slate-500 opacity-65';
        } else {
          cardClass +=
            'bg-slate-800/60 border-slate-700/80 text-slate-200 hover:border-slate-500';
        }

        return (
          <button
            key={choice}
            type="button"
            onClick={() =>
              manualEditMode ? onToggleManualMark(choice) : onSelectChoice(choice)
            }
            className={cardClass}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold shrink-0 ${
                  isConfirmed
                    ? 'bg-emerald-500 text-slate-950'
                    : isSelected && !manualEditMode
                      ? 'bg-indigo-500 text-white'
                      : isEliminated
                        ? 'bg-slate-800 text-slate-500 line-through'
                        : 'bg-slate-700 text-slate-200'
                }`}
              >
                {meta.num}
              </span>
              <span
                className={`text-xs font-semibold truncate ${
                  isEliminated && !isConfirmed ? 'line-through' : ''
                }`}
              >
                {meta.position}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {isSharedHint && (
                <span
                  title="全ユーザー共有の満点解答"
                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-400/20 text-amber-300"
                >
                  <Star className="w-3 h-3 fill-amber-300" />
                </span>
              )}
              {isChangedFromPrev && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-extrabold leading-none">
                  変更
                </span>
              )}
              {isConfirmed ? (
                <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
              ) : isEliminated ? (
                <X className="w-4 h-4 text-rose-400/80 stroke-[2.5]" />
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}
