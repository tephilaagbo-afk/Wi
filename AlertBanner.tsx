import { AlertTriangle, Bell, Siren, X } from 'lucide-react';
import { useGame } from '../state/GameContext';
import { useUI } from '../state/UIContext';

/** Notification visuelle pour la dernière alerte non lue (situation, crise ou information). */
export default function AlertBanner() {
  const { state, dispatch } = useGame();
  const { openDossier } = useUI();
  if (!state) return null;
  const a = state.alerts.find((x) => !x.seen);
  if (!a) return null;
  const isCrisis = a.kind === 'crisis';
  const isInfo = a.kind === 'info';
  const Icon = isCrisis ? Siren : isInfo ? Bell : AlertTriangle;
  const tone = isCrisis
    ? 'border-red-400/60 bg-gradient-to-r from-red-600/40 to-orange-500/25'
    : isInfo
      ? 'border-sky-300/40 bg-sky-500/20'
      : 'border-amber-300/60 bg-gradient-to-r from-amber-500/35 to-orange-500/20';
  const open = () => {
    dispatch({ type: 'DISMISS_ALERT', id: a.id });
    if (a.kind === 'crisis') openDossier({ kind: 'crisis' });
    else if (a.kind === 'situation') openDossier({ kind: 'situation', uid: a.refId });
  };
  return (
    <div className={`${isInfo ? '' : 'alert-glow'} fade-in mx-auto mb-3 flex max-w-[1400px] items-center gap-3 rounded-2xl border p-3 ${tone}`} role="alert">
      <Icon className="shrink-0" size={24} />
      <div className="min-w-0 flex-1">
        <div className="label !text-white/80">{isCrisis ? 'Crise internationale' : isInfo ? 'Information' : 'Nouvelle situation'}</div>
        <div className="line-clamp-2 font-bold leading-snug">{a.title}</div>
      </div>
      {!isInfo && <button className="btn-gold !min-h-[40px]" onClick={open}>Ouvrir le dossier</button>}
      <button className="btn-ghost !min-h-[40px] !w-10 !px-0" onClick={() => dispatch({ type: 'DISMISS_ALERT', id: a.id })} aria-label="Fermer la notification">
        <X size={17} />
      </button>
    </div>
  );
}
