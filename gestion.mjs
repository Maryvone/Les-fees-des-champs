// Lancé par api/porte.mjs, qui renvoie ici.
// Fonction Vercel : connexion de Céline, lecture et enregistrement de donnees.json dans le dépôt GitHub.
// Chaque enregistrement est un commit : Vercel remet alors le site en ligne, et l'historique reste dans GitHub.
// Variables à régler dans Vercel : GESTION_GITHUB_TOKEN et GESTION_CODE. Pour le lien par e-mail : RESEND_API_KEY et CONTACT_TO.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

const DEPOT = process.env.GESTION_DEPOT || 'maryvone/les-fees-des-champs';
const BRANCHE = process.env.GESTION_BRANCHE || 'main';
const GITHUB = process.env.GESTION_GITHUB_API || 'https://api.github.com';
const RESEND = process.env.GESTION_RESEND_API || 'https://api.resend.com';
const FICHIER = 'donnees.json';
const JOURS_SESSION = 180, MINUTES_LIEN = 15, CODE_MIN = 16;

class Erreur extends Error { constructor(statut, code) { super(code); this.statut = statut; } }

const egal = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
// Changer le code ou le jeton GitHub déconnecte tous les appareils.
const signe = (texte) => createHmac('sha256', `${process.env.GESTION_GITHUB_TOKEN}|${process.env.GESTION_CODE || ''}`).update(texte).digest('base64url');
const jeton = (type, secondes) => { const t = `${type}.${Math.floor(Date.now() / 1000) + secondes}`; return `${t}.${signe(t)}`; };
const valide = (type, j) => {
  const [t, fin, s] = String(j ?? '').split('.');
  return t === type && Boolean(s) && egal(s, signe(`${t}.${fin}`)) && Number(fin) > Date.now() / 1000;
};
const temoin = (v, duree) => `gestion=${v}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${duree}`;
const lisTemoin = (req) => /(?:^|;\s*)gestion=([^;]+)/.exec(req.headers.cookie || '')?.[1];

const PHOTO = /^(celine\.jpg|img\/(?:nouvelles|produits)\/[a-z0-9-]{1,60}\.jpg)$/, PHOTO_MAX = 3_000_000;
const CLES_TEXTES = ['intro', 'tisanes', 'baumes', 'hydrolats', 'miels', 'celine1', 'celine2', 'celine3', 'infusion', 'fetes'];
const GENRES = ['baumes', 'hydrolats'];
const RUBRIQUES = ['Au jardin', 'Rendez-vous', 'De retour en sachet'];

