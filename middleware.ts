/* Site privé : tant que la variable Vercel SITE_PASSWORD existe, tout le site est caché
   derrière une page « Accès réservé » aux couleurs de Publix360°.
   - Rendre le site privé : Vercel > Settings > Environment Variables > ajouter SITE_PASSWORD, puis redéployer.
   - Rendre le site public : supprimer SITE_PASSWORD, puis redéployer. Rien à changer dans le code.
   - Changer le mot de passe déconnecte tout le monde (le cookie dépend du mot de passe).
   Le mot de passe n'est pas mémorisé : il est redemandé à chaque fois que le navigateur est fermé,
   et au plus tard 2 heures après l'avoir saisi. */
import { next } from "@vercel/functions";
import { clientIp, hit, storeReady } from "./api/_lib/store.js";

export const config = {
  /* tout le site, sauf le logo et l'icône affichés sur la page d'accès */
  matcher: ["/((?!img/logo-publix360-blanc\\.png|img/favicon\\.png).*)"],
};

const COOKIE = "p360_acces";
const LOGIN = "/__acces";
const HOURS = 2; // durée maximale d'une visite avant de redemander le mot de passe

async function sign(password: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/* cookie « échéance.signature » : valable jusqu'à l'échéance, et seulement avec le mot de passe actuel */
const ticket = async (password: string, exp: number) => `${exp}.${await sign(password, `publix360-acces-v2:${exp}`)}`;

async function validTicket(password: string, value: string) {
  const exp = Number(value.split(".")[0]);
  if (!Number.isInteger(exp) || exp < Date.now() || exp > Date.now() + HOURS * 3600_000) return false;
  return same(value, await ticket(password, exp));
}

/* comparaison à temps constant */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function readCookie(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

/* n'accepte qu'un chemin du site (« /contact.html »), jamais une autre adresse */
const safePath = (p: unknown) => (typeof p === "string" && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? p : "/");

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function page(target: string, error = "", status = 401) {
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Publix360° · Accès réservé</title>
<link rel="icon" href="/img/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;1,600&family=Manrope:wght@400;500;600;700&display=swap">
<style>
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:#050608;color:#F5F6F8;font-family:Manrope,system-ui,-apple-system,sans-serif}
body{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px 16px;text-align:center}
.logo-btn{background:none;border:0;padding:6px;margin:0 0 4px;cursor:pointer;border-radius:12px}
.logo-btn:focus-visible{outline:3px solid #FF5577;outline-offset:3px}
.logo{display:block;width:190px;max-width:60vw;height:auto}
form[hidden]{display:none}
.scene{display:block;width:100%;max-width:400px;height:auto;margin:0 0 8px}
.arm{transform-origin:206px 96px;animation:scratch 1.6s ease-in-out infinite}
.eyes{transform-origin:180px 60px;animation:blink 4s infinite}
.bulb{animation:glow 1.8s ease-in-out infinite}
.dot{animation:think 2.4s infinite;opacity:0}
.d2{animation-delay:.3s}.d3{animation-delay:.6s}
.spark{transform-origin:212px 161px;animation:spark 2.4s infinite;opacity:0}
.body{animation:breathe 3s ease-in-out infinite}
@keyframes scratch{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(8deg)}}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes glow{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes think{0%,15%{opacity:0}30%,70%{opacity:1}85%,100%{opacity:0}}
@keyframes spark{0%,70%,100%{opacity:0;transform:scale(.4)}75%{opacity:1;transform:scale(1.1)}80%{opacity:.2;transform:scale(.7)}85%{opacity:1;transform:scale(1)}}
@keyframes breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.5px)}}
@media (prefers-reduced-motion:reduce){.scene *{animation:none!important}.dot{opacity:1}}
h1{font-family:"Playfair Display",Georgia,serif;font-weight:600;font-size:clamp(28px,6vw,40px);line-height:1.15;margin:0 0 28px}
h1 em{color:#FF5577}
form{width:100%;max-width:340px;text-align:left}
label{display:block;font-size:14px;font-weight:600;color:#D7DBE3;margin-bottom:8px}
input{width:100%;height:48px;border-radius:12px;border:1px solid #2A2F3A;background:#0C0E13;color:#F5F6F8;font:inherit;font-size:16px;padding:0 14px;outline:none}
input:focus{border-color:#D21A47;box-shadow:0 0 0 3px rgba(210,26,71,.3)}
.go{margin-top:14px;width:100%;height:48px;border:0;border-radius:999px;background:linear-gradient(100deg,#7A0322 0%,#AD0632 45%,#E0204F 100%);color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer}
.go:focus-visible{outline:3px solid #FF5577;outline-offset:3px}
.err{color:#FF8FA6;font-size:14px;margin:10px 0 0}
.contact{margin-top:36px;color:#7D8596;font-size:14px;line-height:1.8}
.contact a{color:#D7DBE3;text-decoration:none}
.contact a:hover{color:#FF5577}
</style>
</head>
<body>
<button class="logo-btn" type="button" id="open" aria-controls="acces" aria-expanded="${error ? "true" : "false"}"><img class="logo" src="/img/logo-publix360-blanc.png" alt="Publix360°"></button>
<svg class="scene" viewBox="0 0 360 180" aria-hidden="true">
<line x1="20" y1="166" x2="340" y2="166" stroke="#151923" stroke-width="2"/>
<ellipse cx="180" cy="165" rx="36" ry="4" fill="#000" opacity=".6"/>
<path d="M0 164 H96 C118 164 126 150 128 134" fill="none" stroke="#D7DBE3" stroke-width="3" stroke-linecap="round"/>
<path d="M360 164 H242" fill="none" stroke="#D7DBE3" stroke-width="3" stroke-linecap="round"/>
<rect x="226" y="156" width="16" height="12" rx="3" fill="#F5F6F8"/>
<rect x="217" y="158" width="10" height="2.5" rx="1" fill="#A4ACBA"/>
<rect x="217" y="163.5" width="10" height="2.5" rx="1" fill="#A4ACBA"/>
<path class="spark" d="M212 152 L214 159 L221 161 L214 163 L212 170 L210 163 L203 161 L210 159 Z" fill="#FF5577"/>
<rect x="164" y="128" width="10" height="30" rx="3" fill="#2A2F3A"/>
<rect x="186" y="128" width="10" height="30" rx="3" fill="#2A2F3A"/>
<rect x="164" y="138" width="10" height="4" fill="#A4ACBA"/>
<rect x="186" y="138" width="10" height="4" fill="#A4ACBA"/>
<rect x="160" y="156" width="18" height="8" rx="4" fill="#F5F6F8"/>
<rect x="182" y="156" width="18" height="8" rx="4" fill="#F5F6F8"/>
<g class="body">
<line x1="156" y1="96" x2="138" y2="120" stroke="#AD0632" stroke-width="9" stroke-linecap="round"/>
<rect x="123" y="116" width="12" height="18" rx="3" fill="#F5F6F8"/>
<rect x="125" y="110" width="2.5" height="7" rx="1" fill="#A4ACBA"/>
<rect x="130.5" y="110" width="2.5" height="7" rx="1" fill="#A4ACBA"/>
<circle cx="138" cy="122" r="6" fill="#D7DBE3"/>
<rect x="152" y="86" width="56" height="46" rx="14" fill="#D21A47"/>
<rect x="166" y="98" width="28" height="18" rx="5" fill="#4D0119"/>
<circle class="bulb" cx="173" cy="107" r="3" fill="#FF5577"/>
<rect x="179" y="104" width="10" height="2" rx="1" fill="#A4ACBA"/>
<rect x="179" y="109" width="7" height="2" rx="1" fill="#A4ACBA"/>
<rect x="172" y="78" width="16" height="10" rx="3" fill="#7A0322"/>
<line x1="180" y1="42" x2="180" y2="29" stroke="#A4ACBA" stroke-width="2.5"/>
<circle class="bulb" cx="180" cy="26" r="4.5" fill="#FF5577"/>
<rect x="154" y="40" width="52" height="42" rx="16" fill="#E0204F"/>
<rect x="162" y="50" width="36" height="20" rx="10" fill="#0C0E13"/>
<g class="eyes"><rect x="170" y="56" width="6" height="8" rx="3" fill="#fff"/><rect x="184" y="56" width="6" height="8" rx="3" fill="#fff"/></g>
<g class="arm"><line x1="204" y1="96" x2="216" y2="58" stroke="#AD0632" stroke-width="9" stroke-linecap="round"/><circle cx="213" cy="52" r="6" fill="#D7DBE3"/></g>
</g>
<circle class="dot" cx="226" cy="36" r="3" fill="#A4ACBA"/>
<circle class="dot d2" cx="236" cy="27" r="4" fill="#A4ACBA"/>
<circle class="dot d3" cx="249" cy="17" r="5" fill="#A4ACBA"/>
</svg>
<h1>Site en <em>préparation</em></h1>
<form method="post" action="${LOGIN}" id="acces"${error ? "" : " hidden"}>
<input type="hidden" name="next" value="${esc(target)}">
<label for="pw">Mot de passe</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required${error ? ' autofocus aria-describedby="err" aria-invalid="true"' : ""}>
${error ? `<p class="err" id="err" role="alert">${esc(error)}</p>` : ""}
<button class="go" type="submit">Entrer</button>
</form>
<p class="contact">Une question ? <a href="mailto:info@publix360.net">info@publix360.net</a><br><a href="tel:+224610030000">+224 610 03 00 00</a></p>
<script>
/* le champ mot de passe n'apparaît qu'en appuyant sur le logo */
document.getElementById("open").addEventListener("click", function () {
  var f = document.getElementById("acces"), show = f.hidden;
  f.hidden = !show;
  this.setAttribute("aria-expanded", String(show));
  if (show) document.getElementById("pw").focus();
});
</script>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export default async function middleware(request: Request) {
  const password = process.env.SITE_PASSWORD;
  if (!password) return next(); // pas de mot de passe défini : site public

  const url = new URL(request.url);

  /* envoi du formulaire de la page d'accès */
  if (url.pathname === LOGIN) {
    if (request.method !== "POST") return Response.redirect(new URL("/", url), 303);
    const form = await request.formData().catch(() => null);
    const target = safePath(form?.get("next"));

    /* 20 essais par heure et par connexion au maximum (si la base Upstash est reliée) */
    if (storeReady()) {
      try {
        if ((await hit(`acces:${clientIp(request)}`, 3600)) > 20)
          return page(target, "Trop d'essais depuis cette connexion. Réessayez dans une heure.", 429);
      } catch {
        /* base indisponible : on continue */
      }
    }

    const given = form?.get("password");
    if (typeof given !== "string" || !same(await sign(given, "publix360-mdp"), await sign(password, "publix360-mdp"))) {
      await new Promise((r) => setTimeout(r, 600)); // ralentit les essais au hasard
      return page(target, "Mot de passe incorrect.");
    }
    return new Response(null, {
      status: 303,
      headers: {
        Location: target,
        /* cookie de session (sans Max-Age) : effacé à la fermeture du navigateur */
        "Set-Cookie": `${COOKIE}=${await ticket(password, Date.now() + HOURS * 3600_000)}; Path=/; HttpOnly; Secure; SameSite=Lax`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (await validTicket(password, readCookie(request, COOKIE))) return next();

  /* pas encore entré : les fonctions répondent 401, les pages affichent l'accès réservé */
  if (url.pathname.startsWith("/api/"))
    return new Response(JSON.stringify({ error: "site_prive" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  return page(url.pathname + url.search);
}
