import { FastForward, Lock, Pause, Play, Rewind } from 'lucide-react';
import { useGame } from '../state/GameContext';
import { SPEED_LABEL, maxSpeed, urgentCount } from '../engine/simulation';

export default function TimeControls({ className = '' }: { className?: string }) {
  const { state, dispatch, showToast } = useGame();
  if (!state) return null;
  const cap = maxSpeed(state);
  const urgent = urgentCount(state) > 0;
  const sp = state.speed;
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <button className="btn-ghost !min-h-[44px] !w-11 !px-0" aria-disabled={sp <= 1} onClick={() => { if (sp <= 1) showToast(sp === 0 ? 'Le temps est en pause' : 'Vitesse minimale (×1)'); else dispatch({ type: 'SET_SPEED', speed: Math.max(1, sp - 1) as 1 | 2 | 3 }); }} aria-label="Ralentir">
        <Rewind size={18} />
      </button>
      <button className="btn-gold !min-h-[44px] !w-12 !px-0" onClick={() => dispatch({ type: 'SET_SPEED', speed: sp === 0 ? 1 : 0 })} aria-label={sp === 0 ? 'Reprendre' : 'Mettre en pause'}>
        {sp === 0 ? <Play size={20} /> : <Pause size={20} />}
      </button>
      <button className="btn-ghost !min-h-[44px] !w-11 !px-0" aria-disabled={urgent || sp >= cap} onClick={() => {
        if (urgent) showToast('Décision en attente : le temps ne peut pas accélérer');
        else if (sp >= cap) showToast('Vitesse maximale (×4)');
        else dispatch({ type: 'SET_SPEED', speed: Math.min(cap, Math.max(2, sp + 1)) as 1 | 2 | 3 });
      }} aria-label="Accélérer">
        {urgent ? <Lock size={16} /> : <FastForward size={18} />}
      </button>
      <span className="ml-1 min-w-[44px] text-center text-xs font-bold tabular-nums text-amber-200">{SPEED_LABEL[sp]}</span>
    </div>
  );
}
