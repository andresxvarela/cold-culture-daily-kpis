#!/usr/bin/env node
// Prueba la lógica de los Code node simulando el entorno de n8n: los ejecuta con
// feeds sintéticos (RSS y Atom, uno caído, uno que devuelve HTML) y comprueba el
// resultado en un día normal y en un viernes.
//
//   node automations/n8n/test.mjs
//
// Ejecutarlo después de tocar cualquier cosa en src/ y de correr build.mjs.

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const R = dirname(fileURLToPath(import.meta.url));
const SP = mkdtempSync(join(tmpdir(), 'brief-'));

const wf = JSON.parse(readFileSync(`${R}/brief-diario.workflow.json`, 'utf8'));
const wfv = JSON.parse(readFileSync(`${R}/verificar-fuentes.workflow.json`, 'utf8'));
const code = (n) => wf.nodes.find((x) => x.name === n).parameters.jsCode;

const Real = Date;
const fijarFecha = (iso) => {
  globalThis.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [iso])); }
    static now() { return new Real(iso).getTime(); }
  };
};

let ok = 0, ko = 0;
const check = (etiqueta, cond, extra = '') => {
  console.log(`  ${cond ? '✓' : '✗ FALLO'} ${etiqueta}${extra ? `  ${extra}` : ''}`);
  cond ? ok++ : ko++;
};

