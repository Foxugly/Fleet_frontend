# Fleet installable sur téléphone (PWA) — design court

**Intention.** Renaud veut consulter l'état de la flotte depuis son téléphone, comme une app.
Les actions (mises à jour des apps, apt sur la box) sont hors sujet : Fleet reste en lecture
seule tant que la faille IMDS (backlog #21) est ouverte.

**Approches.** A — PWA du Fleet_frontend existant (**choisie** : petit effort, même login
mot de passe + TOTP, même API, mise à jour à chaque déploiement). B — app KMP native
`Fleet_app` (écarté pour l'instant : tous les écrans à refaire, APK à installer ; utile plus
tard pour notifications/actions). C — responsive seul (inclus dans A).

**Ce qui est fait.**
- `public/manifest.webmanifest` : nom « Fleet », `display: standalone`, couleurs du thème,
  icônes 192/512 + maskable (PNG dérivés du logo Foxugly) ; balises `<link rel="manifest">`,
  `theme-color`, `apple-touch-icon` et `apple-mobile-web-app-*` dans `index.html`.
- **Pas de service worker** (mon choix) : Chrome et Safari installent sans ; on évite le
  bundle périmé en cache et tout changement de CSP. Hors ligne = page d'erreur normale.
- Écrans à 360–430 px : Vue d'ensemble, Site, Box, Inventaire (liste/édition/historique),
  login et TOTP. Tableaux larges → défilement horizontal ou cartes ; pas de débordement de
  page ; cibles tactiles ≥ 44 px ; zones sûres (`env(safe-area-inset-*)`) en plein écran.
- CSP inchangée (`default-src 'self'` couvre le manifeste) ; Optimus UI 2 / Angular 22 seulement.

**Vérifié par.** Tests unitaires (manifeste valide, balises présentes, icônes aux bonnes
dimensions) ; build prod ; contrôle à 390 px de chaque écran avec Playwright en local
(`ng serve`, API simulée) : pas de défilement horizontal de page + captures. Ruling : le
dépôt n'a pas de suite e2e en CI ; en créer une (backend simulé, navigateur en CI) dépasse ce
petit chantier — le contrôle mobile est fait en local à chaque PR, pas en CI.

**Non-objectifs.** Notifications, hors-ligne, actions, store.

**Laissé au constructeur.** Rendu exact des tableaux sur mobile, écran par écran.
