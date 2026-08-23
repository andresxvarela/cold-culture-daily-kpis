// Node: "Preparar contexto"  ·  Code (Run Once for All Items)
//
// Parsea los feeds descargados, se queda con lo publicado en las últimas horas,
// elimina lo ya enviado en días anteriores, y construye el cuerpo de la llamada
// a la API de Claude. Aquí está toda la configuración editable del brief.

const CONFIG = {
  // A quién se envía. Varios destinatarios separados por coma.
  destinatario: 'andres@coldcultureworldwide.com',
  remitente_nombre: 'Brief Cold Culture',
  zona: 'Europe/Madrid',

  // Modelo. Si lo cambias a un modelo anterior a la familia 4.6,
  // borra también `output_config` en el cuerpo (se rechaza con 400).
  modelo: 'claude-opus-5',
  esfuerzo: 'medium',

  // Cuántas horas hacia atrás se miran. 30 en vez de 24 para que una ejecución
  // que falle o llegue tarde no deje un agujero de noticias.
  ventana_horas: 30,

  // Techo de artículos que van al modelo por categoría, ya ordenados por
  // relevancia. Subirlo cuesta tokens y no mejora el brief.
  max_por_categoria: 25,

  // Cuántos enlaces recuerda para no repetirse. ~5 días de histórico.
  max_memoria: 600,
};

// ---------------------------------------------------------------- utilidades

const limpiar = (s = '') =>
  String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

const etiqueta = (xml, nombre) => {
  const m = xml.match(new RegExp(`<${nombre}[^>]*>([\\s\\S]*?)</${nombre}>`, 'i'));
  return m ? limpiar(m[1]) : '';
};

// RSS usa <link>url</link>; Atom usa <link href="url"/>.
const enlace = (xml) => {
  const rss = xml.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
  if (rss && rss[1].trim()) return limpiar(rss[1]);
  const atom = xml.match(/<link[^>]*href=["']([^"']+)["']/i);
  return atom ? limpiar(atom[1]) : '';
};

const fechaDe = (xml) => {
  for (const t of ['pubDate', 'published', 'updated', 'dc:date']) {
    const v = etiqueta(xml, t);
    if (!v) continue;
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
};

const entradas = (xml) => {
  const out = [];
  const re = /<(item|entry)\b[\s\S]*?<\/\1>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) out.push(m[0]);
  return out;
};

// Google News añade " - Editor" al título; molesta para deduplicar.
const tituloLimpio = (t) => t.replace(/\s+[-–—]\s+[^-–—]{2,40}$/, '').trim();

const clave = (t) =>
  tituloLimpio(t)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 9)
    .join(' ');

// ------------------------------------------------------------------- proceso

const fuentes = $('Fuentes').all().map((i) => i.json);
const respuestas = $input.all();
const ahora = Date.now();
const limite = ahora - CONFIG.ventana_horas * 3600 * 1000;

const memoria = $getWorkflowStaticData('global');
if (!Array.isArray(memoria.enviados)) memoria.enviados = [];
const yaEnviado = new Set(memoria.enviados);

const salud = [];
const vistos = new Set();
const porCategoria = { moda: [], supply: [], ia: [], street: [] };

for (let i = 0; i < fuentes.length; i++) {
  const fuente = fuentes[i];
  const cuerpo = respuestas[i]?.json?.data;
  const fallo = respuestas[i]?.json?.error;

  // Una página de error HTML no es un feed: sin raíz <rss>/<feed>/<rdf:RDF> se descarta.
  const esFeed = typeof cuerpo === 'string' && /<(rss|feed|rdf:RDF)\b/i.test(cuerpo);
  if (fallo || !esFeed) {
    salud.push({ nombre: fuente.nombre, ok: false, n: 0 });
    continue;
  }

  const brutas = entradas(cuerpo);
  let usados = 0;

  for (const e of brutas) {
    const titulo = etiqueta(e, 'title');
    const url = enlace(e);
    if (!titulo || !url || titulo.length < 15) continue;

    const fecha = fechaDe(e);
    if (!fecha || fecha.getTime() < limite || fecha.getTime() > ahora + 6 * 3600 * 1000) continue;

    const k = clave(titulo);
    if (!k || vistos.has(k) || yaEnviado.has(k)) continue;
    vistos.add(k);

    const desc =
      etiqueta(e, 'description') ||
      etiqueta(e, 'summary') ||
      etiqueta(e, 'content:encoded') ||
      etiqueta(e, 'content');

    (porCategoria[fuente.categoria] ||= []).push({
      t: tituloLimpio(titulo).slice(0, 200),
      u: url,
      f: fuente.nombre.startsWith('Google News') ? 'Google News' : fuente.nombre,
      d: desc.slice(0, 320),
      ts: fecha.getTime(),
      p: fuente.peso,
    });
    usados++;
  }

  salud.push({ nombre: fuente.nombre, ok: true, n: usados });
}

// Orden: primero peso de la fuente, después recencia. Y recorte por categoría.
let total = 0;
const clavesNuevas = [];
for (const cat of Object.keys(porCategoria)) {
  porCategoria[cat].sort((a, b) => b.p - a.p || b.ts - a.ts);
  porCategoria[cat] = porCategoria[cat].slice(0, CONFIG.max_por_categoria);
  total += porCategoria[cat].length;
  for (const a of porCategoria[cat]) clavesNuevas.push(clave(a.t));
}

