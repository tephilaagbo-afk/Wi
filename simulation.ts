import type {
  ActionDef, DecisionOption, Deltas, GameState, IndicatorKey, LastResult, SituationDef, SituationInstance, Stance,
} from '../types';
import { COUNTRY_BY_ID } from '../data/countries';
import { LEADER_BY_ID } from '../data/leaders';
import { allyAndRival, startRelationsFor } from '../data/relations';
import { SITUATIONS, SITUATION_BY_ID } from '../data/situations';
import { CRISIS_DEMO, stage1Options, stage2Options } from '../data/crisis';
import { INDICATORS } from '../data/indicators';
import { applyEffect, clampKey, fill, flatten, newId, roll } from './effects';

export const START_DATE = Date.UTC(2026, 11, 7);
export const CRISIS_OPEN_DAY = 12;
export const SPEED_MS = [0, 1100, 550, 230];
export const SPEED_LABEL = ['Pause', '×1', '×2', '×4'];

export function dayToDate(day: number): Date {
  return new Date(START_DATE + day * 86400000);
}
export function formatDate(day: number): string {
  return dayToDate(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
export function formatShort(day: number): string {
  return dayToDate(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function createGame(leaderId: string): GameState {
  const leader = LEADER_BY_ID[leaderId];
  const country = COUNTRY_BY_ID[leader.countryId];
  const seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
  const relations = startRelationsFor(country.id);
  const { ally, rival } = allyAndRival(relations);
  const ind = { ...country.profile };
  return {
    version: 1,
    startedAt: new Date().toISOString(),
    seed,
    rng: seed,
    nextId: 1,
    leaderId,
    countryId: country.id,
    allyId: ally,
    rivalId: rival,
    day: 0,
    speed: 0,
    indicators: ind,
    startIndicators: { ...ind },
    history: [{ day: 0, ind: { ...ind } }],
    relations,
    startRelations: { ...relations },
    pending: [],
    resolved: [],
    cooldowns: {},
    actionReady: {},
    delayed: [],
    crisis: null,
    log: [{ id: 'l0', day: 0, kind: 'system', title: 'Début du mandat simulé', text: `Vous prenez la tête de ${country.name} dans un monde alternatif. Les événements réels ne sont pas modifiés.` }],
    decisions: [],
    eventsSeen: [],
    lastEventDay: 0,
    lastSituationDay: -10,
    alerts: [],
    lastResult: null,
  };
}

// ───────────── Aides ─────────────
export function urgentCount(s: GameState): number {
  const sit = s.pending.filter((p) => p.status === 'pending').length;
  const cr = s.crisis && (s.crisis.status === 'pending1' || s.crisis.status === 'pending2') ? 1 : 0;
  return sit + cr;
}
export function maxSpeed(s: GameState): 1 | 3 {
  return urgentCount(s) > 0 ? 1 : 3;
}

function pushAlert(s: GameState, kind: 'situation' | 'crisis' | 'info', refId: string, title: string) {
  s.alerts.unshift({ id: newId(s, 'al'), kind, refId, title, day: s.day, seen: false });
  if (s.alerts.length > 40) s.alerts.length = 40;
}
function pushLog(s: GameState, e: Omit<GameState['log'][number], 'id' | 'day'>) {
  s.log.unshift({ id: newId(s, 'lg'), day: s.day, ...e });
  if (s.log.length > 250) s.log.length = 250;
}

export function getDef(inst: SituationInstance): SituationDef {
  return SITUATION_BY_ID[inst.defId];
}

export function crisisOptions(s: GameState): DecisionOption[] {
  if (!s.crisis) return [];
  const c = COUNTRY_BY_ID[s.countryId];
  if (s.crisis.status === 'pending1') return stage1Options(c.posture, c.energyExporter);
  if (s.crisis.status === 'pending2') return stage2Options(s.crisis.stance ?? 'cautious');
  return [];
}

// ───────────── Décisions ─────────────
export function commitOption(
  s: GameState, option: DecisionOption, title: string, source: 'situation' | 'crisis' | 'action',
): LastResult {
  const applied = applyEffect(s, option.immediate);
  const delayedNotes: string[] = [];
  for (const d of option.delayed ?? []) {
    s.delayed.push({ id: newId(s, 'dl'), dueDay: s.day + d.afterDays, effect: d.effect, label: d.label });
    delayedNotes.push(`Dans environ ${d.afterDays} jours : ${d.label}.`);
  }
  let gambleTriggered = false;
  let gambleApplied;
  let gambleText;
  if (option.gamble) {
    if (roll(s) < option.gamble.chance) {
      gambleTriggered = true;
      gambleText = option.gamble.text;
      gambleApplied = applyEffect(s, option.gamble.effect);
    } else {
      gambleText = 'Le risque identifié ne s’est pas matérialisé.';
    }
  }
  const label = fill(option.label, s);
  s.decisions.unshift({ day: s.day, source, title: fill(title, s), choice: label });
  pushLog(s, {
    kind: source === 'crisis' ? 'crisis' : 'decision', title: `${fill(title, s)} — ${label}`,
    text: gambleTriggered ? `Imprévu : ${gambleText}` : undefined,
    effects: flatten(applied).concat(gambleApplied ? flatten(gambleApplied) : []),
  });
  return { title: label, subtitle: fill(title, s), applied, delayedNotes, gambleText, gambleTriggered, gambleApplied };
}

export function actionAsOption(a: ActionDef): DecisionOption {
  const deltas: Deltas = { ...(a.effect.deltas ?? {}) };
  deltas.budget = (deltas.budget ?? 0) - a.cost;
  return {
    id: a.id, label: a.name, summary: a.desc, costs: `Coût : ${a.cost} pts de budget`, risks: a.risk, diplomatic: '', economic: '', domestic: '',
    immediate: { deltas, relations: a.effect.relations }, delayed: a.delayed, gamble: a.gamble,
  };
}

// ───────────── Situations ─────────────
function everSeen(s: GameState, defId: string): boolean {
  return s.pending.some((p) => p.defId === defId) || s.resolved.some((p) => p.defId === defId);
}

function openSituation(s: GameState, def: SituationDef) {
  const inst: SituationInstance = { uid: newId(s, 'sit'), defId: def.id, openedDay: s.day, status: 'pending' };
  s.pending.push(inst);
  s.lastSituationDay = s.day;
  pushAlert(s, 'situation', inst.uid, def.title);
  pushLog(s, { kind: 'situation', title: `Nouvelle situation : ${def.title}` });
  s.speed = Math.min(s.speed, def.severity >= 3 ? 0 : 1) as GameState['speed'];
}

function maybeOpenSituation(s: GameState) {
  const active = s.pending.filter((p) => p.status === 'pending').length;
  if (active >= 3) return;
  const forced = SITUATIONS.find((d) => d.forcedDay !== undefined && s.day >= d.forcedDay && !everSeen(s, d.id));
  if (forced) return openSituation(s, forced);
  if (s.day - s.lastSituationDay < 3) return;
  const candidates = SITUATIONS.filter(
    (d) => d.kind === 'indicator' && d.trigger && !s.pending.some((p) => p.defId === d.id) && (s.cooldowns[d.id] ?? 0) <= s.day && d.trigger(s),
  ).sort((a, b) => b.severity - a.severity);
  if (candidates.length) return openSituation(s, candidates[0]);
  // événements simulés
  if (s.day >= 8 && s.day - s.lastEventDay >= 25 && roll(s) < 0.035) {
    let pool = SITUATIONS.filter((d) => d.kind === 'event' && d.eventWeight && !s.eventsSeen.includes(d.id));
    if (!pool.length) {
      s.eventsSeen = [];
      pool = SITUATIONS.filter((d) => d.kind === 'event' && d.eventWeight);
    }
    const def = pool[Math.floor(roll(s) * pool.length)];
    if (def) {
      s.eventsSeen.push(def.id);
      s.lastEventDay = s.day;
      openSituation(s, def);
    }
  }
}

function wakeWaiting(s: GameState) {
  for (const p of s.pending) {
    if (p.status !== 'waiting' || (p.waitUntil ?? 0) > s.day) continue;
    const def = getDef(p);
    if (roll(s) < 0.3) {
      p.status = 'resolved';
      p.resolvedDay = s.day;
      p.choice = 'Résolue d’elle-même';
      s.cooldowns[def.id] = s.day + def.cooldownDays;
      pushLog(s, { kind: 'situation', title: `${def.title} : la situation s’est apaisée d’elle-même` });
      pushAlert(s, 'info', p.uid, `${def.title} : situation apaisée`);
    } else {
      p.status = 'pending';
      p.waited = true;
      const applied = applyEffect(s, def.ignoreEffect, 0.5);
      pushLog(s, { kind: 'situation', title: `${def.title} : l’attente a un coût`, effects: flatten(applied) });
      pushAlert(s, 'situation', p.uid, `${def.title} : nouvelles informations`);
      s.speed = Math.min(s.speed, 1) as GameState['speed'];
    }
  }
  const done = s.pending.filter((p) => p.status === 'resolved');
  if (done.length) {
    s.resolved.push(...done);
    s.pending = s.pending.filter((p) => p.status !== 'resolved');
  }
}

// ───────────── Crise ─────────────
function crisisStep(s: GameState) {
  if (!s.crisis && s.day >= CRISIS_OPEN_DAY) {
    s.crisis = { defId: CRISIS_DEMO.id, status: 'pending1', openedDay: s.day };
    pushAlert(s, 'crisis', CRISIS_DEMO.id, `Crise : ${CRISIS_DEMO.title} (scénario fictif)`);
    pushLog(s, { kind: 'crisis', title: `Dossier de crise ouvert : ${CRISIS_DEMO.title} (scénario fictif)` });
    s.speed = 0;
  } else if (s.crisis?.status === 'waiting2' && s.day >= (s.crisis.stage1Day ?? 0) + 15) {
    s.crisis.status = 'pending2';
    pushAlert(s, 'crisis', CRISIS_DEMO.id, `Crise d’Aldara : nouvelle phase`);
    pushLog(s, { kind: 'crisis', title: 'Crise d’Aldara : la situation évolue, nouvelle décision attendue' });
    s.speed = 0;
  }
}

export function decideCrisis(s: GameState, optionId: string): LastResult | null {
  const c = s.crisis;
  if (!c) return null;
  const opt = crisisOptions(s).find((o) => o.id === optionId);
  if (!opt) return null;
  if (c.status === 'pending1') {
    const res = commitOption(s, opt, `${CRISIS_DEMO.title} — phase 1`, 'crisis');
    c.stage1Choice = opt.id;
    c.stage1Day = s.day;
    c.stance = (opt.stance ?? 'cautious') as Stance;
    c.status = 'waiting2';
    res.extra = 'Une nouvelle phase de la crise s’ouvrira dans environ 15 jours. Les réactions des autres pays sont visibles dans les relations.';
    markAlertsSeen(s, CRISIS_DEMO.id);
    return res;
  }
  if (c.status === 'pending2') {
    const res = commitOption(s, opt, `${CRISIS_DEMO.title} — phase 2`, 'crisis');
    c.stage2Choice = opt.id;
    c.status = 'resolved';
    const ra = s.relations.aldara ?? 0;
    const r = roll(s);
    let label: string;
    let text: string;
    if (ra >= 15 || (c.stance === 'diplomatic' && r > 0.4)) {
      label = 'Désescalade';
      text = 'Les passages reprennent progressivement. La junte garde le pouvoir, mais accepte un cadre de circulation.';
      applyEffect(s, { deltas: { economy: 1, influence: 1, inflation: -0.2 } });
    } else if (ra <= -15) {
      label = 'Tension durable';
      text = 'Le blocage persiste de façon intermittente. Les coûts d’assurance restent élevés et les positions se durcissent.';
      applyEffect(s, { deltas: { inflation: 0.3, security: -0.5 } });
    } else {
      label = 'Situation stabilisée';
      text = 'La crise s’apaise sans solution définitive : un équilibre fragile s’installe.';
    }
    c.outcome = { label, text };
    res.extra = `Issue (simulée) : ${label}. ${text}`;
    pushLog(s, { kind: 'crisis', title: `Crise d’Aldara — issue : ${label}`, text });
    markAlertsSeen(s, CRISIS_DEMO.id);
    return res;
  }
  return null;
}

export function markAlertsSeen(s: GameState, refId: string) {
  s.alerts.forEach((a) => {
    if (a.refId === refId) a.seen = true;
  });
}

// ───────────── Dynamique quotidienne ─────────────
function dynamics(s: GameState) {
  const i = s.indicators;
  const st = s.startIndicators;
  const n = () => (roll(s) - 0.5) * 2;
  const rev = (k: IndicatorKey, r: number) => (st[k] - i[k]) * r;
  const d: Deltas = {
    popularity: (i.economy - st.economy) * 0.0012 - (i.inflation - st.inflation) * 0.0035 - (i.costOfLiving - st.costOfLiving) * 0.0012 + (i.stability - st.stability) * 0.0008 + (i.parliament - st.parliament) * 0.0004 + rev('popularity', 0.0015) - 0.002 + n() * 0.07,
    economy: (i.stability - st.stability) * 0.0008 + (i.trade - st.trade) * 0.0006 - (i.inflation - st.inflation) * 0.002 + (i.budget < 20 ? -0.02 : 0) + rev('economy', 0.0008) + n() * 0.06,
    inflation: rev('inflation', 0.004) + (i.energy < 30 ? 0.004 : 0) + (i.costOfLiving - st.costOfLiving) * 0.0003 + n() * 0.03,
    budget: (i.economy - st.economy) * 0.003 - (i.debt - st.debt) * 0.001 + rev('budget', 0.0016) + n() * 0.04 - 0.003,
    debt: (i.budget < 25 ? 0.01 : 0) - (i.budget > 60 ? 0.005 : 0) + rev('debt', 0.0003),
    stability: (i.popularity - st.popularity) * 0.0007 + (i.parliament - st.parliament) * 0.0004 - (i.inflation - st.inflation) * 0.001 + rev('stability', 0.0012) + n() * 0.05,
    parliament: (i.popularity - st.popularity) * 0.0008 + rev('parliament', 0.0012) + n() * 0.05,
    opinion: (i.popularity - i.opinion) * 0.02,
    security: (i.military - st.military) * 0.0004 + rev('security', 0.0012) + n() * 0.05,
    military: -0.002 + rev('military', 0.0006),
    energy: rev('energy', 0.001) + n() * 0.04,
    costOfLiving: (i.inflation - st.inflation) * 0.003 - (i.economy - st.economy) * 0.0005 + rev('costOfLiving', 0.0012),
    trade: rev('trade', 0.001) + (i.influence - st.influence) * 0.0003 + n() * 0.04,
    influence: rev('influence', 0.0008) + (i.economy - st.economy) * 0.0004 + n() * 0.03,
  };
  for (const k of Object.keys(d) as IndicatorKey[]) i[k] = clampKey(k, i[k] + (d[k] as number));
  for (const id of Object.keys(s.relations)) {
    const base = s.startRelations[id] ?? 0;
    s.relations[id] += (base - s.relations[id]) * 0.004;
  }
}

export function tick(prev: GameState): GameState {
  const s = structuredClone(prev) as GameState;
  s.day += 1;
  const due = s.delayed.filter((d) => d.dueDay <= s.day);
  if (due.length) {
    s.delayed = s.delayed.filter((d) => d.dueDay > s.day);
    for (const d of due) {
      const applied = applyEffect(s, d.effect);
      pushLog(s, { kind: 'delayed', title: d.label, effects: flatten(applied) });
    }
  }
  dynamics(s);
  if (s.day % 3 === 0) {
    s.history.push({ day: s.day, ind: { ...s.indicators } });
    if (s.history.length > 200) s.history.shift();
  }
  wakeWaiting(s);
  maybeOpenSituation(s);
  crisisStep(s);
  if (urgentCount(s) > 0 && s.speed > 1) s.speed = 1;
  return s;
}

export function indicatorLabel(k: IndicatorKey): string {
  return INDICATORS[k].label;
}