function correr(nombreEscenario, iso, { esViernesEsperado }) {
  console.log(`\n=== ${nombreEscenario} (${iso}) ===`);
  fijarFecha(iso);
  const estatico = {};
  const ejec = (js, input, nodos) =>
    new Function('$input', '$', '$getWorkflowStaticData', js)(
      { all: () => input, first: () => input[0] },
      (n) => ({ all: () => nodos[n], first: () => nodos[n][0] }),
      () => estatico,
    );

  const fuentes = ejec(code('Fuentes'), [], {});
  const nOport = fuentes.filter((f) => f.json.categoria === 'oportunidades').length;
  check(`feeds emitidos: ${fuentes.length}`, fuentes.length === (esViernesEsperado ? 49 : 40));
  check(`búsquedas de concursos: ${nOport}`, nOport === (esViernesEsperado ? 9 : 0));

  const hace = (h) => new Date(Date.now() - h * 3600e3);  // Date.now() está simulado
  const rss = (a) => `<?xml version="1.0"?><rss version="2.0"><channel>${a.map((x) => `<item><title><![CDATA[${x.t}]]></title><link>${x.u}</link><pubDate>${x.d.toUTCString()}</pubDate><description>${x.desc}</description></item>`).join('')}</channel></rss>`;
  const atom = (a) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${a.map((x) => `<entry><title>${x.t}</title><link rel="alternate" href="${x.u}"/><updated>${x.d.toISOString()}</updated><summary>${x.desc}</summary></entry>`).join('')}</feed>`;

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
    // Una noticia de concurso colada en la sección de moda: debe reclasificarse el viernes.
    if (c === 'moda' && i === 0) {
      arts.push({ t: 'Textiles Ejemplo SA entra en concurso de acreedores', u: 'https://ej.com/moda/concurso', d: hace(4), desc: 'La firma de punto solicita concurso voluntario.' });
    }
    return { json: { data: i % 2 ? atom(arts) : rss(arts) } };
  });

  const ctx = ejec(code('Preparar contexto'), respuestas, { Fuentes: fuentes })[0].json;
  check(`es_viernes = ${ctx.es_viernes}`, ctx.es_viernes === esViernesEsperado);
  check(`fuentes OK ${ctx.fuentes_ok}/${ctx.fuentes_total} (2 rotas detectadas)`, ctx.fuentes_total - ctx.fuentes_ok === 2);
  console.log('    por categoría:', Object.fromEntries(Object.entries(ctx.articulos).map(([k, v]) => [k, v.length])));

  const enOport = JSON.stringify(ctx.articulos.oportunidades).includes('concurso de acreedores');
  const enModa = JSON.stringify(ctx.articulos.moda).includes('concurso de acreedores');
  check('concurso reclasificado a oportunidades', esViernesEsperado ? enOport && !enModa : !enOport && enModa);

  const sys = ctx.cuerpo.system, usr = ctx.cuerpo.messages[0].content;
  check('prompt exige mínimo 3 por sección', /MÍNIMO de 3 entradas/.test(sys) && /"items": de 3 a 6 por sección/.test(sys));
  check(`prompt ${esViernesEsperado ? 'incluye' : 'omite'} instrucciones de viernes`, /SECCIÓN DE LOS VIERNES/.test(sys) === esViernesEsperado);
  check(`esquema pide ${esViernesEsperado ? 'cinco' : 'cuatro'} secciones`, sys.includes(esViernesEsperado ? 'las cinco secciones' : 'las cuatro secciones'));
  check(`material de oportunidades ${esViernesEsperado ? 'en' : 'fuera de'} el prompt`, /OPORTUNIDADES: CONCURSO/.test(usr) === esViernesEsperado);
  check('sin restos de plantilla sin resolver', !sys.includes('${') && !usr.includes('${'));

  const ctx2 = ejec(code('Preparar contexto'), respuestas, { Fuentes: fuentes })[0].json;
  const urls = (c) => new Set(Object.values(c.articulos).flat().map((a) => a.u));
  const ayer = urls(ctx), hoy = urls(ctx2);
  const repetidos = [...hoy].filter((u) => ayer.has(u));
  check(`memoria: 0 repetidos al día siguiente (${ctx2.total} artículos nuevos, del sobrante del tope)`, repetidos.length === 0);

  const secciones = [
    ...(esViernesEsperado ? [{ clave: 'oportunidades', items: [
      { t: 'Textiles Ejemplo SA en concurso', u: 'https://ej.com/moda/concurso', f: 'Modaes', porque: 'fábrica de punto en Alicante, fase común; interesaría la maquinaria y el equipo, no la marca' },
      { t: 'cadena de tiendas Ejemplo vende unidad productiva', u: 'https://ej.com/oportunidades/2', f: 'Google News', porque: '38 locales a pie de calle; ofertas hasta el 12 de septiembre' },
      { t: 'marca británica entra en administration', u: 'https://ej.com/oportunidades/3', f: 'Google News', porque: 'comunidad de 400k seguidores, catálogo comprable barato' },
    ] }] : []),
    { clave: 'moda', items: [1, 2, 3].map((n) => ({ t: `noticia moda ${n} <con símbolos & raros>`, u: `https://ej.com/moda/0/${n}`, f: 'Modaes', porque: 'referencia de mercado para tu previsión de Q4' })) },
    { clave: 'supply', items: [1, 2, 3].map((n) => ({ t: `noticia supply ${n}`, u: n === 1 ? 'javascript:alert(1)' : `https://ej.com/supply/${n}`, f: 'The Loadstar', porque: 'revisa plazos con el 3PL' })) },
    { clave: 'ia', items: [1, 2, 3].map((n) => ({ t: `noticia ia ${n}`, u: `https://ej.com/ia/${n}`, f: 'TechCrunch AI', porque: 'sirve para las creatividades de paid' })) },
    { clave: 'street', items: [1, 2, 3].map((n) => ({ t: `noticia street ${n}`, u: `https://ej.com/street/${n}`, f: 'Hypebeast', porque: 'formato de drop replicable' })) },
  ];
  const bueno = { json: { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '```json\n' + JSON.stringify({
    titular: 'la UE adelanta el fin del de minimis y encarece el paquete asiático',
    top: [{ t: 'de minimis fuera antes de tiempo', porque: 'sube el coste de Shein/Temu, ventana para captar su cliente' }],
    secciones, accion: 'pedir al 3PL el plan B de última milla',
  }) + '\n```' }] } };

  const email = ejec(code('Construir email'), [bueno], { 'Preparar contexto': [{ json: ctx }] })[0].json;
  check('email no degradado', email.degradado === false);
  check('URL javascript: bloqueada', !email.html.includes('javascript:'));
  check('escapado de < & > correcto', email.html.includes('&lt;con símbolos &amp; raros&gt;'));
  check('3 noticias por sección renderizadas', (email.html.match(/noticia moda \d/g) || []).length === 3);
  check(`sección de oportunidades ${esViernesEsperado ? 'presente y con caja' : 'ausente'}`,
    (/Oportunidades · concurso/.test(email.html) && /background:#fbf8f1/.test(email.html)) === esViernesEsperado);
  if (esViernesEsperado) {
    check('oportunidades va antes que moda',
      email.html.indexOf('Oportunidades · concurso') < email.html.indexOf('Moda / negocio'));
  }
  writeFileSync(`${SP}/vista-previa-${esViernesEsperado ? 'viernes' : 'normal'}.html`, email.html);

  // Viernes sin candidatos: la sección desaparece y se anota en el pie
  if (esViernesEsperado) {
    const vacio = { json: { content: [{ type: 'text', text: JSON.stringify({ titular: 'x', top: [], accion: '', secciones: secciones.map((s) => (s.clave === 'oportunidades' ? { ...s, items: [] } : s)) }) }] } };
    const e2 = ejec(code('Construir email'), [vacio], { 'Preparar contexto': [{ json: ctx }] })[0].json;
    check('viernes sin candidatos: se anota en el pie', /Sin candidatos en concurso con encaje esta semana/.test(e2.html) && !/Oportunidades · concurso/.test(e2.html));
  }

  const malo = { json: { error: { type: 'overloaded_error', message: 'Overloaded' } } };
  const e3 = ejec(code('Construir email'), [malo], { 'Preparar contexto': [{ json: ctx }] })[0].json;
  check('API caída: sale igual en modo degradado', e3.degradado === true && e3.html.length > 3000);
  const roto = { json: { content: [{ type: 'text', text: 'lo siento, {no válido' }] } };
  const e4 = ejec(code('Construir email'), [roto], { 'Preparar contexto': [{ json: ctx }] })[0].json;
  check('JSON ilegible: sale igual en modo degradado', e4.degradado === true && e4.html.length > 3000);

  const inf = ejec(wfv.nodes.find((n) => n.name === 'Informe de fuentes').parameters.jsCode, respuestas, { Fuentes: fuentes })[0].json;
  check(`verificador: ${inf.resumen}`, inf.a_revisar.length === 2);
  globalThis.Date = Real;
}

correr('Día normal (domingo)', '2026-08-23T07:00:00Z', { esViernesEsperado: false });
correr('Viernes', '2026-08-28T05:00:00Z', { esViernesEsperado: true });
console.log(`\n${ok} comprobaciones OK, ${ko} fallos`);
console.log(`Vistas previas del correo en ${SP}`);
process.exit(ko ? 1 : 0);
