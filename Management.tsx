import { useState } from 'react';
import { Briefcase, Coins, Handshake, Shield, Users, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SectionId } from '../types';
import { useGame } from '../state/GameContext';
import { ACTIONS, SECTIONS } from '../data/actions';
import { SECTION_KEYS } from '../data/indicators';
import { COUNTRIES, countryName } from '../data/countries';
import IndicatorCard from '../components/IndicatorCard';
import { fill } from '../engine/effects';

const ICON: Record<SectionId, LucideIcon> = { economy: Coins, diplomacy: Handshake, energy: Zap, defense: Shield, domestic: Users };

function RelationRow({ id, v, start }: { id: string; v: number; start: number }) {
  const pct = ((v + 100) / 200) * 100;
  const d = v - start;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-28 shrink-0 truncate">{countryName(id)}</span>
      <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: v >= 0 ? 'linear-gradient(90deg,#0ea5a4,#34d399)' : 'linear-gradient(90deg,#f43f5e,#fb923c)' }} />
      </div>
      <span className="w-9 text-right tabular-nums font-semibold">{Math.round(v)}</span>
      <span className={`w-9 text-right text-[11px] tabular-nums ${Math.abs(d) < 0.5 ? 'text-slate-500' : d > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{Math.abs(d) < 0.5 ? '' : `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))}`}</span>
    </div>
  );
}

export default function Management() {
  const { state, dispatch, showToast } = useGame();
  const [section, setSection] = useState<SectionId>('economy');
  if (!state) return null;
  const Icon = ICON[section];
  const info = SECTIONS.find((s) => s.id === section)!;
  const actions = ACTIONS.filter((a) => a.section === section);
  const rels = COUNTRIES.filter((c) => c.id !== state.countryId).map((c) => c.id).sort((a, b) => state.relations[b] - state.relations[a]);

  return (
    <div>
      <div className="scroll-x -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {SECTIONS.map((s) => {
          const I = ICON[s.id];
          return (
            <button key={s.id} onClick={() => setSection(s.id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${section === s.id ? 'bg-amber-300 text-slate-900' : 'bg-white/10 text-slate-100 hover:bg-white/15'}`}>
              <I size={16} /> {s.label}
            </button>
          );
        })}
      </div>
      <div className="mb-3 flex items-center gap-2 text-sm text-sky-100/85"><Icon size={17} /> {info.blurb}</div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {SECTION_KEYS[section].map((k) => <IndicatorCard key={k} s={state} k={k} compact />)}
          </div>

          {section === 'diplomacy' && (
            <div className="panel mb-3 p-3">
              <h3 className="label mb-2">Relations bilatérales (simulées, −100 à +100)</h3>
              <div className="space-y-1.5">{rels.map((id) => <RelationRow key={id} id={id} v={state.relations[id]} start={state.startRelations[id] ?? 0} />)}</div>
              <p className="mt-2 text-[11px] text-slate-400">Alliances : relations ≥ 40 · Tensions : ≤ −40. Valeurs de départ fictives.</p>
            </div>
          )}

          <div className="mb-1 flex items-center justify-between">
            <h3 className="label">Actions disponibles</h3>
            <span className="text-[12px] text-slate-300">Budget : <b className="text-amber-200">{Math.round(state.indicators.budget)}</b></span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {actions.map((a) => {
              const ready = state.actionReady[a.id] ?? 0;
              const cd = Math.max(0, Math.ceil(ready - state.day));
              const poor = state.indicators.budget < a.cost;
              const off = cd > 0 || poor;
              return (
                <div key={a.id} className="panel flex flex-col p-3">
                  <div className="font-bold leading-snug">{fill(a.name, state)}</div>
                  <p className="mt-0.5 text-[13px] text-sky-100/85">{fill(a.desc, state)}</p>
                  <p className="mt-1 text-[12px] text-slate-300">Coût : <b className="text-amber-200">{a.cost}</b> budget · Risque : {fill(a.risk, state)}</p>
                  {a.delayed && <p className="text-[11px] text-slate-400">Effets différés prévus.</p>}
                  {a.gamble && <p className="text-[11px] text-slate-400">Issue incertaine.</p>}
                  <button className="btn-gold mt-2 w-full" aria-disabled={off} onClick={() => (off ? showToast(cd > 0 ? `Cette action sera disponible dans ${cd} jour${cd > 1 ? 's' : ''}` : 'Budget insuffisant pour cette action') : dispatch({ type: 'DO_ACTION', id: a.id }))}>
                    {cd > 0 ? `Disponible dans ${cd} j` : poor ? 'Budget insuffisant' : 'Lancer'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        <aside className="hidden lg:block">
          <div className="panel p-3 text-sm text-slate-300"><Briefcase size={16} className="mb-1" /> Chaque action a un coût (budget) et un délai de rechargement. Les conséquences — immédiates, différées, parfois incertaines — apparaissent dans « Dossiers › Journal ».</div>
        </aside>
      </div>
    </div>
  );
}
