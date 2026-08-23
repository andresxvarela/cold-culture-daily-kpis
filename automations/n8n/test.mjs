#!/usr/bin/env node
// Prueba la lógica de los Code node simulando el entorno de n8n: los ejecuta con
// feeds sintéticos (RSS y Atom, uno caído, uno que devuelve HTML) y comprueba el
// resultado. Ejecutar después de tocar src/ y de correr build.mjs.
//
//   node automations/n8n/test.mjs

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const R = dirname(fileURLToPath(import.meta.url));
const SP = mkdtempSync(join(tmpdir(), 'brief-'));
const wf = JSON.parse(readFileSync(join(R, 'brief-diario.workflow.json'), 'utf8'));
const wfv = JSON.parse(readFileSync(join(R, 'verificar-fuentes.workflow.json'), 'utf8'));
const wfr = JSON.parse(readFileSync(join(R, 'enviar-email.workflow.json'), 'utf8'));
const code = (n) => wf.nodes.find((x) => x.name === n).parameters.jsCode;

let ok = 0;
let ko = 0;
const check = (etiqueta, cond) => {
  console.log(`  ${cond ? '✓' : '✗ FALLO'} ${etiqueta}`);
  cond ? ok++ : ko++;
};

const estatico = {};
const ejec = (js, input, nodos) =>
  new Function('$input', '$', '$getWorkflowStaticData', js)(
    { all: () => input, first: () => input[0] },
    (n) => ({ all: () => nodos[n], first: () => nodos[n][0] }),
    () => estatico,
  );

// ------------------------------------------------------------------- fuentes

const fuentes = ejec(code('Fuentes'), [], {});
check(`el nodo Fuentes emite ${fuentes.length} feeds`, fuentes.length > 30);
check('las búsquedas de Google News van codificadas', fuentes.some((f) => f.json.url.includes('news.google.com/rss/search?q=')));

// --------------------------------------------------- feeds sintéticos y parseo

const hace = (h) => new Date(Date.now() - h * 3600e3);
const rss = (a) =>
  `<?xml version="1.0"?><rss version="2.0"><channel>${a
    .map((x) => `<item><title><![CDATA[${x.t}]]></title><link>${x.u}</link><pubDate>${x.d.toUTCString()}</pubDate><description>${x.desc}</description></item>`)
    .join('')}</channel></rss>`;
const atom = (a) =>
  `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${a
    .map((x) => `<entry><title>${x.t}</title><link rel="alternate" href="${x.u}"/><updated>${x.d.toISOString()}</updated><summary>${x.desc}</summary></entry>`)
    .join('')}</feed>`;

const respuestas = fuentes.map((f, i) => {
  const c = f.json.categoria;
  if (i === 3) return { json: { error: { message: 'ETIMEDOUT' } } };
  if (i === 5) return { json: { data: '<!doctype html><html><body>404 Not Found</body></html>' } };
  const arts = [
    { t: `${c}: noticia reciente con acentos y "comillas" & ampersand ${i}`, u: `https://ej.com/${c}/${i}/a`, d: hace(3), desc: '<p>Resumen con <b>HTML</b> y &amp; entidades &#8212; y tal.</p>' },
    { t: `${c}: segunda noticia del feed ${i}`, u: `https://ej.com/${c}/${i}/b`, d: hace(20), desc: 'Otra cosa.' },
    { t: `${c}: tercera noticia del feed ${i}`, u: `https://ej.com/${c}/${i}/c`, d: hace(9), desc: 'Tercera.' },
    { t: `${c}: noticia vieja que debe descartarse ${i}`, u: `https://ej.com/${c}/${i}/d`, d: hace(200), desc: 'Vieja.' },
    { t: 'duplicado exacto entre feeds distintos hoy', u: `https://ej.com/dup/${i}`, d: hace(2), desc: 'Dup.' },
    { t: 'corto', u: `https://ej.com/x/${i}`, d: hace(1), desc: 'Titular demasiado corto.' },
  ];
  return { json: { data: i % 2 ? atom(arts) : rss(arts) } };
});

const ctx = ejec(code('Preparar contexto'), respuestas, { Fuentes: fuentes })[0].json;
console.log('    por categoría:', Object.fromEntries(Object.entries(ctx.articulos).map(([k, v]) => [k, v.length])));

check(`detecta las 2 fuentes rotas (${ctx.fuentes_ok}/${ctx.fuentes_total} OK)`, ctx.fuentes_total - ctx.fuentes_ok === 2);
check('descarta lo publicado fuera de la ventana', !JSON.stringify(ctx.articulos).includes('debe descartarse'));
check('descarta titulares demasiado cortos', !JSON.stringify(ctx.articulos).includes('"t":"corto"'));
check('deduplica el mismo titular en feeds distintos', (JSON.stringify(ctx.articulos).match(/duplicado exacto/g) || []).length === 1);
const conEnt = Object.values(ctx.articulos).flat().find((a) => a.d.includes('entidades'));
check('limpia HTML y entidades', conEnt.d === 'Resumen con HTML y & entidades — y tal.');
check('respeta el tope por categoría', Object.values(ctx.articulos).every((v) => v.length <= ctx.config.max_por_categoria));

