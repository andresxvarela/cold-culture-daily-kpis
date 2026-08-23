// Node: "Informe de fuentes"  ·  Code (Run Once for All Items)
//
// Workflow de verificación: dice qué feeds responden y cuántas entradas traen.
// Un feed OK con 0 entradas recientes no es un error (puede ser un día flojo),
// pero varios días seguidos a 0 suele significar que la URL ha cambiado.

const fuentes = $('Fuentes').all().map((i) => i.json);
const respuestas = $input.all();

const filas = fuentes.map((f, i) => {
  const r = respuestas[i]?.json ?? {};
  const cuerpo = typeof r.data === 'string' ? r.data : '';
  const esXml = /<(rss|feed|rdf:RDF)\b/i.test(cuerpo);
  const entradas = (cuerpo.match(/<(item|entry)\b/gi) ?? []).length;

  let estado;
  if (r.error) estado = 'FALLO';
  else if (!cuerpo) estado = 'VACÍO';
  else if (!esXml) estado = 'NO ES XML';
  else if (!entradas) estado = 'XML SIN ENTRADAS';
  else estado = 'OK';

  return {
    estado,
    nombre: f.nombre,
    categoria: f.categoria,
    tipo: f.tipo,
    entradas,
    bytes: cuerpo.length,
    detalle: r.error ? String(r.error.message ?? r.error).slice(0, 160) : '',
    url: f.url,
  };
});

const rotas = filas.filter((f) => f.estado !== 'OK');
filas.sort((a, b) => (a.estado === 'OK') - (b.estado === 'OK') || a.nombre.localeCompare(b.nombre));

return [
  {
    json: {
      resumen: `${filas.length - rotas.length}/${filas.length} fuentes OK`,
      a_revisar: rotas.map((f) => `${f.nombre} — ${f.estado}${f.detalle ? `: ${f.detalle}` : ''}`),
      detalle: filas,
    },
  },
];
