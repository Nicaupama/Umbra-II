# Umbra II — IA locale, privée, open source

Premier lancement : l'app détecte la RAM, propose le bon modèle (catalog.json) et le télécharge (reprise auto, sans compte).

## Publier les 3 installeurs (méthode simple)
1. Crée un dépôt GitHub et envoie-y tout ce dossier (y compris le dossier caché `.github`).
2. Crée une étiquette de version : `git tag v0.1.0 && git push origin v0.1.0`
3. Onglet **Actions** : attends que « build » soit vert (≈ 15-25 min).
4. Onglet **Releases** : tu y trouves `umbra-ii-setup.exe`, `umbra-ii.AppImage`, `umbra-ii.apk`.
5. Dans `telecharger.html`, remplace `TON-PSEUDO` par ton nom GitHub.

## Lancer à la main (PC)
`npm install`, mettre `llama-server` dans `bin/`, `npm start`.

## Notes
- L'APK est signé en mode « debug » : suffisant pour le partager, pas pour le Play Store.
- Si une étape échoue, ouvre-la dans Actions et copie l'erreur : les noms des fichiers llama.cpp changent parfois.
- Les liens de `catalog.json` sont à vérifier sur Hugging Face.
- Ne mets jamais de jeton Hugging Face dans l'app.

## Méthode la plus simple (Windows)
Double-clique sur `CREER-EXE.bat` (Node.js doit être installé). L’installeur apparaît dans `dist/`.

## Site de téléchargement (GitHub Pages)
Le site est dans `docs/`. Dans ton dépôt : **Settings → Pages → Source : Deploy from a branch → main → /docs → Save**.
Il sera en ligne sur `https://TON-PSEUDO.github.io/umbra-ii/` (dépôt public). Il détecte l'appareil et trouve tout seul la dernière release.

## Choix du modèle selon l'appareil
Fixe/secteur : le plus puissant. Portable, téléphone, tablette : un cran plus léger (deux pour téléphone/tablette), encore moins si la batterie est usée (< 80 %), chaude ou faible. Threads réduits, pause automatique si l'appareil chauffe ou que la batterie est presque vide. Montre ou moins de 3 Go de RAM : mode distant.
Les modèles de moins de 2B utilisent la recherche internet (Wikipédia) et ne fonctionnent pas hors ligne. Voir `catalog.json` (`tier`, `web`).
