/* Formulaire de contact : envoie la demande par e-mail avec Resend (resend.com).
   Variables à définir dans Vercel (Settings > Environment Variables) :
   - RESEND_API_KEY : clé API Resend (secrète, jamais dans le code)
   - CONTACT_TO     : destinataire(s) des demandes, séparés par des virgules (ex. infos@publix360.net)
   - CONTACT_FROM   : facultatif, expéditeur (par défaut « Site Publix360° <site@publix360.net> »,
                      le domaine publix360.net doit être vérifié dans Resend) */
import { clientIp, hit, storeReady } from "./_lib/store.js";

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function POST(request: Request) {
  const key = process.env.RESEND_API_KEY;
  const to = (process.env.CONTACT_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!key || !to.length) return json(503, { error: "not_configured" });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json(400, { error: "invalid_json" });
  }

  /* case anti-robot cochée : on fait semblant que tout va bien */
  if (body.botcheck) return json(200, { ok: true });

  const f = {
    profil: clean(body.profil, 20) === "Particulier" ? "Particulier" : "Entreprise",
    nom: clean(body.nom, 120),
    entreprise: clean(body.entreprise, 160),
    email: clean(body.email, 200),
    tel: clean(body.tel, 40),
    besoin: clean(body.besoin, 80),
    projet: clean(body.projet, 5000),
  };
  if (!f.nom) return json(400, { error: "nom" });
  if (f.email && !MAIL.test(f.email)) return json(400, { error: "email" });
  if (!f.email && !f.tel) return json(400, { error: "contact" });

  /* 10 demandes par heure et par connexion au maximum (si la base Upstash est reliée) */
  if (storeReady()) {
    try {
      if ((await hit(`contact:${clientIp(request)}`, 3600)) > 10) return json(429, { error: "rate_limited" });
    } catch {
      /* base indisponible : on n'empêche pas l'envoi */
    }
  }

  const rows: [string, string][] = [
    ["Profil", f.profil],
    ["Nom", f.nom],
    ...(f.profil === "Entreprise" && f.entreprise ? [["Entreprise", f.entreprise] as [string, string]] : []),
    ["E-mail", f.email || "—"],
    ["Téléphone", f.tel || "—"],
    ["Besoin", f.besoin || "—"],
  ];

  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7">
<tr><td style="background:#0b0b0f;padding:20px 24px;color:#fff;font-size:18px;font-weight:bold">Publix360° <span style="color:#d21a47">·</span> <span style="font-weight:normal;font-size:15px;color:#d4d4d8">Nouvelle demande de projet</span></td></tr>
<tr><td style="padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;border-collapse:collapse">
${rows
  .map(
    ([k, v]) =>
      `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #eee;width:120px;color:#71717a;vertical-align:top">${k}</td><td style="padding:10px 0;border-bottom:1px solid #eee;vertical-align:top">${
        k === "E-mail" && f.email
          ? `<a href="mailto:${esc(f.email)}" style="color:#d21a47">${esc(f.email)}</a>`
          : k === "Téléphone" && f.tel
            ? `<a href="tel:${esc(f.tel.replace(/[^\d+]/g, ""))}" style="color:#d21a47">${esc(f.tel)}</a>`
            : esc(v)
      }</td></tr>`,
  )
  .join("")}
</table>
<p style="margin:20px 0 6px;color:#71717a;font-size:13px">Projet</p>
<div style="white-space:pre-wrap;line-height:1.6;font-size:15px;background:#fafafa;border:1px solid #eee;border-radius:8px;padding:14px">${esc(f.projet || "—")}</div>
<p style="margin:20px 0 0;color:#a1a1aa;font-size:12px">${f.email ? "Répondez directement à cet e-mail pour écrire au visiteur." : "Le visiteur n'a pas laissé d'e-mail : rappelez-le au numéro indiqué."} Envoyé depuis le formulaire de contact de publix360.net.</p>
</td></tr></table></body></html>`;

  const text = `Nouvelle demande de projet (publix360.net)\n\n${rows.map(([k, v]) => `${k} : ${v}`).join("\n")}\n\nProjet :\n${f.projet || "—"}\n`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || "Site Publix360° <site@publix360.net>",
      to,
      subject: `Demande de projet – ${f.besoin || "Contact"} – ${f.nom}`,
      html,
      text,
      ...(f.email ? { reply_to: f.email } : {}),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("resend", res.status, detail.slice(0, 500));
    return json(502, { error: "send_failed" });
  }
  return json(200, { ok: true });
}
