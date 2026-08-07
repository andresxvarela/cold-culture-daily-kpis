# 03 — Arquitectura de automatización

## Principio

**Automatizar la operación, nunca la marca.**

| Se automatiza | Se mantiene humano |
|---|---|
| Reporting y alertas de KPIs | Dirección creativa y tono |
| Alta de productos y colecciones | Curación de tejidos, fits y colorways |
| Flows de email/SMS | Relación con la comunidad y los creadores |
| Sincronización de catálogos e inventario | Selección de qué producir y en qué cantidad |
| Respuestas de primer nivel de atención al cliente | Escalados y casos sensibles |
| Consolidación del P&L del grupo | Decisión de matar o escalar una marca |

Las marcas de nicho mueren cuando automatizan la segunda columna. El cliente de nicho
detecta el contenido genérico inmediatamente — es literalmente por lo que paga un
sobreprecio.

---

## Arquitectura: config-driven, una plantilla por marca

El repo pasa de "KPIs diarios de Cold Culture" a **plataforma multi-marca**:

```
cold-culture-daily-kpis/
├── brands/
│   ├── _template/brand.yml      # plantilla — copiar para cada marca nueva
│   ├── cold-culture/brand.yml
│   └── <marca-2>/brand.yml
├── docs/brand-house/            # este plan
└── scripts/                     # pipelines que iteran sobre brands/*
```

Añadir una marca = copiar `_template/brand.yml`, rellenar credenciales e IDs, commit. Todo
lo demás (reporting diario, alertas, consolidación de P&L) lo recoge automáticamente.

Ver [`brands/_template/brand.yml`](../../brands/_template/brand.yml).

---

## Stack por capa

### Storefront — Shopify Plus expansion store

**La palanca más grande del plan.** Shopify Plus incluye hasta 9 expansion stores sin
coste adicional de plan. La marca #2 hereda:

- El mismo código de tema (un repo, ramas o directorios por marca)
- Tokens de marca (color, tipografía, radios, copy) desde `brand.yml`
- Checkout, impuestos, zonas de envío y configuración legal ya resueltos

Coste marginal de infraestructura de storefront: **≈ €0**.

### CRM — Klaviyo, cuenta separada

Cuenta nueva obligatoria (deliverability y RGPD, ver doc 01 §4), pero la estructura se
clona vía API desde la de Cold Culture:

**Los 8 flows del día 1:**

1. Bienvenida / captación de lista (3 emails)
2. Carrito abandonado (3 pasos, email + SMS)
3. Checkout abandonado
4. Navegación abandonada
5. Post-compra / confirmación de pedido
6. Solicitud de reseña (T+14 desde entrega)
7. Winback (T+60 sin compra)
8. Back in stock

Los templates se clonan y se re-tematizan desde `brand.yml`. **El copy se reescribe a
mano** — es la parte de marca.

**Crítico:** el warm-up del dominio de envío tarda ~4 semanas. Por eso está en la semana 3
del plan, no en la 11.

### Datos — Triple Whale, shop separada

Shop separada por marca para tener P&L limpio. La consolidación del grupo se hace en este
repo agregando las shops.

### Brief diario automatizado

Cron → Triple Whale (KPIs por marca) → dos salidas en Slack:

- `#kpis-<marca>` — brief por marca: ventas, pedidos, AOV, ad spend, blended ROAS, MER,
  stock bajo, top SKUs
- `#kpis-grupo` — consolidado del grupo con contribución por marca

**Alertas, no dashboards.** Un dashboard que hay que abrir no se abre. Reglas de alerta
por marca definidas en `brand.yml`: caída de ventas >30% vs. media 7d, ROAS por debajo del
umbral 3 días seguidos, stock por debajo de X días de cobertura.

### Merch ops

Alta de productos vía API de Shopify desde una hoja de cálculo o CSV del tech pack:
títulos, variantes, precios, tallas, colecciones y tags generados por script. Evita el
cuello de botella de dar de alta 10 SKUs × 5 tallas × 3 colores a mano en cada drop.

### Investigación de mercado — Particl

Datos reales de ventas y precios de competidores para: validar el nicho (semana 1), fijar
precios, y detectar qué categorías crecen antes de comprometer producción del drop 2.

### Wiki — Notion

Una base de datos por marca: brand book, tech packs, proveedores, calendario de drops,
retrospectivas. Es lo que hace que la marca #3 no empiece de cero.

---

## Atención al cliente

Mismo equipo, misma herramienta, **buzón e identidad separados**. Macros clonadas y
re-tematizadas. Un agente de primer nivel puede resolver estado de pedido, cambios de
talla y devoluciones; todo lo demás escala a humano con contexto.

---

## Orden de implementación

| Fase | Qué | Cuándo |
|---|---|---|
| 1 | Refactor del repo a multi-marca + `brand.yml` de Cold Culture | Semana 1–2 |
| 2 | Brief diario multi-marca en Slack | Semana 3–4 |
| 3 | Clonado de flows de Klaviyo por API | Semana 6–7 |
| 4 | Script de alta masiva de productos | Semana 7–8 |
| 5 | Consolidación de P&L del grupo | Semana 10–12 |
| 6 | Alertas por umbral en `brand.yml` | Post-lanzamiento |

La fase 1 se hace **antes** de que exista la marca #2, con Cold Culture como única marca.
Así el refactor se valida contra datos reales y la marca #2 nace ya dentro del sistema.
