# Les fées des champs

Site vitrine de Céline Fichou, paysanne herboriste à Saint-Eloy. Pages HTML simples, sans étape de construction.

## Mettre en ligne

1. Dans un dépôt GitHub (privé de préférence), déposer à la racine tous les fichiers, sauf les trois suivants.
2. Trois fichiers vont dans un dossier. Dans GitHub : Add file > Create new file, taper le nom complet, puis coller le contenu.
   - `contact.mjs` devient `api/contact.mjs`
   - créer `api/porte.mjs` avec une seule ligne : `export { default } from '../gestion.mjs';` (`gestion.mjs` reste à la racine)
   - `facebook.yml` devient `.github/workflows/facebook.yml`
3. Dans Vercel : Add New > Project, choisir le dépôt, preset « Other », Deploy.

## La gestion (`gestion.html`)

Céline y règle les tisanes, les baumes, les hydrolats, ce qui est épuisé, les marchés, les dates, les dépôts, les textes, sa photo et le carnet. Ses photos vont dans `celine.jpg` et `img/nouvelles/`, réduites et sans position GPS. Pour les publications Facebook, cacher ou changer de rubrique se fait aussi là (plus besoin de `reglages.json`). Chaque enregistrement met à jour `donnees.json` dans ce dépôt, puis Vercel remet le site en ligne. L'historique des versions reste dans GitHub.

1. Sur GitHub : Settings > Developer settings > Fine-grained tokens > Generate new token. Accès : « Only select repositories », ce dépôt seulement. Permission : Contents, « Read and write ». Noter la date d'expiration : il faudra refaire un jeton à ce moment-là.
2. Dans Vercel > Settings > Environment Variables :
   - `GESTION_GITHUB_TOKEN` : ce jeton
   - `GESTION_CODE` : le code d'entrée, 16 caractères au moins, par exemple quatre mots sans rapport entre eux
3. Redéployer, puis ouvrir `/gestion.html` et entrer le code. L'appareil reste connecté 180 jours.

Le lien par e-mail marche en plus du code dès que `RESEND_API_KEY` et `CONTACT_TO` sont réglées (voir plus bas).

Changer le code ou le jeton déconnecte tous les appareils. **Une fois la gestion utilisée, ne plus redéposer `donnees.json` à la main** : cela effacerait les changements de Céline.

## Recevoir les questions par e-mail

1. Créer un compte sur resend.com **avec l'adresse e-mail de Céline** : tant qu'aucun nom de domaine n'est vérifié, Resend n'écrit qu'à l'adresse du compte.
2. Créer une clé d'API.
3. Dans Vercel > Settings > Environment Variables :
   - `RESEND_API_KEY` : la clé
   - `CONTACT_TO` : l'adresse de Céline
   - `CONTACT_FROM` : plus tard, une adresse du nom de domaine vérifié, par exemple `Les fées des champs <site@domaine.fr>`
4. Redéployer, puis envoyer une question d'essai.

L'adresse de Céline n'apparaît ni dans les pages ni dans ce dépôt.

## Publications Facebook automatiques

Chaque heure, `.github/workflows/facebook.yml` lit la page, copie textes et photos dans `actus.json` et `img/actus/`, et Vercel remet le site en ligne s'il y a du nouveau. La première fois, tout l'historique est importé.

1. Sur developers.facebook.com, créer une application et donner un rôle à Céline.
2. Céline autorise `pages_show_list` et `pages_read_engagement`, puis on récupère le token **longue durée** de sa page.
3. Dans GitHub > Settings > Secrets and variables > Actions :
   - `FB_PAGE_ID` : le numéro de la page
   - `FB_PAGE_TOKEN` : le token de la page
4. Onglet Actions > « Nouvelles Facebook » > Run workflow, pour lancer le premier import.

Sans ces deux secrets, le script ne fait rien et ne signale pas d'erreur. Si Facebook coupe l'accès, l'action échoue et GitHub prévient par e-mail (selon vos réglages de notification).

Pour corriger une publication, créer un fichier `reglages.json` avec son `id` (visible dans `actus.json`) :

```json
{
  "masquer": ["123_456"],
  "rubriques": { "123_789": "Rendez-vous" }
}
```

Rubriques possibles : `Au jardin`, `Rendez-vous`, `De retour en sachet`.

## Référencement

Chaque page contient ses données structurées (schema.org), son adresse canonique et son aperçu de partage (`og.jpg`). Le carnet ajoute les siennes à partir de `actus.json`. Tant que la ligne `noindex` est là, rien de tout cela n'apparaît dans Google.

Si le site change d'adresse, remplacer `https://les-fees-des-champs.vercel.app/` partout dans les 6 pages, `sitemap.xml` et `robots.txt`.

## À compléter avant l'ouverture

- [ ] Photo de Céline : à déposer dans la gestion, « Textes et photos ». Le cadre reste masqué tant qu'elle manque.
- [ ] `plantes.html` : liste de 2017 à mettre à jour (tisanes dans la gestion, plantes simples dans le fichier), puis retirer la mention entre crochets.
- [ ] Logos bio : remplacer le dessin `bio` de `images.js` par les fichiers officiels et `[FR-BIO-numéro]` par le vrai code, dans les 6 pages.
- [ ] Vérifier les dépôts, dans la gestion.
- [ ] Faire relire les textes par Céline, et ajouter une page de mentions légales.
- [ ] Retirer la ligne `noindex` des 6 pages, pour que Google trouve le site.

Polices Emilys Candy et Playpen Sans : licence SIL OFL. Icône Facebook : Font Awesome Free, CC BY 4.0.
