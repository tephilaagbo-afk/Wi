import type { Advisor, DecisionOption, Effect, GameState, IndicatorKey } from '../types';
import { ADVISORS } from '../data/advisors';
import { INDICATORS } from '../data/indicators';
import { hashString, noiseFrom } from './rng';
import { fill } from './effects';

export interface AdvisorRow {
  option: DecisionOption;
  score: number;
  verdict: 'recommande' | 'reserve' | 'deconseille';
  estimates: { key: IndicatorKey; est: number }[];
}
export interface AdvisorOpinion {
  advisor: Advisor;
  rows: AdvisorRow[];
  headline: string;
  warning?: string;
  againstLine?: string;
}

function rawScore(adv: Advisor, o: DecisionOption): number {
  let sc = 0;
  const add = (e: Effect | undefined, mult: number) => {
    if (!e) return;
    for (const [k, v] of Object.entries(e.deltas ?? {})) {
      const key = k as IndicatorKey;
      const w = adv.weights[key] ?? 0.05;
      const sign = INDICATORS[key].good === 'up' ? 1 : -1;
      sc += (mult * w * sign * (v as number)) / INDICATORS[key].scale;
    }
    for (const r of e.relations ?? []) sc += mult * adv.relWeight * r.delta;
  };
  add(o.immediate, 1);
  (o.delayed ?? []).forEach((d) => add(d.effect, 0.8));
  if (o.gamble) add(o.gamble.effect, o.gamble.chance * 0.5);
  return sc;
}

/** Les avis dépendent du domaine du conseiller ; la fiabilité ajoute du bruit stable (même partie + même dossier = mêmes avis). */
export function adviseAll(s: GameState, options: DecisionOption[], contextId: string): AdvisorOpinion[] {
  return ADVISORS.map((adv) => {
    const raw = options.map((o) => rawScore(adv, o));
    const spread = Math.max(1, Math.max(...raw) - Math.min(...raw));
    const scores = options.map((o, i) => raw[i] + noiseFrom(`${s.seed}|${adv.id}|${contextId}|${o.id}`) * (1 - adv.reliability) * spread * 1.1);
    const order = scores.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]);
    const topIdx = order[0][1];
    const lastIdx = order[order.length - 1][1];
    const topKeys = (Object.keys(adv.weights) as IndicatorKey[]).sort((a, b) => (adv.weights[b] ?? 0) - (adv.weights[a] ?? 0)).slice(0, 3);

    const rows: AdvisorRow[] = options.map((o, i) => {
      const verdict = i === topIdx ? 'recommande' : i === lastIdx && options.length >= 3 ? 'deconseille' : 'reserve';
      const estimates = topKeys
        .map((key) => {
          const t = o.immediate.deltas?.[key] ?? 0;
          if (!t) return null;
          const est = t * (1 + noiseFrom(`${s.seed}|${adv.id}|${o.id}|${key}`) * (1 - adv.reliability) * 0.8);
          return { key, est: Math.round(est * 10) / 10 };
        })
        .filter(Boolean) as { key: IndicatorKey; est: number }[];
      return { option: o, score: scores[i], verdict, estimates };
    });

    const h = hashString(`${s.seed}|${adv.id}|${contextId}`);
    const top = options[topIdx];
    const headline = fill(adv.phrases.recommend[h % adv.phrases.recommend.length].replace('{opt}', fill(top.label, s)), s);
    let warning: string | undefined;
    let worst: { key: IndicatorKey; v: number } | null = null;
    for (const [k, v] of Object.entries(top.immediate.deltas ?? {})) {
      const key = k as IndicatorKey;
      const bad = (INDICATORS[key].good === 'up' ? -(v as number) : (v as number)) / INDICATORS[key].scale;
      if (bad > 0.5 && (!worst || bad > worst.v)) worst = { key, v: bad };
    }
    if (worst) warning = adv.phrases.warn[(h >>> 3) % adv.phrases.warn.length].replace('{k}', INDICATORS[worst.key].label.toLowerCase());
    const againstLine = options.length >= 3 && lastIdx !== topIdx
      ? fill(adv.phrases.against[(h >>> 5) % adv.phrases.against.length].replace('{opt}', fill(options[lastIdx].label, s)), s)
      : undefined;
    return { advisor: adv, rows, headline, warning, againstLine };
  });
}
