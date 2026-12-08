import { useMemo, useState } from 'react';
import { AlertOctagon, Hourglass, ListChecks, Users2 } from 'lucide-react';
import { useGame } from '../state/GameContext';
import { useUI } from '../state/UIContext';
import Sheet from './Sheet';
import OptionCard from './OptionCard';
import AdvisorOpinions from './AdvisorOpinions';
import FlagView from './FlagView';
import { SITUATION_BY_ID } from '../data/situations';
import { CRISIS_DEMO } from '../data/crisis';
import { COUNTRY_BY_ID } from '../data/countries';
import { LEADERS } from '../data/leaders';
import { adviseAll } from '../engine/advisors';
import { fill } from '../engine/effects';
import { crisisOptions, formatDate } from '../engine/simulation';
import type { DecisionOption } from '../types';

type Tab = 'dossier' | 'options' | 'advisors';

export default function DossierSheet() {
  const { dossier, closeDossier } = useUI();
  if (!dossier) return null;
  return <Inner key={dossier.kind === 'situation' ? dossier.uid : 'crisis'} />;
}

function Inner() {
  const { state, dispatch, showToast } = useGame();
  const { dossier, closeDossier } = useUI();
  const [tab, setTab] = useState<Tab>('dossier');
  const [sel, setSel] = useState<string | null>(null);

  const ctx = useMemo(() => {
    if (!state || !dossier) return null;
    if (dossier.kind === 'situation') {
      const inst = state.pending.find((p) => p.uid === dossier.uid) ?? state.resolved.find((p) => p.uid === dossier.uid);
      if (!inst) return null;
      const def = SITUATION_BY_ID[inst.defId];
      return { kind: 'situation' as const, inst, def, options: def.options, actionable: inst.status === 'pending', id: inst.uid };
    }
    if (!state.crisis) return null;
    const actionable = state.crisis.status === 'pending1' || state.crisis.status === 'pending2';
    return { kind: 'crisis' as const, crisis: state.crisis, options: actionable ? crisisOptions(state) : ([] as DecisionOption[]), actionable, id: `crisis-${state.crisis.status}` };
  }, [state, dossier]);

  if (!state || !dossier || !ctx) return null;
  const opinions = ctx.options.length ? adviseAll(state, ctx.options, ctx.id) : [];

  const confirm = () => {
    if (!sel) { showToast('Touchez une option pour la sélectionner'); return; }
    if (ctx.kind === 'situation') dispatch({ type: 'DECIDE_SITUATION', uid: ctx.inst.uid, optionId: sel });
    else dispatch({ type: 'DECIDE_CRISIS', optionId: sel });
    closeDossier();
  };

  const involved = [state.countryId, state.allyId, state.rivalId];
  const leaderOf = (cid: string) => LEADERS.find((l) => l.countryId === cid);

  const title =
    ctx.kind === 'situation' ? (
      <div><div className="label">Situation gouvernementale · gravité {ctx.def.severity}/3{ctx.def.kind === 'event' ? ' · événement simulé' : ''}</div><div>{ctx.def.title}</div></div>
    ) : (
      <div><div className="label flex items-center gap-1.5 text-amber-300"><AlertOctagon size={13} /> Scénario fictif de démonstration</div><div>{CRISIS_DEMO.title}</div></div>
    );

  const footer = !ctx.actionable ? (
    <button className="btn-ghost w-full" onClick={closeDossier}>Fermer</button>
  ) : tab === 'dossier' ? (
    <div className="grid gap-2">
      <button className="btn-gold w-full" onClick={() => setTab('options')}><ListChecks size={17} /> Voir les options de décision</button>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost" onClick={() => setTab('advisors')}><Users2 size={17} /> Consulter les conseillers</button>
        {ctx.kind === 'situation' ? (
          <button className="btn-ghost" onClick={() => { dispatch({ type: 'WAIT_SITUATION', uid: ctx.inst.uid }); closeDossier(); }}><Hourglass size={17} /> Attendre</button>
        ) : (
          <button className="btn-ghost" onClick={closeDossier}>Plus tard</button>
        )}
      </div>
      {ctx.kind === 'situation' && (
        <button className="btn-danger w-full" onClick={() => { dispatch({ type: 'DECIDE_SITUATION', uid: ctx.inst.uid, optionId: '__ignore' }); closeDossier(); }}>
          Ignorer la situation
        </button>
      )}
    </div>
  ) : tab === 'options' ? (
    <div className="grid grid-cols-[1fr_auto] gap-2">
      <button className="btn-gold" aria-disabled={!sel} onClick={confirm}>{sel ? 'Confirmer la décision' : 'Choisissez une option'}</button>
      <button className="btn-ghost" onClick={() => setTab('advisors')}><Users2 size={17} /> Conseil</button>
    </div>
  ) : (
    <button className="btn-gold w-full" onClick={() => setTab('options')}>Retour aux options</button>
  );

  return (
    <Sheet open onClose={closeDossier} title={title} footer={footer} wide>
      {ctx.actionable && (
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1 text-[12px] font-semibold">
          {(['dossier', 'options', 'advisors'] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-lg py-2 ${tab === t ? 'bg-white/15 text-white' : 'text-slate-300'}`}>
              {t === 'dossier' ? 'Dossier' : t === 'options' ? `Options (${ctx.options.length})` : 'Conseillers'}
            </button>
          ))}
        </div>
      )}

      {tab === 'dossier' || !ctx.actionable ? (
        ctx.kind === 'situation' ? (
          <div className="space-y-3">
            <p className="text-[15px] leading-relaxed">{fill(ctx.def.briefing, state)}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-sky-100/85">{ctx.def.details.map((d) => <li key={d}>{fill(d, state)}</li>)}</ul>
            {ctx.inst.waited && <p className="rounded-lg bg-amber-400/10 p-2 text-sm text-amber-100">Vous avez attendu : de nouvelles informations confirment que la situation reste d’actualité (et son coût a augmenté).</p>}
            {ctx.inst.status === 'waiting' && <p className="rounded-lg bg-white/5 p-2 text-sm">Dossier en attente de nouvelles informations (jusqu’au jour {ctx.inst.waitUntil}).</p>}
            {ctx.inst.status === 'resolved' && <p className="rounded-lg bg-white/5 p-2 text-sm">Traitée le {formatDate(ctx.inst.resolvedDay ?? 0)} — décision : <b>{ctx.inst.choice}</b>.</p>}
            <p className="text-[11px] text-slate-400">Hypothèses de simulation : ces situations ne décrivent pas des événements réels.</p>
          </div>
        ) : (
          <CrisisFile involved={involved} leaderOf={leaderOf} />
        )
      ) : tab === 'options' ? (
        <div className="space-y-2.5">
          {ctx.kind === 'crisis' && <p className="text-sm text-sky-100/85">{state.crisis?.status === 'pending2' ? CRISIS_DEMO.stage2Briefing[state.crisis.stance ?? 'cautious'] : CRISIS_DEMO.stage1Briefing}</p>}
          {ctx.options.map((o) => <OptionCard key={o.id} option={o} selected={sel === o.id} onSelect={() => setSel(o.id)} />)}
          <p className="text-[11px] text-slate-400">Les flèches indiquent des tendances approximatives. Les valeurs exactes ne sont connues qu’après la décision.</p>
        </div>
      ) : (
        <AdvisorOpinions opinions={opinions} />
      )}
    </Sheet>
  );

  function CrisisFile({ involved, leaderOf }: { involved: string[]; leaderOf: (id: string) => ReturnType<typeof LEADERS.find> }) {
    const c = state!.crisis!;
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-amber-400/10 p-2.5 text-[13px] text-amber-100 ring-1 ring-amber-300/30">
          <b>Scénario fictif de démonstration.</b> Ce dossier n’est pas un événement réel : aucun fait réel n’est affirmé. {CRISIS_DEMO.dateLabel}.
        </div>
        <section>
          <h3 className="label mb-1">Résumé</h3>
          <p className="text-[15px] leading-relaxed">{CRISIS_DEMO.summary}</p>
          {c.status === 'waiting2' && <p className="mt-2 rounded-lg bg-white/5 p-2 text-sm">Phase 1 traitée (jour {c.stage1Day}). Nouvelle phase attendue vers le jour {(c.stage1Day ?? 0) + 15}.</p>}
          {c.status === 'resolved' && c.outcome && <p className="mt-2 rounded-lg bg-emerald-400/10 p-2 text-sm text-emerald-100"><b>Issue simulée : {c.outcome.label}.</b> {c.outcome.text}</p>}
        </section>
        <section>
          <h3 className="label mb-1.5">Pays et dirigeants concernés</h3>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <div className="rounded-lg bg-white/5 p-2 text-sm"><b>Aldara (État fictif)</b><div className="text-[12px] text-slate-300">Junte fictive</div></div>
            {involved.map((id) => {
              const co = COUNTRY_BY_ID[id];
              const l = leaderOf(id);
              return (
                <div key={id} className="flex items-center gap-2 rounded-lg bg-white/5 p-2 text-sm">
                  <FlagView flagId={id} className="h-6 w-9" />
                  <div><b>{co.name}</b>{id === state!.countryId ? ' (vous)' : ''}<div className="text-[12px] text-slate-300">{l ? l.name : '—'}</div></div>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h3 className="label mb-1.5">Intérêts des acteurs</h3>
          <ul className="space-y-1 text-sm">{CRISIS_DEMO.actors.map((a) => <li key={a.name}><b>{a.name}</b> — {a.interests}</li>)}</ul>
        </section>
        <section className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg bg-white/5 p-2.5 text-sm"><h3 className="label mb-1"><span className="badge-real">RÉEL</span> Faits vérifiés</h3>Aucun : scénario fictif. {CRISIS_DEMO.realFacts.length === 0 && 'La structure du jeu prévoit des champs source et date pour de futures crises réelles vérifiées.'}</div>
          <div className="rounded-lg bg-white/5 p-2.5 text-sm"><h3 className="label mb-1"><span className="badge-real">RÉEL</span> Décision réelle</h3>Sans objet pour un scénario fictif.</div>
        </section>
      </div>
    );
  }
}
