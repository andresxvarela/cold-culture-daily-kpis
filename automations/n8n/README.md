# Brief diario — Cold Culture

Newsletter interna que llega **cada día a las 07:00 (Europe/Madrid)** por email, con cuatro
bloques:

| Bloque | Qué trae |
|---|---|
| Moda / negocio | Nacional (Modaes, FashionNetwork ES) e internacional (Vogue Business, BoF, Retail Dive, Glossy…) |
| Suministro, transporte y política | Fletes, aduanas, aranceles, huelgas y normativa textil de la UE — filtrado por impacto real en Cold |
| IA: lanzamientos y herramientas | Solo lo utilizable, con el uso concreto en Cold explicitado |
| Streetwear y cultura | Hypebeast, Highsnobiety, Complex, Sneaker News y competencia |
| **Oportunidades** *(solo viernes)* | Empresas y marcas en concurso de acreedores, preconcurso o venta de unidad productiva que Cold pudiera comprar |

Mínimo 3 noticias por sección. Corre entero en n8n: **no depende de que tu ordenador esté encendido.**

## Los viernes: oportunidades de compra

Los viernes el brief abre con una sección extra que rastrea empresas en dificultades con
encaje en moda: marcas de ropa, calzado y complementos con nombre reconocible, fábricas de
confección y punto, talleres, proveedores y retail con tiendas o stock aprovechable. De cada
candidato dice qué es la empresa, en qué fase procesal está y qué compraría Cold ahí.

Dos cosas que conviene tener claras:

- **Las 9 búsquedas de concursos solo se descargan los viernes.** El resto de días la sección
  ni existe. Lo decide el nodo *Fuentes* mirando el día de la semana en `Europe/Madrid`.
- **Es un radar de prensa, no el registro oficial.** Detecta el concurso cuando lo publica un
  medio, con su retraso. Cuando el brief señale un candidato serio, el siguiente paso es
  mirarlo en el [Registro Público Concursal](https://www.publicidadconcursal.es) y en el BOE,
  que es donde están los plazos reales para presentar oferta por una unidad productiva.

Esta es la única sección que puede salir vacía: si no hay candidatos con encaje, lo dice en el
pie y no rellena. Una lista de concursos irrelevantes es la forma más rápida de que dejes de
abrir el correo los viernes.

## Cómo funciona

```
07:00 ─► Fuentes ─► Descargar feeds ─► Preparar contexto ─► Claude ─► Construir email ─► Gmail
        (40 feeds,   (paralelo, 6 en 6)  (filtra, deduplica,   (redacta)  (HTML)
         49 viernes)                      recuerda lo enviado)
```

Tres decisiones que explican el diseño:

- **Google News como red de seguridad.** Además de los feeds de cada editor, hay 12 búsquedas
  de Google News por categoría. Si un editor cambia la URL de su RSS, la cobertura de esa
  categoría no se cae a cero mientras lo arreglas.
- **No se repite.** El nodo *Preparar contexto* guarda los titulares ya enviados en el
  *static data* del workflow y los descarta en días siguientes. Ventana de 30 h en vez de 24
  para que una ejecución que falle no deje un agujero.
- **Nunca deja de enviarse.** Si la API de Claude falla o devuelve algo que no se puede leer,
  el correo sale igualmente en modo degradado: titulares crudos agrupados por categoría, con
  el motivo del fallo en el pie. Un brief sin curar es mejor que ningún brief.

## Puesta en marcha

**1. Verifica las fuentes primero.** Las URLs de RSS caducan; conviene empezar limpio.

```bash
node scripts/check-feeds.mjs
```

Arregla o borra en `fuentes.json` lo que falle, y regenera:

```bash
node automations/n8n/build.mjs
```

**2. Importa los dos workflows** en n8n (*Workflows → Import from File*):

- `brief-diario.workflow.json` — el newsletter
- `verificar-fuentes.workflow.json` — chequeo de feeds a mano, misma comprobación desde dentro de n8n

**3. Credenciales.** Dos, y ninguna va en este repo:

| Nodo | Credencial | Cómo |
|---|---|---|
| *Redactar brief (Claude)* | **Header Auth** | Nombre `x-api-key`, valor tu API key de [console.anthropic.com](https://console.anthropic.com) |
| *Enviar (Gmail)* | **Gmail OAuth2** | Proyecto en Google Cloud con la Gmail API activada |

Si montar Gmail OAuth2 te da pereza: activa el nodo **Enviar (SMTP alternativo)**, desactiva
el de Gmail y mete una credencial SMTP normal.

**4. Comprueba la zona horaria** del workflow: *Settings → Timezone → `Europe/Madrid`*. Viene
puesta en el JSON, pero si tu n8n la sobrescribe con la del sistema, las 07:00 serán otras.

**5. Pulsa *Test workflow*** para ver el correo antes de activarlo. En modo test la memoria de
titulares no se guarda, así que puedes repetir sin quedarte sin noticias.

**6. Activa el workflow.** A partir de ahí va solo.

## Qué se toca y dónde

| Quiero cambiar… | Dónde |
|---|---|
| Destinatario, modelo, ventana de horas, nº de artículos | Nodo **Preparar contexto**, objeto `CONFIG` al principio |
| El tono, el criterio editorial o el mínimo de 3 por sección | Nodo **Preparar contexto**, constante `SYSTEM` |
| Las búsquedas de concursos de los viernes | `fuentes.json`, bloque `google_news_viernes` |
| Que la sección de oportunidades salga otro día | `src/fuentes.js`, constante `esViernes` |
| Fuentes | `fuentes.json` → `node automations/n8n/build.mjs` → reimportar |
| Hora de envío | Nodo **Cada día a las 07:00** |
| Diseño del correo | `src/construir-email.js` → `build.mjs` → reimportar |

Después de tocar cualquier cosa en `src/`, pasa las pruebas:

```bash
node automations/n8n/build.mjs && node automations/n8n/test.mjs
```

Simulan el entorno de los Code node de n8n con feeds sintéticos (RSS, Atom, uno caído, uno que
devuelve HTML) y comprueban 40 cosas en dos escenarios, día normal y viernes: parseo, filtro
temporal, deduplicado, memoria anti-repetición, reclasificación de concursos, escapado de HTML
y los dos modos degradados. También dejan el correo renderizado en un directorio temporal para
mirarlo con el navegador.

> Los `.workflow.json` están **generados**. Si los editas a mano, el siguiente `build.mjs` se
> lleva tus cambios por delante. Edita `src/` y `fuentes.json`.

## Coste

Unas 12–18k tokens de entrada y 2–4k de salida al día (los viernes, un 25% más). Con `claude-opus-5` (el que viene
configurado) salen **4–5 $ al mes**. Cambiando `CONFIG.modelo` a `claude-sonnet-5` baja a
menos de 2 $, con un brief algo menos afilado en el "por qué te importa".

## Mantenimiento

Los feeds se rompen solos con el tiempo. El pie de cada correo dice cuántas fuentes
respondieron (`38/40`) y nombra las caídas — si ves el mismo nombre tres días seguidos, pasa
el `check-feeds.mjs` y arréglalo. No hace falta vigilar nada más.
