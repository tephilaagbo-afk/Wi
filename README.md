# WORLD LEADERS — prototype de simulation géopolitique (v0.1)

Jeu solo jouable dans le navigateur : choisissez un dirigeant en fonction, gouvernez son pays dans un monde alternatif, gérez situations et crise de démonstration.
Stack : React 18 · TypeScript · Vite · Tailwind CSS · React Router (HashRouter) · Lucide · d3-geo + world-atlas (carte réelle embarquée) · localStorage.

## Lancer en local

```bash
npm install
npm run dev        # http://localhost:5173 (accessible sur le réseau local : ouvrez l'IP affichée depuis votre téléphone)
npm run build      # génère dist/
npm run preview    # teste le build
npm run typecheck  # vérification TypeScript
```
Node 18+ (20 recommandé).

## Déployer sur Render (site statique)

1. Poussez ce dossier sur GitHub.
2. Render → **New +** → **Static Site** → choisissez le dépôt.
3. Réglages :
   - **Build Command** : `npm install && npm run build` (ou `npm run build` si les dépendances sont déjà installées)
   - **Publish Directory** : `dist`
4. Aucune règle de réécriture nécessaire (routage par `#`). Le fichier `render.yaml` fournit les mêmes réglages (Blueprint).

## Structure

```
src/
  types.ts                 types communs
  data/                    DONNÉES (faciles à modifier)
    leaders.ts             dirigeants + fonctions (vérifiés le 7 déc. 2026) ← à actualiser ici
    countries.ts           pays : faits réels vs hypothèses de simulation
    relations.ts           relations de départ (fictives)
    situations.ts          situations contextuelles + événements simulés
    crisis.ts              dossier de crise (démo fictive) + options par type de pays
    advisors.ts            conseillers (fictifs)
    actions.ts             actions de gestion (coûts, délais)
    indicators.ts · flags.ts
  engine/                  LOGIQUE : simulation, effets, conseillers, reducer, rng
  save/storage.ts          sauvegarde localStorage
  state/                   contextes React (partie, interface)
  components/ · screens/   interface
```

## Choix de conception

- **Réel vs simulé** : seuls les dirigeants/fonctions et quelques faits institutionnels sont réels (badge « RÉEL »). Indicateurs, relations, crises, événements et conseillers sont fictifs (badge « SIMULATION »). Aucun flux d'actualité.
- **Équité** : toutes les cartes de dirigeants ont la même taille, ordre alphabétique ou mélangé, aucune mise en avant. Les statistiques « popularité joueurs » sont absentes par défaut ; une option les affiche en indice **fictif** étiqueté DÉMO (plage étroite).
- **Pas de quêtes** : les situations naissent de seuils d'indicateurs ou d'événements simulés ; options : décider, consulter les conseillers, ignorer, attendre.
- **Temps** : 1 tick = 1 jour simulé ; pause, ×1/×2/×4 ; vitesse plafonnée à ×1 tant qu'une décision est urgente ; pause automatique si l'onglet est masqué.
- **Crise de démo** (« Crise du détroit d'Aldara », État fictif) en 2 phases ; les options dépendent du poids du pays (superpuissance, grande puissance, régionale, émergente) et de son statut d'exportateur d'énergie. Niveau abstrait, sans détail opérationnel.
- **Conséquences** : immédiates, différées, indirectes (relations), incertaines (imprévus tirés au hasard avec graine sauvegardée).
- **Conseillers** : domaines et fiabilité différents, avis parfois divergents.
- **Multijoueur futur** : état de partie sérialisable et reducer pur (`engine/reducer.ts`) ; les crises réelles futures s'ajouteront via `CrisisDef` (`realFacts`, `realDecision`, `source`, `verifiedOn`).

## Mettre à jour les dirigeants / ajouter des portraits

Éditez `src/data/leaders.ts` (date de vérification : `LEADERS_VERIFIED_ON`). Aucune photo réelle n'est incluse : les portraits sont des monogrammes aux couleurs du pays. Pour une image : placez-la dans `public/portraits/` et renseignez `portrait: 'portraits/nom.jpg'`.