memoria.enviados = [...memoria.enviados, ...clavesNuevas].slice(-CONFIG.max_memoria);

// ------------------------------------------------------------------- prompt

const fechaLarga = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: CONFIG.zona,
}).format(new Date(ahora));

const fechaCorta = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: CONFIG.zona,
}).format(new Date(ahora));

const SYSTEM = `Eres el analista de negocio de Cold Culture Group, un grupo español de moda streetwear.

CONTEXTO DEL NEGOCIO
- Streetwear DTC, vende sobre todo en España y resto de la UE. Facturación del orden de 10,9 M€ por trimestre, ~130.000 pedidos, AOV real ~74 €, margen bruto ~54%.
- Stack: Shopify Plus (con expansion stores), Klaviyo, Triple Whale, Meta/TikTok/Google Ads, 3PL externo.
- Importa producto de Asia, Portugal y Turquía. Le afectan aranceles, aduanas, fletes, huelgas de transporte y normativa textil de la UE.
- Está montando una segunda marca de nicho, así que le interesan movimientos de marcas emergentes y de nicho, no solo de los gigantes.

TU TRABAJO
Convertir el material de abajo en un brief que se lee en tres minutos mientras se desayuna. Señal, no ruido.

REGLAS
1. Usa ÚNICAMENTE los artículos que te doy. No añadas nada de tu conocimiento previo. No inventes cifras, fechas ni titulares.
2. Copia las URLs literalmente, sin modificarlas.
3. Cada entrada lleva un "porqué" concreto para Cold Culture: qué cambia, qué habría que mirar o decidir. Nada de "es relevante para el sector". Si no sabes decir por qué le importa a Cold, la noticia no entra.
4. Descarta: notas de prensa sin contenido, listículos, guías de compra, refritos, y lanzamientos de producto sin ángulo de negocio.
5. En "Cadena de suministro, transporte y política" filtra duro: solo entra lo que plausiblemente toque costes, plazos, aduanas o normativa de una marca de ropa española que importa. La geopolítica genérica no entra.
6. En "IA" prioriza herramientas y lanzamientos utilizables ya, y di para qué los usaría Cold en concreto (creatividades de paid, fichas de producto, atención al cliente, previsión de stock, análisis de datos). Los papers y el ruido de valoraciones no entran.
7. Cada sección lleva un MÍNIMO de 3 entradas y un máximo de 6. Si no encuentras 3 que superen el listón, baja el listón y coge las mejores que queden del material de esa sección: prefiero tres noticias flojas a una sección vacía. Lo que no puedes hacer nunca es inventarte una noticia, ni moverla de la sección en la que te la doy. Si el material de una sección trae menos de 3 artículos en total, devuelve todos los que haya.
8. Español de España, directo, sin lenguaje corporativo. Titulares en minúscula salvo nombres propios.

FORMATO DE SALIDA
Responde SOLO con un objeto JSON válido, sin texto antes ni después, sin bloques de código. Esquema exacto:
{
  "titular": "una frase con lo más importante del día, máx 90 caracteres",
  "top": [{"t": "titular corto", "porque": "una frase"}],
  "secciones": [
    {"clave": "moda",   "items": [{"t": "...", "u": "https://...", "f": "fuente", "porque": "..."}]},
    {"clave": "supply", "items": []},
    {"clave": "ia",     "items": []},
    {"clave": "street", "items": []}
  ],
  "accion": "una sola acción concreta para hoy, o cadena vacía si hoy no hay ninguna que lo merezca"
}
"top": máximo 3 entradas, lo verdaderamente importante. Puede repetir noticias que también aparecen en las secciones.
"items": de 3 a 6 por sección. "porque": máximo 220 caracteres.
Incluye siempre las cuatro secciones en ese orden.`;

const bloque = (cat) =>
  porCategoria[cat]
    .map((a, n) => `[${n + 1}] ${a.t}\nfuente: ${a.f} | url: ${a.u}\n${a.d}`)
    .join('\n\n') || '(sin artículos hoy)';

const USER = `Fecha: ${fechaLarga}.

=== MODA / NEGOCIO ===
${bloque('moda')}

=== CADENA DE SUMINISTRO, TRANSPORTE Y POLÍTICA ===
${bloque('supply')}

=== IA: LANZAMIENTOS Y HERRAMIENTAS ===
${bloque('ia')}

=== STREETWEAR Y CULTURA ===
${bloque('street')}`;

return [
  {
    json: {
      config: CONFIG,
      fecha_larga: fechaLarga,
      fecha_corta: fechaCorta,
      total,
      salud,
      fuentes_ok: salud.filter((s) => s.ok).length,
      fuentes_total: salud.length,
      articulos: porCategoria,
      cuerpo: {
        model: CONFIG.modelo,
        max_tokens: 16000,
        output_config: { effort: CONFIG.esfuerzo },
        system: SYSTEM,
        messages: [{ role: 'user', content: USER }],
      },
    },
  },
];
