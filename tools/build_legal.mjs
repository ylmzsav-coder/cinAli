// Gizlilik Politikası ve Topluluk Kuralları'nın herkese açık web sayfalarını üretir:
//   public/gizlilik.html, privacy.html, topluluk-kurallari.html, community-guidelines.html
// Kaynak: src/legal/*.json (uygulama içindeki sayfa da aynı metni kullanır).
// Kullanım: node tools/build_legal.mjs  (npm run build bunu otomatik çalıştırır)
import { readFileSync, writeFileSync } from "node:fs";

const load = (f) => JSON.parse(readFileSync(new URL(`../src/legal/${f}.json`, import.meta.url), "utf8"));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const seller = load("seller");
const MISSING = { tr: "[eklenecek]", en: "[to be added]" };
/** {{alan}} yer tutucularını satıcı bilgileriyle doldurur (boşsa "[eklenecek]"). */
export const fill = (text, lang = "tr") => text.replace(/\{\{(\w+)\}\}/g, (_, k) => seller[k] || `${k === "unvan" ? "Word Uzay Okey uygulama sahibi" : ""} ${MISSING[lang] ?? MISSING.en}`.trim());
const page = (raw, lang, other) => {
  const OPTIONAL = ["mersis", "vergiDairesi", "vergiNo", "kep"];
  const hidden = (x) => typeof x === "string" && OPTIONAL.some((k) => x.includes(`{{${k}}}`)) && OPTIONAL.every((k) => !seller[k]);
  const deep = (v) => (typeof v === "string" ? fill(v, lang) : Array.isArray(v) ? v.filter((x) => !hidden(x)).map(deep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v);
  const d = deep(raw[lang]);
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(d.title)}</title>
<meta name="description" content="${esc(d.intro.slice(0, 150))}">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<style>
  :root { color-scheme: light dark; --bg: #f6f3ea; --fg: #1d2b22; --muted: #5b6b60; --accent: #14663f; --card: #fff; }
  @media (prefers-color-scheme: dark) { :root { --bg: #0f2a1d; --fg: #eef3ee; --muted: #a9bdb0; --accent: #ffd54f; --card: #143524; } }
  body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .brand { font-weight: 900; letter-spacing: 0.04em; color: var(--accent); text-decoration: none; }
  h1 { font-size: 1.8rem; line-height: 1.2; margin: 16px 0 4px; }
  h2 { font-size: 1.15rem; margin: 28px 0 8px; }
  .muted { color: var(--muted); font-size: 0.9rem; }
  section { background: var(--card); border-radius: 12px; padding: 4px 18px 10px; margin-top: 14px; }
  ul { padding-left: 1.2em; } li { margin: 6px 0; }
  a { color: var(--accent); }
</style>
</head>
<body>
<main>
  <header><a class="brand" href="./">WORD UZAY OKEY</a><a href="${other.href}" hreflang="${other.lang}">${other.label}</a></header>
  <h1>${esc(d.title)}</h1>
  <p class="muted">${esc(d.updated)}</p>
  <p>${esc(d.intro)}</p>
${d.sections.map((s) => `  <section>\n    <h2>${esc(s.h)}</h2>\n    <ul>\n${s.items.map((i) => `      <li>${esc(i)}</li>`).join("\n")}\n    </ul>\n  </section>`).join("\n")}
  <p class="muted">© ${new Date().getFullYear()} Word Uzay Okey</p>
</main>
</body>
</html>
`;
};
const out = (name, html) => writeFileSync(new URL(`../public/${name}`, import.meta.url), html);
const privacy = load("privacy"), community = load("community"), deletion = load("deletion");
out("gizlilik.html", page(privacy, "tr", { href: "privacy.html", lang: "en", label: "English" }));
out("privacy.html", page(privacy, "en", { href: "gizlilik.html", lang: "tr", label: "Türkçe" }));
out("topluluk-kurallari.html", page(community, "tr", { href: "community-guidelines.html", lang: "en", label: "English" }));
out("community-guidelines.html", page(community, "en", { href: "topluluk-kurallari.html", lang: "tr", label: "Türkçe" }));
out("hesap-silme.html", page(deletion, "tr", { href: "account-deletion.html", lang: "en", label: "English" }));
out("account-deletion.html", page(deletion, "en", { href: "hesap-silme.html", lang: "tr", label: "Türkçe" }));
console.log("yasal sayfalar üretildi: gizlilik, privacy, topluluk-kurallari, community-guidelines, hesap-silme, account-deletion");