async function github(chemin, options = {}) {
  return fetch(`${GITHUB}/repos/${DEPOT}/contents/${chemin}`, {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(9000),
    headers: { authorization: `Bearer ${process.env.GESTION_GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'fees-des-champs', 'content-type': 'application/json' },
  });
}
async function lire() {
  const r = await github(`${FICHIER}?ref=${encodeURIComponent(BRANCHE)}`);
  if (!r.ok) { console.error(`GitHub, lecture : ${r.status}`); throw new Erreur(502, 'github'); }
  const j = await r.json();
  return { donnees: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), sha: j.sha };
}
async function enregistrer(donnees, sha, encore = true) {
  const r = await github(FICHIER, {
    method: 'PUT',
    body: JSON.stringify({ message: 'Gestion : mise à jour par Céline', branch: BRANCHE, sha, content: Buffer.from(JSON.stringify(donnees, null, 2) + '\n').toString('base64') }),
  });
  if (r.status === 409) { // autre écriture au même moment : on réessaie si donnees.json, lui, n'a pas bougé
    if (encore && (await lire()).sha === sha) return enregistrer(donnees, sha, false);
    throw new Erreur(409, 'conflit');
  }
  if (!r.ok) { console.error(`GitHub, écriture : ${r.status}`); throw new Erreur(502, 'github'); }
  return (await r.json()).content.sha;
}

async function empreinte(chemin) { // sha du fichier s'il existe déjà
  const r = await github(`${chemin}?ref=${encodeURIComponent(BRANCHE)}`);
  if (r.status === 404) return null;
  if (!r.ok) { console.error(`GitHub, lecture photo : ${r.status}`); throw new Erreur(502, 'github'); }
  return (await r.json()).sha;
}
async function deposePhoto(chemin, base64) {
  if (!PHOTO.test(chemin ?? '') || typeof base64 !== 'string') throw new Erreur(400, 'champs');
  const octets = Buffer.from(base64, 'base64');
  if (octets.length > PHOTO_MAX) throw new Erreur(413, 'photo');
  if (octets[0] !== 0xff || octets[1] !== 0xd8 || octets[2] !== 0xff) throw new Erreur(400, 'photo');
  const sha = await empreinte(chemin);
  const r = await github(chemin, { method: 'PUT', body: JSON.stringify({ message: 'Gestion : photo', branch: BRANCHE, content: octets.toString('base64'), ...(sha && { sha }) }) });
  if (!r.ok) { console.error(`GitHub, photo : ${r.status}`); throw new Erreur(r.status === 409 ? 409 : 502, 'github'); }
}
async function retirePhoto(chemin) {
  if (!PHOTO.test(chemin ?? '')) throw new Erreur(400, 'champs');
  const sha = await empreinte(chemin);
  if (!sha) return;
  const r = await github(chemin, { method: 'DELETE', body: JSON.stringify({ message: 'Gestion : photo retirée', branch: BRANCHE, sha }) });
  if (!r.ok && r.status !== 404) { console.error(`GitHub, retrait photo : ${r.status}`); throw new Erreur(502, 'github'); }
}

// Ne garde que les champs connus, avec des longueurs raisonnables.
const net = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const mot = (v, max) => net(v, max).replace(/\s+/g, ' ');
const jour = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) ? v : null);
const liste = (v, max) => { if (!Array.isArray(v) || v.length > max) throw new Erreur(400, 'champs'); return v; };
export function nettoie(d) {
  if (!d || typeof d !== 'object') throw new Erreur(400, 'champs');
  const id = (v) => { const i = mot(v, 60); if (!/^[a-z0-9-]+$/.test(i)) throw new Erreur(400, 'champs'); return i; };
  const fiche = (t) => ({
    id: id(t.id), nom: mot(t.nom, 80), dessin: /^[a-z0-9_]{1,30}$/.test(t.dessin) ? t.dessin : 'sachet', image: PHOTO.test(t.image ?? '') ? t.image : null,
    mot: net(t.mot, 300), plantes: liste(t.plantes, 20).map((p) => mot(p, 60)).filter(Boolean), precaution: mot(t.precaution, 300), epuise: t.epuise === true,
  });
  return {
    tisanes: liste(d.tisanes, 80).map(fiche).filter((t) => t.nom),
    autres: liste(d.autres ?? [], 120).map((t) => ({ ...fiche(t), genre: GENRES.includes(t.genre) ? t.genre : 'baumes' })).filter((t) => t.nom),
    produits: liste(d.produits, 20).map((p) => ({ id: id(p.id), nom: mot(p.nom, 60), dessin: /^[a-z0-9_]{1,30}$/.test(p.dessin) ? p.dessin : 'sachet', epuise: p.epuise === true })),
    marches: liste(d.marches, 20).map((m) => ({ id: id(m.id), nom: mot(m.nom, 100), absent: jour(m.absent) })).filter((m) => m.nom),
    rendezvous: liste(d.rendezvous, 40).map((r) => ({ id: id(r.id), quoi: mot(r.quoi, 140), date: jour(r.date), fin: jour(r.fin), heures: mot(r.heures, 60) })).filter((r) => r.quoi && r.date),
    depots: liste(d.depots, 60).map((x) => mot(x, 100)).filter(Boolean),
    textes: Object.fromEntries(CLES_TEXTES.filter((k) => typeof d.textes?.[k] === 'string').map((k) => [k, net(d.textes[k], 1500)])),
    nouvelles: liste(d.nouvelles ?? [], 500).map((n) => ({
      id: id(n.id), date: jour(n.date), rubrique: RUBRIQUES.includes(n.rubrique) ? n.rubrique : RUBRIQUES[0], evenement: jour(n.evenement),
      texte: net(n.texte, 3000), image: PHOTO.test(n.image ?? '') ? n.image : null, lien: null,
    })).filter((n) => n.texte && n.date),
    carnet: {
      masquer: liste(d.carnet?.masquer ?? [], 2000).map((x) => mot(x, 80)).filter(Boolean),
      rubriques: Object.fromEntries(Object.entries(d.carnet?.rubriques ?? {}).slice(0, 2000).filter(([k, v]) => /^[\w-]{1,80}$/.test(k) && RUBRIQUES.includes(v))),
    },
  };
}

async function envoieLien(req) {
  const { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  const site = `https://${VERCEL_PROJECT_PRODUCTION_URL || 'les-fees-des-champs.vercel.app'}`;
  const r = await fetch(`${RESEND}/emails`, {
    method: 'POST', signal: AbortSignal.timeout(9000),
    headers: { authorization: `Bearer ${RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: CONTACT_FROM || 'Les fées des champs <onboarding@resend.dev>', to: [CONTACT_TO], subject: 'Mon lien pour la gestion du site',
      text: `Bonjour Céline,\n\nVoici le lien pour ouvrir la gestion du site :\n${site}/gestion.html#lien=${jeton('lien', MINUTES_LIEN * 60)}\n\nIl marche pendant ${MINUTES_LIEN} minutes. Si ce message arrive par erreur, il suffit de l'ignorer.`,
    }),
  });
  if (!r.ok) { console.error(`Resend a répondu ${r.status}`); throw new Erreur(502, 'envoi'); }
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method !== 'POST') throw new Erreur(405, 'methode');
    if (!String(req.headers['content-type']).startsWith('application/json')) throw new Erreur(415, 'format');
    const origine = req.headers.origin;
    if (origine && new URL(origine).host !== req.headers.host) throw new Erreur(403, 'origine');
    const { GESTION_GITHUB_TOKEN, GESTION_CODE, RESEND_API_KEY, CONTACT_TO } = process.env;
    if (!GESTION_GITHUB_TOKEN) { console.error('GESTION_GITHUB_TOKEN manque dans Vercel'); throw new Erreur(500, 'reglages'); }
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const ouvre = () => { res.setHeader('set-cookie', temoin(jeton('session', JOURS_SESSION * 86400), JOURS_SESSION * 86400)); return res.status(200).json({ ok: true, entree: true }); };

    if (b.action === 'connexion') {
      const cle = mot(b.cle, 200);
      if (cle.includes('@')) {
        if (!RESEND_API_KEY || !CONTACT_TO) throw new Erreur(503, 'sans-mail');
        // Même réponse si l'adresse n'est pas la bonne, pour ne pas la révéler.
        if (egal(cle.toLowerCase(), CONTACT_TO.trim().toLowerCase())) await envoieLien(req);
        return res.status(200).json({ ok: true, entree: false });
      }
      if (GESTION_CODE && GESTION_CODE.trim().length < CODE_MIN) { console.error(`GESTION_CODE doit avoir au moins ${CODE_MIN} caractères`); throw new Erreur(500, 'reglages'); }
      if (GESTION_CODE && egal(cle, mot(GESTION_CODE, 200))) return ouvre();
      await new Promise((r) => setTimeout(r, 800)); // ralentit les essais au hasard
      throw new Erreur(401, 'refus');
    }
    if (b.action === 'lien') { if (!valide('lien', b.jeton)) throw new Erreur(401, 'lien'); return ouvre(); }
    if (b.action === 'sortir') { res.setHeader('set-cookie', temoin('', 0)); return res.status(200).json({ ok: true }); }

    if (!valide('session', lisTemoin(req))) throw new Erreur(401, 'session');
    if (b.action === 'lire') return res.status(200).json(await lire());
    if (b.action === 'enregistrer') {
      if (!/^[0-9a-f]{40,64}$/.test(b.sha ?? '')) throw new Erreur(400, 'champs');
      const donnees = nettoie(b.donnees);
      return res.status(200).json({ sha: await enregistrer(donnees, b.sha), donnees });
    }
    if (b.action === 'photo') { await deposePhoto(b.chemin, b.contenu); return res.status(200).json({ ok: true }); }
    if (b.action === 'retirer-photo') { await retirePhoto(b.chemin); return res.status(200).json({ ok: true }); }
    throw new Erreur(400, 'action');
  } catch (e) {
    if (!(e instanceof Erreur)) console.error(e);
    return res.status(e.statut || 502).json({ erreur: e instanceof Erreur ? e.message : 'panne' });
  }
}
