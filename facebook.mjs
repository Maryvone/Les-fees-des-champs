// Lit toutes les publications de la page Facebook et met à jour actus.json et img/actus/.
// Lancé chaque heure par .github/workflows/facebook.yml. Secrets GitHub : FB_PAGE_ID et FB_PAGE_TOKEN.
import { readFile, writeFile, mkdir, access, readdir, unlink } from 'node:fs/promises';

const { FB_PAGE_ID, FB_PAGE_TOKEN } = process.env;
const VERSION = process.env.FB_VERSION || 'v25.0';
const API = process.env.FB_API || 'https://graph.facebook.com';
const FICHIER = 'actus.json';

if (!FB_PAGE_ID || !FB_PAGE_TOKEN) {
  console.log('FB_PAGE_ID ou FB_PAGE_TOKEN manque : page Facebook pas encore connectée, rien à faire.');
  process.exit(0);
}

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// « dimanche 20 novembre », « 20/11/2026 » : garde la dernière date trouvée (fin d'un salon de deux jours).
export function dateEvenement(texte, publie) {
  const t = simple(texte), pub = new Date(publie), trouvees = [];
  const ajoute = (j, m, a) => {
    j = +j; m = +m; if (j < 1 || j > 31 || m < 1 || m > 12) return;
    let an = a ? +a : pub.getUTCFullYear(); if (an < 100) an += 2000;
    let d = new Date(Date.UTC(an, m - 1, j));
    if (d.getUTCDate() !== j) return;
    if (!a && d < pub - 60 * 864e5) d = new Date(Date.UTC(an + 1, m - 1, j)); // en décembre, « 10 janvier » = l'an prochain
    trouvees.push(d.toISOString().slice(0, 10));
  };
  for (const x of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${MOIS.join('|')})(?:\\s+(20\\d{2}))?`, 'g'))) ajoute(x[1], MOIS.indexOf(x[2]) + 1, x[3]);
  for (const x of t.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g)) ajoute(x[1], x[2], x[3]);
  return trouvees.sort().at(-1) || null;
}

export function rubrique(texte, titre = '', type = '') {
  const t = simple(`${texte} ${titre}`);
  if (type.includes('event') || /\b(salons?|marches?|foires?|fetes?|festivals?|portes? ouvertes?|rendez-vous|rdv|stand|l'automnale|la printaniere|l'estivale)\b/.test(t)) return 'Rendez-vous';
  if (/\b(de retour|en stock|disponibles?|nouvelles? tisanes?|nouveaux? (baumes?|miels?|hydrolats?|sirops?)|en vente)\b/.test(t)) return 'De retour en sachet';
  return 'Au jardin';
}

const existe = (f) => access(f).then(() => true, () => false);

async function lireTout() {
  const champs = 'id,message,created_time,permalink_url,full_picture,is_published,attachments{type,title,description}';
  const posts = [];
  let url = `${API}/${VERSION}/${FB_PAGE_ID}/posts?limit=100&fields=${encodeURIComponent(champs)}&access_token=${encodeURIComponent(FB_PAGE_TOKEN)}`;
  while (url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    // Ne jamais afficher l'adresse appelée : elle contient la clé d'accès.
    if (!r.ok || j.error) throw new Error(`Facebook a refusé la lecture (${r.status}, code ${j.error?.code ?? '?'}) : ${j.error?.message ?? 'réponse illisible'}`);
    posts.push(...(j.data ?? []));
    url = j.paging?.next;
  }
  return posts;
}

async function photo(post) {
  const nom = post.id.replace(/\W/g, '-'), chemin = `img/actus/${nom}.jpg`;
  if (!post.full_picture) return null;
  if (await existe(chemin)) return chemin;
  try {
    const r = await fetch(post.full_picture, { signal: AbortSignal.timeout(30000) });
    if (!r.ok || !(r.headers.get('content-type') || '').startsWith('image/')) return null;
    await writeFile(chemin, Buffer.from(await r.arrayBuffer()));
    return chemin;
  } catch { return null; }
}

async function main() {
  await mkdir('img/actus', { recursive: true });
  const reglages = { masquer: [], rubriques: {}, ...JSON.parse(await readFile('reglages.json', 'utf8').catch(() => '{}')) };
  const posts = await lireTout();
  if (!posts.length) throw new Error('Facebook ne renvoie aucune publication : le carnet est laissé tel quel.');
  const actus = [];
  for (const p of posts) {
    if (p.is_published === false || reglages.masquer.includes(p.id)) continue;
    const a = p.attachments?.data?.[0] ?? {};
    const texte = (p.message || a.description || a.title || '').trim();
    if (!texte) continue; // changement de photo de profil, etc.
    const rub = reglages.rubriques[p.id] || rubrique(texte, a.title, a.type);
    actus.push({
      id: p.id, date: p.created_time.slice(0, 10), rubrique: rub,
      evenement: rub === 'Rendez-vous' ? dateEvenement(`${texte} ${a.title ?? ''}`, p.created_time) : null,
      texte, image: await photo(p), lien: p.permalink_url,
    });
  }
  actus.sort((x, y) => y.date.localeCompare(x.date));
  const gardees = new Set(actus.map((a) => a.image));
  for (const f of await readdir('img/actus')) if (f.endsWith('.jpg') && !gardees.has(`img/actus/${f}`)) await unlink(`img/actus/${f}`);
  await writeFile(FICHIER, JSON.stringify({ actus }, null, 2) + '\n');
  console.log(`${actus.length} nouvelles dans le carnet.`);
}

main().catch((e) => { console.error(e.message.replaceAll(FB_PAGE_TOKEN, '***')); process.exit(1); });
