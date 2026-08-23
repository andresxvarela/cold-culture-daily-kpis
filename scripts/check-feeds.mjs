#!/usr/bin/env node
// Comprueba que las fuentes del brief diario siguen vivas.
//
//   node scripts/check-feeds.mjs            # todas
//   node scripts/check-feeds.mjs --directos # solo feeds de editor (salta Google News)
//
// Sale con código 1 si alguna fuente directa falla, para poder meterlo en CI.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(RAIZ, 'automations/n8n/fuentes.json'), 'utf8'));
const soloDirectos = process.argv.includes('--directos');

const googleNews = (q, idioma) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:2d`)}&` +
  (idioma === 'es' ? 'hl=es&gl=ES&ceid=ES:es' : 'hl=en-US&gl=US&ceid=US:en');

const objetivos = [
  ...cfg.fuentes.map((f) => ({ ...f, tipo: 'directo' })),
  ...(soloDirectos
    ? []
    : [...cfg.google_news, ...cfg.google_news_viernes].map((g) => ({
        nombre: `Google News · ${g.q.slice(0, 34)}`,
        categoria: g.categoria,
        tipo: 'google',
        url: googleNews(g.q, g.idioma),
      }))),
];

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 ColdCultureBrief/1.0';

async function comprobar(f) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(f.url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8' },
    });
    const cuerpo = await res.text();
    const entradas = (cuerpo.match(/<(item|entry)\b/gi) ?? []).length;
    if (!res.ok) return { ...f, estado: `HTTP ${res.status}`, entradas };
    if (!/<(rss|feed|rdf:RDF)\b/i.test(cuerpo)) return { ...f, estado: 'NO ES XML', entradas: 0 };
    if (!entradas) return { ...f, estado: 'SIN ENTRADAS', entradas: 0 };
    return { ...f, estado: 'OK', entradas };
  } catch (e) {
    return { ...f, estado: e.name === 'AbortError' ? 'TIMEOUT' : 'ERROR RED', entradas: 0, detalle: e.message };
  } finally {
    clearTimeout(t);
  }
}

// De 6 en 6 para no parecer un scraper agresivo.
const resultados = [];
for (let i = 0; i < objetivos.length; i += 6) {
  resultados.push(...(await Promise.all(objetivos.slice(i, i + 6).map(comprobar))));
}

const ancho = Math.max(...resultados.map((r) => r.nombre.length));
for (const r of resultados.sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nombre.localeCompare(b.nombre))) {
  const marca = r.estado === 'OK' ? '✓' : '✗';
  console.log(
    `${marca} ${r.categoria.padEnd(6)} ${r.nombre.padEnd(ancho)}  ${String(r.entradas).padStart(3)} entradas  ${
      r.estado === 'OK' ? '' : `→ ${r.estado}${r.detalle ? ` (${r.detalle})` : ''}`
    }`.trimEnd(),
  );
}

const rotas = resultados.filter((r) => r.estado !== 'OK');
console.log(`\n${resultados.length - rotas.length}/${resultados.length} fuentes OK`);

const directasRotas = rotas.filter((r) => r.tipo === 'directo');
if (directasRotas.length) {
  console.log(`\nArregla o quita en automations/n8n/fuentes.json, y luego \`node automations/n8n/build.mjs\`:`);
  for (const r of directasRotas) console.log(`  - ${r.nombre}: ${r.url}`);
  process.exit(1);
}
