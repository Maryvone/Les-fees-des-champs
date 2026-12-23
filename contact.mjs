// Fonction Vercel : envoie la question à Céline par e-mail, via Resend.
// Variables à régler dans Vercel : RESEND_API_KEY, CONTACT_TO, et CONTACT_FROM une fois le domaine vérifié.
const net = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erreur: 'methode' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (b.site) return res.status(200).json({ ok: true }); // champ piège : c'est un robot
  const question = net(b.question, 120).replace(/\n/g, ' '), mot = net(b.mot, 600), contact = net(b.contact, 160).replace(/\n/g, ' ');
  if (!question || contact.length < 5) return res.status(400).json({ erreur: 'champs' });
  const { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM } = process.env;
  if (!RESEND_API_KEY || !CONTACT_TO) {
    console.error('RESEND_API_KEY ou CONTACT_TO manque dans Vercel');
    return res.status(500).json({ erreur: 'reglages' });
  }
  const mail = {
    from: CONTACT_FROM || 'Les fées des champs <onboarding@resend.dev>',
    to: [CONTACT_TO],
    subject: `Question du site : ${question}`,
    text: `${question}\n\n${mot || '(pas de précision)'}\n\nRépondre à : ${contact}`,
  };
  if (/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(contact)) mail.reply_to = contact;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify(mail),
    });
    if (!r.ok) throw new Error(`Resend a répondu ${r.status}`);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e.message);
    return res.status(502).json({ erreur: 'envoi' });
  }
}
