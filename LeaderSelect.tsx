import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { useGame } from '../state/GameContext';
import { LEADERS, LEADERS_VERIFIED_ON, ROLE_LABEL } from '../data/leaders';
import { COUNTRY_BY_ID } from '../data/countries';
import { shuffleSeeded } from '../engine/rng';
import Avatar from '../components/Avatar';
import FlagView from '../components/FlagView';
import CommunityStat from '../components/CommunityStat';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function LeaderSelect() {
  const nav = useNavigate();
  const { settings, updateSettings, selectedLeaderId, setSelectedLeaderId, hasSave, showToast } = useGame();
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const base = settings.sortOrder === 'alpha'
      ? [...LEADERS].sort((a, b) => COUNTRY_BY_ID[a.countryId].name.localeCompare(COUNTRY_BY_ID[b.countryId].name, 'fr') || a.name.localeCompare(b.name, 'fr'))
      : shuffleSeeded(LEADERS, settings.shuffleSeed);
    const nq = norm(q.trim());
    return nq ? base.filter((l) => norm(l.name).includes(nq) || norm(COUNTRY_BY_ID[l.countryId].name).includes(nq)) : base;
  }, [settings.sortOrder, settings.shuffleSeed, q]);

  const selected = LEADERS.find((l) => l.id === selectedLeaderId);

  return (
    <div className="app-bg flex min-h-[100dvh] flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-4 pt-4">
        <div className="flex items-center gap-3">
          <button className="btn-ghost !px-3" onClick={() => nav('/')} aria-label="Retour"><ArrowLeft size={18} /></button>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold leading-tight">Choisissez votre dirigeant</h1>
            <p className="text-[12px] text-slate-300">Dirigeants en fonction — vérifiés le {LEADERS_VERIFIED_ON}. Toutes les cartes sont équivalentes.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[180px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un pays ou un nom" className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/10 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300/60" />
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1 text-xs font-semibold">
            <button className={`rounded-lg px-3 py-2.5 ${settings.sortOrder === 'alpha' ? 'bg-white/15' : 'text-slate-300'}`} onClick={() => updateSettings({ sortOrder: 'alpha' })}>A → Z</button>
            <button className={`rounded-lg px-3 py-2.5 ${settings.sortOrder === 'shuffled' ? 'bg-white/15' : 'text-slate-300'}`} onClick={() => updateSettings({ sortOrder: 'shuffled', shuffleSeed: Math.floor(Math.random() * 1e9) })}>Mélangé</button>
          </div>
        </div>
        {hasSave && <p className="mt-2 text-[12px] text-amber-200/90">Une partie sauvegardée existe : en démarrer une nouvelle la remplacera.</p>}
      </div>

      {/* Mobile : défilement horizontal sur 2 rangées. Ordinateur : grille. Toutes les cartes ont la même taille. */}
      <div className="mx-auto mt-3 w-full max-w-[1400px] flex-1 px-4 pb-28">
        {list.length === 0 && <p className="py-10 text-center text-slate-300">Aucun résultat.</p>}
        <div className="scroll-x -mx-4 grid snap-x snap-proximity auto-cols-[10.75rem] grid-flow-col grid-rows-2 gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:auto-cols-auto md:grid-flow-row md:grid-cols-3 md:grid-rows-none md:overflow-visible md:px-0 lg:grid-cols-4 xl:grid-cols-6">
          {list.map((l) => {
            const c = COUNTRY_BY_ID[l.countryId];
            const isSel = l.id === selectedLeaderId;
            return (
              <button
                key={l.id}
                onClick={() => setSelectedLeaderId(l.id)}
                aria-pressed={isSel}
                className={`panel flex h-[17.5rem] snap-start flex-col items-center gap-1.5 p-3 text-center transition ${isSel ? 'ring-2 ring-amber-300' : 'hover:bg-white/5'}`}
                style={{ borderTop: `3px solid ${c.colors[0]}` }}
              >
                <Avatar name={l.name} countryId={l.countryId} portrait={l.portrait} size={64} />
                <div className="line-clamp-2 min-h-[2.4rem] text-[14px] font-bold leading-tight">{l.name}</div>
                <div className="flex items-center gap-1.5 text-[12px] text-sky-100/90">
                  <FlagView flagId={c.id} className="h-3.5 w-5" /> {c.name}
                </div>
                <div className="line-clamp-3 text-[11px] leading-snug text-slate-300">{l.title}</div>
                <span className="chip mt-auto bg-white/10 text-sky-100 ring-1 ring-white/10">{ROLE_LABEL[l.role]}</span>
                <CommunityStat leaderId={l.id} />
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-400 md:hidden">Faites défiler horizontalement pour voir tous les dirigeants →</p>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0a1433]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3">
          <div className="min-w-0 flex-1 text-sm">
            {selected ? (
              <>
                <div className="truncate font-bold">{selected.name}</div>
                <div className="truncate text-[12px] text-slate-300">{COUNTRY_BY_ID[selected.countryId].name} · {ROLE_LABEL[selected.role]}</div>
                {selected.roleNote && <div className="truncate text-[11px] text-amber-200/80">{selected.roleNote}</div>}
              </>
            ) : (
              <span className="text-slate-300">Touchez une carte pour sélectionner un dirigeant.</span>
            )}
          </div>
          <button className="btn-gold" aria-disabled={!selected} onClick={() => (selected ? nav('/briefing') : showToast('Touchez d’abord une carte pour choisir un dirigeant'))}>Briefing <ArrowRight size={17} /></button>
        </div>
      </div>
    </div>
  );
}
