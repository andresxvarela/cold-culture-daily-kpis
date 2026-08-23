// Node: "Construir email"  ·  Code (Run Once for All Items)
//
// Convierte la respuesta del modelo en el HTML del correo. Si la llamada falló
// o el JSON no se puede leer, cae a un resumen plano con los titulares crudos:
// el brief sale igualmente, aunque sea sin curar.

const ctx = $('Preparar contexto').first().json;
const respuesta = $input.first().json ?? {};

const BASE = [
  { clave: 'moda',   titulo: 'Moda / negocio',                    color: '#a8451a' },
  { clave: 'supply', titulo: 'Suministro, transporte y política', color: '#1b5390' },
  { clave: 'ia',     titulo: 'IA: lanzamientos y herramientas',   color: '#5b2b96' },
  { clave: 'street', titulo: 'Streetwear y cultura',              color: '#1d7a46' },
];

// Los viernes la sección de oportunidades va la primera y con caja propia:
// es lo único del correo sobre lo que se puede actuar comprando algo.
const VIERNES = {
  clave: 'oportunidades',
  titulo: 'Oportunidades · concurso de acreedores',
  color: '#8a5a00',
  destacada: true,
};

const SECCIONES = ctx.es_viernes ? [VIERNES, ...BASE] : BASE;

// ------------------------------------------------------- leer lo que devolvió

const textoModelo = Array.isArray(respuesta.content)
  ? respuesta.content.filter((b) => b?.type === 'text').map((b) => b.text).join('\n').trim()
  : '';

let brief = null;
let degradado = '';

if (respuesta.error || !textoModelo) {
  degradado = respuesta.error?.message || respuesta.error?.type || 'la API no devolvió texto';
} else {
  const sinVallas = textoModelo.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const ini = sinVallas.indexOf('{');
  const fin = sinVallas.lastIndexOf('}');
  try {
    brief = JSON.parse(ini >= 0 && fin > ini ? sinVallas.slice(ini, fin + 1) : sinVallas);
  } catch (e) {
    degradado = `no se pudo interpretar la respuesta del modelo (${e.message})`;
  }
}

// Modo degradado: titulares crudos, sin análisis, para no perder el día.
if (!brief) {
  brief = {
    titular: 'Brief sin curar — revisa la ejecución en n8n',
    top: [],
    accion: '',
    secciones: SECCIONES.map((s) => ({
      clave: s.clave,
      items: (ctx.articulos?.[s.clave] ?? []).slice(0, 6).map((a) => ({
        t: a.t, u: a.u, f: a.f, porque: '',
      })),
    })),
  };
}

// ------------------------------------------------------------------- helpers

