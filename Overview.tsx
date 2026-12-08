import { useGame } from '../state/GameContext';
import { PRIMARY_KEYS } from '../data/indicators';
import IndicatorCard from '../components/IndicatorCard';
import WorldMap from '../components/WorldMap';
import SituationList from '../components/SituationList';
import { formatShort } from '../engine/simulation';
import DeltaChip from '../components/DeltaChip';

export default function Overview() {
  const { state } = useGame();
  if (!state) return null;
  const crisisVisible = !!state.crisis && state.crisis.status !== 'resolved';
  const recent = state.log.slice(0, 4);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[300px_minmax(0,1fr)_340px]">
      {/* Indicateurs : défilement horizontal sur téléphone, colonne sur ordinateur */}
      <section className="min-w-0 lg:order-1">
        <h2 className="label mb-2">Indicateurs nationaux</h2>
        <div className="scroll-x -mx-4 grid auto-cols-[10.5rem] grid-flow-col grid-rows-1 gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid-flow-row lg:grid-cols-2 lg:overflow-visible lg:px-0">
          {PRIMARY_KEYS.map((k) => <IndicatorCard key={k} s={state} k={k} />)}
        </div>
      </section>

      <section className="min-w-0 lg:order-2">
        <h2 className="label mb-2">Carte mondiale</h2>
        <WorldMap countryId={state.countryId} relations={state.relations} influence={state.indicators.influence} showCrisis={crisisVisible} />
      </section>

      <section className="min-w-0 space-y-4 lg:order-3">
        <div>
          <h2 className="label mb-2">Situations prioritaires</h2>
          <SituationList />
        </div>
        <div>
          <h2 className="label mb-2">Dernières conséquences</h2>
          <div className="space-y-2">
            {recent.map((e) => (
              <div key={e.id} className="panel p-2.5 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="font-semibold leading-snug">{e.title}</span><span className="shrink-0 text-[11px] text-slate-400">{formatShort(e.day)}</span></div>
                {e.effects && e.effects.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{e.effects.slice(0, 6).map((x, i) => <DeltaChip key={i} k={x.key} label={x.label} delta={x.delta} />)}</div>}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