const sys = ctx.cuerpo.system;
const usr = ctx.cuerpo.messages[0].content;
check('el prompt exige mínimo 3 por sección', /MÍNIMO de 3 entradas/.test(sys) && /"items": de 3 a 6 por sección/.test(sys));
check('no quedan plantillas sin resolver', !sys.includes('${') && !usr.includes('${'));
check('el cuerpo de la API lleva modelo y max_tokens', Boolean(ctx.cuerpo.model) && ctx.cuerpo.max_tokens > 0);

const ctx2 = ejec(code('Preparar contexto'), respuestas, { Fuentes: fuentes })[0].json;
const urls = (c) => new Set(Object.values(c.articulos).flat().map((a) => a.u));
const ayer = urls(ctx);
check('la memoria no repite lo ya enviado', ![...urls(ctx2)].some((u) => ayer.has(u)));

// -------------------------------------------------------------------- correo

const secciones = ['moda', 'supply', 'ia', 'street'].map((clave) => ({
  clave,
  items: [1, 2, 3].map((n) => ({
    t: `noticia ${clave} ${n} <con símbolos & raros>`,
    u: clave === 'supply' && n === 1 ? 'javascript:alert(1)' : `https://ej.com/${clave}/${n}`,
    f: 'Modaes',
    porque: 'motivo concreto para Cold',
  })),
}));
const bueno = {
  json: {
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: '```json\n' + JSON.stringify({ titular: 'titular del día', top: [{ t: 'lo más importante', porque: 'por esto' }], secciones, accion: 'llamar al 3PL' }) + '\n```' },
    ],
  },
};

const email = ejec(code('Construir email'), [bueno], { 'Preparar contexto': [{ json: ctx }] })[0].json;
check('el correo no sale en modo degradado', email.degradado === false);
check('bloquea URLs javascript:', !email.html.includes('javascript:'));
check('escapa < & > en el texto', email.html.includes('&lt;con símbolos &amp; raros&gt;'));
check('renderiza las 3 noticias de cada sección', (email.html.match(/noticia moda \d/g) || []).length === 3);
check('avisa de las fuentes caídas en el pie', /fuentes sin responder/.test(email.html));
writeFileSync(join(SP, 'vista-previa.html'), email.html);

const malo = { json: { error: { type: 'overloaded_error', message: 'Overloaded' } } };
const e2 = ejec(code('Construir email'), [malo], { 'Preparar contexto': [{ json: ctx }] })[0].json;
check('si la API cae, el correo sale igual con titulares crudos', e2.degradado === true && e2.html.includes('noticia reciente'));

const roto = { json: { content: [{ type: 'text', text: 'lo siento, {no válido' }] } };
const e3 = ejec(code('Construir email'), [roto], { 'Preparar contexto': [{ json: ctx }] })[0].json;
check('si el JSON es ilegible, el correo sale igual', e3.degradado === true && e3.html.length > 3000);

// -------------------------------------------------------------- verificador

const inf = ejec(wfv.nodes.find((n) => n.name === 'Informe de fuentes').parameters.jsCode, respuestas, { Fuentes: fuentes })[0].json;
check(`el verificador señala las 2 rotas (${inf.resumen})`, inf.a_revisar.length === 2);

// ------------------------------------------------------------ relay de email

const validar = wfr.nodes.find((n) => n.name === 'Validar').parameters.jsCode;
const relay = (body) => ejec(validar, [{ json: { body } }], {});
const falla = (body) => {
  try { relay(body); return false; } catch { return true; }
};

const enviado = relay({ asunto: 'Oportunidades concursales · 28 ago', html: '<html><body>informe largo de verdad</body></html>' });
check('el relay acepta un envío válido', enviado[0].json.asunto.startsWith('Oportunidades'));
check('el relay ignora el destinatario del payload', relay({ para: 'otro@ajeno.com', html: '<p>'.padEnd(60, 'x') })[0].json.para === 'andres@coldcultureworldwide.com');
check('el relay rechaza html vacío', falla({ asunto: 'x', html: '' }));
check('el relay rechaza payloads gigantes', falla({ asunto: 'x', html: 'y'.repeat(900001) }));
check('el relay limpia saltos de línea del asunto (inyección de cabecera)', !relay({ asunto: 'a\r\nBcc: x@y.com', html: '<p>'.padEnd(60, 'x') })[0].json.asunto.includes('\n'));
check('el webhook exige cabecera de autenticación', wfr.nodes.find((n) => n.name === 'Webhook').parameters.authentication === 'headerAuth');

console.log(`\n${ok} comprobaciones OK, ${ko} fallos`);
console.log(`Vista previa del correo en ${SP}`);
process.exit(ko ? 1 : 0);
