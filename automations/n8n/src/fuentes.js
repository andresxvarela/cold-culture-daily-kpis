// Node: "Fuentes"  ·  Code (Run Once for All Items)
//
// Emite un item por feed a descargar. La lista NO se edita aquí:
// se edita en automations/n8n/fuentes.json y se regenera con `node automations/n8n/build.mjs`.

// __FUENTES_INICIO__
const CONFIG = {};
// __FUENTES_FIN__

// Google News es la red de seguridad: si un feed de editor cambia de URL o se cae,
// las búsquedas siguen trayendo cobertura de esa categoría.
const googleNews = (q, idioma) => {
  const loc = idioma === 'es'
    ? 'hl=es&gl=ES&ceid=ES:es'
    : 'hl=en-US&gl=US&ceid=US:en';
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:2d`)}&${loc}`;
};

const items = [];

for (const f of CONFIG.fuentes) {
  items.push({ json: { nombre: f.nombre, categoria: f.categoria, peso: f.peso, url: f.url, tipo: 'directo' } });
}

for (const g of CONFIG.google_news) {
  items.push({
    json: {
      nombre: `Google News · ${g.q.slice(0, 40)}`,
      categoria: g.categoria,
      peso: g.peso,
      url: googleNews(g.q, g.idioma),
      tipo: 'google',
    },
  });
}

return items;