const esc = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const url = (u = '') => (/^https?:\/\//i.test(u) ? esc(u) : '');

const itemsDe = (clave) => {
  const s = (brief.secciones ?? []).find((x) => x.clave === clave);
  return Array.isArray(s?.items) ? s.items : [];
};

// ---------------------------------------------------------------------- HTML

const F = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

const bloqueTop = () => {
  const top = (brief.top ?? []).slice(0, 3);
  if (!top.length) return '';
  const filas = top
    .map(
      (x, i) => `
      <tr>
        <td valign="top" style="padding:0 12px 12px 0;font:700 15px/1.5 ${F};color:#c0392b;width:22px;">${i + 1}</td>
        <td valign="top" style="padding:0 0 12px 0;font:15px/1.5 ${F};color:#111;">
          <strong style="font-weight:600;">${esc(x.t ?? '')}</strong>${
            x.porque ? `<br><span style="color:#5b5b5b;font-size:14px;">${esc(x.porque)}</span>` : ''
          }
        </td>
      </tr>`,
    )
    .join('');
  return `
  <tr><td style="padding:0 28px 4px;">
    <div style="font:600 11px/1 ${F};letter-spacing:.11em;text-transform:uppercase;color:#8a8a8a;padding-bottom:14px;">Lo que importa hoy</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${filas}</table>
  </td></tr>
  <tr><td style="padding:12px 28px 0;"><div style="border-top:1px solid #eceae5;"></div></td></tr>`;
};

const bloqueSeccion = (s) => {
  const items = itemsDe(s.clave);
  if (!items.length) return '';
  const filas = items
    .map((it) => {
      const u = url(it.u);
      const titulo = esc(it.t ?? '');
      const enlazado = u
        ? `<a href="${u}" style="color:#111;text-decoration:none;border-bottom:1px solid #d9d6cf;">${titulo}</a>`
        : titulo;
      return `
      <tr><td style="padding:0 0 16px 0;font:15px/1.5 ${F};color:#111;">
        <div style="font-weight:600;">${enlazado}</div>
        ${it.porque ? `<div style="color:#5b5b5b;font-size:14px;padding-top:3px;">${esc(it.porque)}</div>` : ''}
        ${it.f ? `<div style="color:#9a9a9a;font-size:12px;padding-top:4px;">${esc(it.f)}</div>` : ''}
      </td></tr>`;
    })
    .join('');
  const cabecera = `<div style="font:600 11px/1 ${F};letter-spacing:.11em;text-transform:uppercase;color:${s.color};padding-bottom:14px;">${esc(s.titulo)}</div>`;

  if (s.destacada) {
    return `
  <tr><td style="padding:26px 28px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#fbf8f1;border:1px solid #ece2cc;">
      <tr><td style="padding:18px 18px 4px;">
        ${cabecera}
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${filas}</table>
      </td></tr>
    </table>
  </td></tr>`;
  }

  return `
  <tr><td style="padding:26px 28px 0;">
    ${cabecera}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${filas}</table>
  </td></tr>`;
};

const cuerpoSecciones = SECCIONES.map(bloqueSeccion).join('');
const vacias = SECCIONES.filter((s) => !s.destacada && !itemsDe(s.clave).length).map((s) => s.titulo);
const sinOportunidades = Boolean(ctx.es_viernes) && !itemsDe('oportunidades').length;

const bloqueAccion = () =>
  brief.accion
    ? `
  <tr><td style="padding:26px 28px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#faf7f0;border-left:3px solid #c9a227;">
      <tr><td style="padding:14px 16px;font:15px/1.5 ${F};color:#111;">
        <span style="font:600 11px/1 ${F};letter-spacing:.11em;text-transform:uppercase;color:#8a7a2a;">Acción de hoy</span><br>
        <span style="display:inline-block;padding-top:6px;">${esc(brief.accion)}</span>
      </td></tr>
    </table>
  </td></tr>`
    : '';

const avisos = [];
if (degradado) avisos.push(`Modo degradado: ${esc(degradado)}.`);
if (ctx.fuentes_ok < ctx.fuentes_total) {
  const caidas = (ctx.salud ?? []).filter((s) => !s.ok).map((s) => s.nombre);
  avisos.push(`${caidas.length} fuentes sin responder: ${esc(caidas.join(', '))}.`);
}
if (vacias.length) avisos.push(`Sin nada reseñable en: ${esc(vacias.join(', '))}.`);
if (sinOportunidades) avisos.push('Sin candidatos en concurso con encaje esta semana.');

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>Brief Cold Culture</title></head>
<body style="margin:0;padding:0;background:#f2f1ee;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(brief.titular ?? '')}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f2f1ee;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="640" style="max-width:640px;width:100%;background:#ffffff;border:1px solid #e6e4df;">

  <tr><td style="background:#111111;padding:20px 28px;">
    <div style="font:700 13px/1 ${F};letter-spacing:.16em;color:#ffffff;">BRIEF COLD CULTURE</div>
    <div style="font:13px/1 ${F};color:#9b9b9b;padding-top:7px;">${esc(ctx.fecha_larga ?? '')}</div>
  </td></tr>

  <tr><td style="padding:26px 28px 20px;">
    <div style="font:600 21px/1.35 ${F};color:#111;">${esc(brief.titular ?? '')}</div>
  </td></tr>

  ${bloqueTop()}
  ${cuerpoSecciones}
  ${bloqueAccion()}

  <tr><td style="padding:28px 28px 22px;">
    <div style="border-top:1px solid #eceae5;padding-top:14px;font:12px/1.6 ${F};color:#9a9a9a;">
      ${ctx.total} artículos de ${ctx.fuentes_ok}/${ctx.fuentes_total} fuentes en las últimas ${ctx.config?.ventana_horas ?? 30} h.
      ${avisos.length ? `<br>${avisos.join('<br>')}` : ''}
    </div>
  </td></tr>

</table>
</td></tr></table>
</body></html>`;

const texto = [
  `BRIEF COLD CULTURE — ${ctx.fecha_larga}`,
  '',
  brief.titular ?? '',
  '',
  ...SECCIONES.flatMap((s) => {
    const items = itemsDe(s.clave);
    if (!items.length) return [];
    return [
      s.titulo.toUpperCase(),
      ...items.map((it) => `- ${it.t}${it.porque ? ` — ${it.porque}` : ''}\n  ${it.u}`),
      '',
    ];
  }),
  brief.accion ? `ACCIÓN DE HOY: ${brief.accion}` : '',
].join('\n');

const titularCorto = String(brief.titular ?? '').slice(0, 90);

return [
  {
    json: {
      para: ctx.config.destinatario,
      asunto: `Brief Cold · ${ctx.fecha_corta}${titularCorto ? ` · ${titularCorto}` : ''}`,
      html,
      texto,
      degradado: Boolean(degradado),
    },
  },
];
