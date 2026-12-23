// Les fées des champs : carnet (actualités), formulaire de question, et contenus réglés dans gestion.html.
const ILLUSTRATIONS = { 'Au jardin': DESSINS.aubepine, 'Rendez-vous': DESSINS.coquelicot, 'De retour en sachet': DESSINS.sachet };
const PAR_PAGE = 20;

for (const i of document.querySelectorAll('[data-img]')) i.src = DESSINS[i.dataset.img];

const el = (balise, style, texte) => {
  const n = document.createElement(balise);
  if (style) n.style.cssText = style;
  if (texte) n.textContent = texte;
  return n;
};
const dateLisible = (a) => {
  const d = a.evenement || a.date;
  if (!d) return a.quand || '';
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
};
const aujourdhui = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const passe = (a) => Boolean(a.evenement) && a.evenement < aujourdhui();
const court = (t, n) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t);

function carte(a) {
  const c = el('article');
  c.className = 'papier';
  if (a.image) {
    const i = el('img', 'display:block;width:100%;aspect-ratio:4/3;object-fit:cover;margin-bottom:12px');
    i.src = a.image; i.alt = ''; i.loading = 'lazy';
    c.append(i);
  }
  const p = el('p', 'margin:0 0 8px;font-size:15px');
  const d = dateLisible(a);
  p.append(el('strong', '', a.rubrique), d ? ', ' + d : '');
  c.append(p, el('p', 'margin:0;font-size:21px;line-height:1.45;font-weight:700;overflow-wrap:anywhere', court(a.texte, 180)));
  if (a.lien) c.append(lien(a));
  return c;
}
function lien(a) {
  const l = el('a', 'display:inline-block;padding:10px 0 0;font-size:16px', 'Voir sur Facebook');
  l.href = a.lien;
  return l;
}
function ligne(a) {
  const r = el('article', 'display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;padding:14px 0;border-top:2px dashed #d9b98a');
  const i = el('img', a.image ? 'flex:0 0 96px;width:96px;height:72px;object-fit:cover' : 'flex:0 0 96px;width:96px;height:66px;object-fit:contain');
  i.src = a.image || ILLUSTRATIONS[a.rubrique] || ILLUSTRATIONS['Au jardin']; i.alt = ''; i.loading = 'lazy';
  const p = el('p', 'margin:0;flex:0 1 190px;font-size:16px');
  p.append(el('strong', '', a.rubrique), el('br'), dateLisible(a));
  const t = el('div', 'flex:1 1 280px;min-width:0');
  t.append(el('p', 'margin:0;font-size:19px;line-height:1.45;white-space:pre-line;overflow-wrap:anywhere', a.texte));
  if (a.lien) t.append(lien(a));
  r.append(i, p, t);
  return r;
}

// Décrit les nouvelles datées aux moteurs de recherche (schema.org).
function donneesStructurees(actus) {
  const base = document.querySelector('link[rel=canonical]').href, racine = new URL('.', base).href;
  const posts = actus.filter((a) => a.date).slice(0, 20).map((a) => ({
    '@type': 'BlogPosting', headline: court(a.texte.replace(/\s+/g, ' '), 105), articleBody: a.texte, datePublished: a.date,
    articleSection: a.rubrique, inLanguage: 'fr-FR', mainEntityOfPage: base,
    author: { '@type': 'Person', '@id': racine + '#celine', name: 'Céline Fichou', url: racine + 'celine.html' },
    ...(a.image && { image: racine + a.image }), ...(a.lien && { sameAs: a.lien }),
  }));
  if (!posts.length) return;
  const s = el('script');
  s.type = 'application/ld+json';
  s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Blog', '@id': base + '#carnet', url: base, name: 'Le carnet du jardin', inLanguage: 'fr-FR', publisher: { '@id': racine + '#entreprise' }, blogPost: posts });
  document.head.append(s);
}

