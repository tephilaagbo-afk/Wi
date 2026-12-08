import { useMemo, useRef, useState } from 'react';
import { geoCircle, geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react';
import worldData from 'world-atlas/countries-110m.json';
import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { CRISIS_DEMO } from '../data/crisis';

// Carte réelle : frontières Natural Earth (world-atlas, 110m) projetées en SVG avec d3-geo. Embarquée au build : fonctionne hors ligne.
const W = 960;
const H = 500;

interface CountryPath {
  num: number;
  name: string;
  d: string;
}

const projection = geoNaturalEarth1().fitExtent(
  [
    [6, 6],
    [W - 6, H - 6],
  ],
  { type: 'Sphere' } as never,
);
const pathGen = geoPath(projection);

let cache: { paths: CountryPath[]; graticule: string; sphere: string } | null = null;
function getGeo() {
  if (cache) return cache;
  const topo = worldData as any;
  const feats = (feature(topo, topo.objects.countries) as any).features as any[];
  const paths: CountryPath[] = feats
    .map((f) => ({ num: Number(f.id), name: String(f.properties?.name ?? ''), d: pathGen(f) ?? '' }))
    .filter((p) => p.d);
  cache = { paths, graticule: pathGen(geoGraticule10()) ?? '', sphere: pathGen({ type: 'Sphere' } as never) ?? '' };
  return cache;
}

const BY_ISO = new Map(COUNTRIES.map((c) => [c.iso, c]));
const BY_MAPNAME = new Map(COUNTRIES.map((c) => [c.mapName, c]));

interface Props {
  countryId?: string;
  relations?: Record<string, number>;
  startRelations?: Record<string, number>;
  influence?: number;
  showCrisis?: boolean;
  /** fond décoratif : pas d'interaction, pas de légende */
  decorative?: boolean;
  className?: string;
}

export default function WorldMap({ countryId, relations, influence = 50, showCrisis = false, decorative = false, className = '' }: Props) {
  const geo = useMemo(getGeo, []);
  const me = countryId ? COUNTRY_BY_ID[countryId] : undefined;
  const [t, setT] = useState({ k: 1, x: 0, y: 0 });
  const [showRel, setShowRel] = useState(true);
  const [showZone, setShowZone] = useState(true);
  const [selected, setSelected] = useState<{ name: string; num: number } | null>(null);
  const drag = useRef<{ px: number; py: number; ox: number; oy: number; moved: boolean; id: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const clamp = (k: number, x: number, y: number) => ({
    k,
    x: Math.min(0, Math.max(W - W * k, x)),
    y: Math.min(0, Math.max(H - H * k, y)),
  });
  const zoom = (f: number) => {
    setT((p) => {
      const k = Math.min(7, Math.max(1, p.k * f));
      const cx = W / 2;
      const cy = H / 2;
      return clamp(k, cx - ((cx - p.x) * k) / p.k, cy - ((cy - p.y) * k) / p.k);
    });
  };
  const project = (lon: number, lat: number): [number, number] => (projection([lon, lat]) as [number, number]) ?? [0, 0];
  const myPt = me ? project(me.capital.lon, me.capital.lat) : null;
  const centerOnMe = () => {
    if (!myPt) return;
    const k = 2.6;
    setT(clamp(k, W / 2 - myPt[0] * k, H / 2 - myPt[1] * k));
  };

  const allies = useMemo(() => {
    if (!relations) return [] as string[];
    return Object.entries(relations).filter(([id, v]) => id !== 'aldara' && v >= 40).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => id);
  }, [relations]);
  const tensions = useMemo(() => {
    if (!relations) return [] as string[];
    return Object.entries(relations).filter(([id, v]) => id !== 'aldara' && v <= -40).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([id]) => id);
  }, [relations]);

  const arc = (id: string): string => {
    const o = COUNTRY_BY_ID[id];
    if (!o || !me) return '';
    return (
      pathGen({ type: 'LineString', coordinates: [[me.capital.lon, me.capital.lat], [o.capital.lon, o.capital.lat]] } as never) ?? ''
    );
  };
  const zonePath = useMemo(() => {
    if (!me) return '';
    const radius = 7 + influence * 0.18; // degrés
    return pathGen(geoCircle().center([me.capital.lon, me.capital.lat]).radius(radius)()) ?? '';
  }, [me, influence]);

  const fillFor = (num: number, name: string): string => {
    const c = BY_ISO.get(num) ?? BY_MAPNAME.get(name);
    if (!c) return '#1f3f86';
    if (c.id === countryId) return me?.colors[0] ?? '#3b82f6';
    if (!decorative && showRel && relations) {
      const r = relations[c.id];
      if (r !== undefined && r >= 40) return '#1b7a68';
      if (r !== undefined && r <= -40) return '#8a2f45';
    }
    return '#2a4d9b';
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (decorative) return;
    // pas de capture ici : elle redirigerait le clic vers le <svg> et empêcherait de sélectionner un pays
    drag.current = { px: e.clientX, py: e.clientY, ox: t.x, oy: t.y, moved: false, id: e.pointerId };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const sx = W / rect.width;
    const dx = (e.clientX - d.px) * sx;
    const dy = (e.clientY - d.py) * sx;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) {
      d.moved = true;
      svgRef.current.setPointerCapture?.(d.id);
    }
    if (d.moved) setT((p) => clamp(p.k, d.ox + dx, d.oy + dy));
  };
  const onPointerUp = () => {
    window.setTimeout(() => (drag.current = null), 0);
  };

  const selCountry = selected ? BY_ISO.get(selected.num) ?? BY_MAPNAME.get(selected.name) : undefined;
  const selRel = selCountry && relations ? relations[selCountry.id] : undefined;
  const relLabel = (v: number) => (v >= 40 ? 'Allié / proche' : v >= 15 ? 'Cordial' : v > -15 ? 'Neutre' : v > -40 ? 'Froid' : 'Tension');

  return (
    <div className={className}>
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0a2257]" style={decorative ? { pointerEvents: 'none' } : undefined}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full touch-pan-y select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="img"
          aria-label="Carte du monde"
        >
          <defs>
            <radialGradient id="ocean" cx="50%" cy="45%" r="75%">
              <stop offset="0" stopColor="#14378a" />
              <stop offset="1" stopColor="#091a4a" />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill="url(#ocean)" />
          <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
            <path d={geo.graticule} fill="none" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
            {geo.paths.map((p) => (
              <path
                key={p.num + p.name}
                d={p.d}
                fill={fillFor(p.num, p.name)}
                stroke="#a9c1ff"
                strokeOpacity="0.55"
                strokeWidth="0.6"
                vectorEffect="non-scaling-stroke"
                style={{ cursor: decorative ? 'default' : 'pointer', transition: 'fill .4s' }}
                onClick={() => {
                  if (decorative || drag.current?.moved) return;
                  setSelected({ name: p.name, num: p.num });
                }}
              />
            ))}
            {!decorative && showZone && me && zonePath && <path d={zonePath} fill="#60a5fa" fillOpacity="0.14" stroke="#93c5fd" strokeOpacity="0.8" strokeDasharray="4 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
            {!decorative && showRel && allies.map((id) => <path key={'a' + id} d={arc(id)} fill="none" stroke="#34d399" strokeWidth="1.6" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />)}
            {!decorative && showRel && tensions.map((id) => <path key={'t' + id} d={arc(id)} fill="none" stroke="#fb7185" strokeWidth="1.6" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />)}
            {!decorative && showCrisis && (() => {
              const [cx, cy] = project(CRISIS_DEMO.place.lon, CRISIS_DEMO.place.lat);
              return (
                <g transform={`translate(${cx} ${cy}) scale(${1 / t.k})`}>
                  <circle className="pulse-ring" r="9" fill="#f59e0b" fillOpacity="0.5" />
                  <circle r="6" fill="#f59e0b" stroke="#fff" strokeWidth="1.5" />
                  <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#1f1300">!</text>
                  <text y="-12" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fde68a" stroke="#06112e" strokeWidth="2.5" paintOrder="stroke">Zone de crise (fictive)</text>
                </g>
              );
            })()}
            {myPt && (
              <g transform={`translate(${myPt[0]} ${myPt[1]}) scale(${(decorative ? 1.1 : 1) / t.k})`}>
                <circle className="pulse-ring" r="8" fill="#fbbf24" fillOpacity="0.55" />
                <path d="M0,0 C-7,-9 -9,-13 -9,-18 A9,9 0 1 1 9,-18 C9,-13 7,-9 0,0 Z" fill="#fbbf24" stroke="#1b1200" strokeWidth="1.2" />
                <circle cy="-18" r="3.4" fill="#fff" />
              </g>
            )}
          </g>
        </svg>

        {!decorative && (
          <div className="absolute right-2 top-2 flex flex-col gap-1.5">
            <button className="btn-ghost !min-h-[40px] !w-10 !px-0 bg-black/40" onClick={() => zoom(1.5)} aria-label="Zoom avant"><Plus size={18} /></button>
            <button className="btn-ghost !min-h-[40px] !w-10 !px-0 bg-black/40" onClick={() => zoom(1 / 1.5)} aria-label="Zoom arrière"><Minus size={18} /></button>
            {myPt && <button className="btn-ghost !min-h-[40px] !w-10 !px-0 bg-black/40" onClick={centerOnMe} aria-label="Centrer sur mon pays"><Crosshair size={18} /></button>}
            <button className="btn-ghost !min-h-[40px] !w-10 !px-0 bg-black/40" onClick={() => setT({ k: 1, x: 0, y: 0 })} aria-label="Réinitialiser la vue"><RotateCcw size={16} /></button>
          </div>
        )}
      </div>

      {!decorative && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-sky-100/80">
            <span className="flex items-center gap-1.5"><span className="inline-block h-0 w-5 border-t-2 border-dashed border-emerald-400" /> Alliés (relations ≥ 40)</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-0 w-5 border-t-2 border-dotted border-rose-400" /> Tensions (≤ −40)</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full bg-amber-500 ring-2 ring-white/70" /> Crise (fictive)</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border border-dashed border-sky-300 bg-sky-400/20" /> Zone d’influence</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 rounded-t-full bg-amber-400" /> Votre pays</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className={`chip ring-1 ${showRel ? 'bg-sky-400/20 text-sky-100 ring-sky-300/40' : 'bg-white/5 text-slate-300 ring-white/10'}`} onClick={() => setShowRel((v) => !v)} aria-pressed={showRel}>
              Relations : {showRel ? 'affichées' : 'masquées'}
            </button>
            <button className={`chip ring-1 ${showZone ? 'bg-sky-400/20 text-sky-100 ring-sky-300/40' : 'bg-white/5 text-slate-300 ring-white/10'}`} onClick={() => setShowZone((v) => !v)} aria-pressed={showZone}>
              Zone d’influence : {showZone ? 'affichée' : 'masquée'}
            </button>
            <span className="text-[11px] text-slate-400">Touchez un pays · glissez pour déplacer</span>
          </div>
          {selected && (
            <div className="panel mt-2 flex items-center justify-between gap-3 p-3 text-sm fade-in">
              <div>
                <div className="font-bold">{selCountry?.name ?? selected.name}</div>
                <div className="text-xs text-slate-300">
                  {selCountry && selCountry.id === countryId
                    ? 'Votre pays'
                    : selRel !== undefined
                      ? `Relations simulées : ${Math.round(selRel)} — ${relLabel(selRel)}`
                      : 'Pays hors du prototype : pas de données de relation.'}
                </div>
              </div>
              <button className="btn-ghost !min-h-[36px] !px-3 text-xs" onClick={() => setSelected(null)}>Fermer</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