// donnees.json contient ce que Céline règle dans la gestion. Une seule lecture pour toute la page.
const donnees = fetch('donnees.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
// Ajoute ses nouvelles à celles de Facebook, et applique ses choix : nouvelles cachées, rubriques corrigées.
function assemble(actus, d) {
  const c = d?.carnet || {}, cachees = new Set(c.masquer || []), rubriques = c.rubriques || {};
  return [...(d?.nouvelles || []), ...actus.map((a) => ({ ...a, rubrique: rubriques[a.id] || a.rubrique }))]
    .filter((a) => !cachees.has(a.id)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

async function carnet() {
  const une = document.querySelector('[data-dernieres]');
  if (!une) return;
  let actus = [];
  const [facebook, d] = await Promise.all([fetch('actus.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null), donnees]);
  actus = assemble(facebook?.actus || [], d);
  if (!actus.length) {
    une.append(el('p', 'margin:0', 'Les nouvelles arrivent bientôt.'));
    return;
  }
  // Un salon ou un marché passé quitte la une, mais reste dans l'historique.
  une.append(...actus.filter((a) => !passe(a)).slice(0, 3).map(carte));

  const liste = document.querySelector('[data-archives]');
  if (!liste) return;
  donneesStructurees(actus);
  const plus = document.querySelector('[data-plus]');
  const barre = document.querySelector('[data-rubriques]');
  let rubrique = 'Tout', nb = PAR_PAGE;
  const dessine = () => {
    const l = actus.filter((a) => rubrique === 'Tout' || a.rubrique === rubrique);
    liste.replaceChildren(...l.slice(0, nb).map(ligne));
    if (!l.length) liste.append(el('p', 'margin:14px 0', 'Rien dans cette rubrique pour le moment.'));
    plus.hidden = l.length <= nb;
    for (const b of barre.children) {
      const on = b.textContent === rubrique;
      b.setAttribute('aria-pressed', on);
      b.style.fontWeight = on ? 700 : 400;
      b.style.color = on ? '#b03a1e' : '';
    }
  };
  for (const nom of ['Tout', ...Object.keys(ILLUSTRATIONS)]) {
    const b = el('button', 'cursor:pointer;min-height:48px;padding:4px 12px', nom);
    b.type = 'button'; b.className = 'cadre';
    b.onclick = () => { rubrique = nom; nb = PAR_PAGE; dessine(); };
    barre.append(b);
  }
  plus.onclick = () => { nb += PAR_PAGE; dessine(); };
  dessine();
}

function question() {
  const form = document.querySelector('[data-question-form]');
  if (!form) return;
  const titre = form.querySelector('[data-titre]'), libelle = form.querySelector('[data-libelle]'), retour = form.querySelector('[data-retour]');
  const boutons = [...document.querySelectorAll('[data-choix]')];
  let choisi = boutons[0];
  for (const b of boutons) b.onclick = () => {
    choisi = b;
    for (const x of boutons) {
      const on = x === b, i = x.dataset.choix, p = document.querySelector(`[data-petale="${i}"]`);
      x.setAttribute('aria-pressed', on);
      x.style.fontWeight = on ? 700 : 400;
      p.src = on ? DESSINS.petale_j : DESSINS.petale;
      p.style.transform = `rotate(${i * 60}deg) scale(${on ? 1.05 : 1})`;
    }
    titre.textContent = b.dataset.question;
    libelle.textContent = b.dataset.aide;
    retour.textContent = '';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const envoi = form.querySelector('[type=submit]');
    envoi.disabled = true;
    retour.textContent = 'Envoi en cours…';
    try {
      const r = await fetch('/api/contact', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: choisi.dataset.question, ...Object.fromEntries(new FormData(form)) }),
      });
      if (!r.ok) throw new Error(r.status);
      form.reset();
      retour.textContent = 'C\'est envoyé, merci ! Je vous réponds dès que possible.';
    } catch {
      retour.textContent = 'L\'envoi n\'a pas marché. Appelez-moi au 06 09 93 93 53.';
    }
    envoi.disabled = false;
  };
}

// Tant que celine.jpg n'existe pas, le cadre photo est masqué.
for (const p of document.querySelectorAll('[data-photo]')) {
  const cache = () => p.closest('.papier').remove();
  if (p.complete && !p.naturalWidth) cache(); else p.addEventListener('error', cache);
}
// Ce que Céline règle dans gestion.html. Si donnees.json ne répond pas, la page garde son texte d'origine.
const enClair = (j) => new Date(`${j}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const enLignes = (n, l) => n.replaceChildren(...l.flatMap((x, i) => (i ? [el('br'), x] : [x])));
function carteTisane(t) {
  const c = el('article', 'min-width:0'), i = el('img', 'display:block;height:160px;max-width:100%;object-fit:contain;margin:0 auto' + (t.epuise ? ';opacity:.4' : ''));
  c.className = 'papier'; i.src = t.image || DESSINS[t.dessin] || DESSINS.sachet; i.alt = '';
  if (t.image) { i.style.width = '100%'; i.style.objectFit = 'cover'; i.loading = 'lazy'; }
  const ul = el('ul', 'margin:0;padding:0;list-style:none;text-align:center;line-height:1.4');
  t.plantes.forEach((p, k) => ul.append(el('li', 'padding:5px 0' + (k < t.plantes.length - 1 ? ';border-bottom:2px dashed #d9b98a' : ''), p)));
  c.append(i, el('h3', "margin:12px 0 8px;text-align:center;font-family:'Emilys Candy',serif;font-weight:400;font-size:clamp(22px,2vw,27px);line-height:1.1;color:#6b1d54;overflow-wrap:anywhere", t.nom));
  if (t.epuise) c.append(el('p', 'margin:0 0 6px;text-align:center;font-weight:700;color:#a8321a', 'Épuisé'));
  if (t.mot) c.append(el('p', 'margin:0 0 8px;text-align:center;line-height:1.4;white-space:pre-line;overflow-wrap:anywhere', t.mot));
  c.append(ul);
  if (t.precaution) c.append(el('p', 'margin:8px 0 0;text-align:center;font-size:15px;line-height:1.4;font-weight:700;color:#a8321a', t.precaution));
  return c;
}
async function gestion() {
  const q = (s) => document.querySelector(s);
  const tisanes = q('[data-tisanes]'), depots = q('[data-depots]'), marches = q('[data-marches]'), dates = q('[data-rendezvous]'), accueil = q('[data-marche-accueil]');
  const d = await donnees;
  if (!d) return;
  for (const n of document.querySelectorAll('[data-texte]')) {
    const t = d.textes?.[n.dataset.texte];
    if (typeof t !== 'string') continue;
    n.textContent = t.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
    n.style.whiteSpace = 'pre-line';
    if (!t) (n.tagName === 'SPAN' ? n.parentNode : n).hidden = true;
  }
  const absent = (m) => Boolean(m.absent) && m.absent >= aujourdhui();
  if (tisanes) {
    tisanes.replaceChildren(...d.tisanes.map(carteTisane));
    // Baumes et hydrolats : une partie par genre, dès qu'il y a une fiche.
    const autres = d.autres || [];
    for (const [genre, titre] of [['baumes', 'Les baumes'], ['hydrolats', 'Les hydrolats']]) {
      const l = autres.filter((t) => t.genre === genre);
      if (!l.length) continue;
      const s = el('section', 'padding:24px clamp(20px,5vw,80px) 40px'), g = el('div', 'display:grid;gap:24px 20px');
      s.id = genre; g.className = 'tisanes'; g.append(...l.map(carteTisane));
      s.append(el('h2', "margin:0 0 24px;font-family:'Emilys Candy',serif;font-weight:400;font-size:clamp(42px,5.6vw,80px);line-height:.98;color:#b03a1e", titre), g);
      q('[data-autres]')?.append(s);
    }
    for (const p of d.produits) if (p.epuise && !autres.some((t) => t.genre === p.id)) q(`[data-produit="${p.id}"]`)?.after(el('p', 'margin:4px 0 0;font-weight:700;color:#a8321a', 'Épuisé'));
    const s = el('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Les tisanes', numberOfItems: d.tisanes.length, itemListElement: d.tisanes.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.nom, description: `Tisane : ${t.plantes.join(', ').toLowerCase()}.` })) });
    document.head.append(s);
  }
  if (depots) {
    enLignes(depots, d.depots); depots.parentNode.hidden = !d.depots.length;
    enLignes(marches, d.marches.map((m) => { const s = el('span', '', m.nom); if (absent(m)) s.append(el('br'), el('strong', 'color:#a8321a', `Absente ${enClair(m.absent)}`)); return s; }));
    marches.parentNode.hidden = !d.marches.length;
    const l = d.rendezvous.filter((r) => (r.fin || r.date) >= aujourdhui()).sort((a, b) => a.date.localeCompare(b.date));
    dates.hidden = !l.length;
    enLignes(dates.querySelector('span'), l.map((r) => `${majuscule(enClair(r.date))}${r.fin ? ` au ${enClair(r.fin)}` : ''} : ${r.quoi}${r.heures ? `, ${r.heures}` : ''}`));
  }
  if (accueil) {
    const m = d.marches[0];
    if (!m) { accueil.textContent = 'Marchés, dépôts et fêtes'; return; }
    const [lieu, ...reste] = m.nom.split(','), quand = reste.join(',').trim(), de = /^[aeiouyhéèêàâîô]/i.test(lieu) ? 'd\'' : 'de ';
    if (absent(m)) accueil.textContent = `${majuscule(enClair(m.absent))}, je ne suis pas au marché ${de}${lieu}`;
    else accueil.textContent = quand ? `${majuscule(quand)}, je suis au marché ${de}${lieu}` : `Je suis au marché : ${lieu}`;
  }
}
carnet();
question();
gestion();
