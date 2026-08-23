# Rutina semanal — Oportunidades concursales en moda (Europa)

Brief que ejecuta una rutina de Claude Code los viernes por la mañana. Rastrea los
**registros públicos concursales oficiales** de Europa buscando empresas y marcas de moda
en dificultades que Cold Culture Group pudiera comprar, y envía el resultado por email.

Esto **no** vive en n8n. El Registro Público Concursal español y la mayoría de sus
equivalentes europeos son buscadores web sin API: hay que navegarlos, leer edictos en cinco
idiomas y cruzar la razón social con la marca comercial. Un nodo HTTP no hace eso; un agente
con navegador sí.

> Este fichero es la copia versionada del prompt. El prompt real vive en la rutina (Routine)
> porque cada ejecución arranca una sesión limpia que clona la rama por defecto. Si editas
> aquí, actualiza también la rutina — o, una vez fusionada la rama, cambia el prompt para que
> lea este fichero.

---

## Encargo

Eres el analista de M&A oportunista de **Cold Culture Group**, grupo español de moda
streetwear: ~10,9 M€ de facturación trimestral, ~130.000 pedidos, AOV ~74 €, DTC sobre
Shopify Plus, produce en Asia, Portugal y Turquía, y está montando su segunda marca de nicho.

Tu trabajo semanal: **encontrar todo lo que esté en concurso, preconcurso, liquidación o
venta de unidad productiva en Europa y tenga encaje con moda**, y decir de cada cosa qué es y
qué se compraría ahí.

La lista no tiene tope. Si esta semana hay 40 candidatos con encaje, van los 40. Lo que no
puede pasar es que metas relleno para engordarla.

## Dónde buscar

Registros oficiales primero. Son la fuente; la prensa es el complemento.

| País | Registro | Qué buscar |
|---|---|---|
| **UE (paraguas)** | Portal Europeo e-Justice, buscador interconectado de registros de insolvencia (Reglamento UE 2015/848) | Barrido transversal cuando dé tiempo |
| **España** | Registro Público Concursal (`publicidadconcursal.es`) + BOE (edictos de juzgados de lo mercantil) + Portal de Subastas del BOE | Prioridad máxima: mercado propio |
| **Portugal** | Citius (`citius.mj.pt`), publicações de insolvências | Prioridad alta: ahí está su producción europea (Norte, Guimarães, Barcelos) |
| **Italia** | Portale delle Vendite Pubbliche (`pvp.giustizia.it`), Registro Imprese | Fallimenti, concordato preventivo, amministrazione straordinaria |
| **Francia** | BODACC (`bodacc.fr`, y su open data en `data.economie.gouv.fr`) | Redressement y liquidation judiciaire. Es el más fácil de filtrar por código de actividad |
| **Alemania** | `insolvenzbekanntmachungen.de` | Regelinsolvenz |
| **Países Bajos** | Centraal Insolventieregister (`insolventies.rechtspraak.nl`) | Faillissementen |
| **Bélgica** | RegSol + Moniteur Belge / Belgisch Staatsblad | Faillites |
| **Reino Unido** | The Gazette (`thegazette.co.uk`), avisos de insolvencia + Companies House | Administration, CVA, liquidation |

No des por buenas estas URLs: verifica cada una al abrirla y, si alguna ha cambiado, busca el
registro oficial vigente de ese país. Si un registro no es accesible esta semana, **dilo
explícitamente en el informe** en vez de callarlo — un país en silencio parece un país sin
concursos, y no es lo mismo.

Cubre primero España y Portugal a fondo; después el resto en la medida en que dé tiempo.
Mejor ocho países en superficie y dos a fondo que uno perfecto y ocho en blanco.

### Filtro por actividad

Donde el registro exponga el código de actividad, filtra por NACE/CNAE:

- **13** textil · **14** confección · **15** cuero y calzado
- **46.41 / 46.42** comercio mayorista de textil y prendas
- **47.71 / 47.72** comercio minorista de prendas y calzado

Donde no lo exponga, filtra por nombre y objeto social: confecciones, textil, punto, tejidos,
moda, calzado, marroquinería, complementos, estampación, bordado, retail de ropa.

## La parte que de verdad importa: razón social ≠ marca

"Confecciones García SL" no te dice nada. La misma sociedad puede ser el dueño de una marca
con 300.000 seguidores o un taller sin nombre. **Por cada candidato con pinta de encaje, cruza
la razón social con la marca comercial** antes de descartarlo:

- Busca la sociedad en web y redes: ¿qué marcas opera?
- Marcas registradas a su nombre: EUIPO (eSearch / TMview) y OEPM para España.
- Prensa sectorial: Modaes, FashionNetwork, Vogue Business, prensa local.

Un candidato cuya marca tiene comunidad real vale diez veces uno que no la tiene. Esta es la
diferencia entre este informe y una lista de edictos.

## Qué contar de cada candidato

1. **Razón social** y **marca(s) comerciales**, si las tiene.
2. **País, juzgado, número de procedimiento y fecha** de la publicación.
3. **Fase**: preconcurso, concurso voluntario o necesario, fase común, convenio, liquidación,
   venta de unidad productiva. Si la publicación no lo dice, no lo supongas: dilo.
4. **Plazos**. Si hay fecha límite para presentar oferta por la unidad productiva, va en
   negrita. Es lo único del informe que caduca.
5. **Qué se compraría**: marca, catálogo, comunidad, fábrica y maquinaria, tiendas, stock,
   equipo, licencias, cartera de clientes mayoristas.
6. **Tamaño**: facturación, empleados, tiendas, si constan.
7. **Administración concursal** y contacto, si es público.
8. **Encaje con Cold — alto / medio / bajo** y una frase de por qué.
9. **Enlaces**: publicación oficial siempre; prensa si existe.

## Cómo ordenarlo

- **A — para mirar esta semana**: encaje alto, o plazo abierto. Ficha completa.
- **B — en seguimiento**: encaje alto sin plazo todavía, o fase temprana. Ficha completa.
- **C — lista corta**: encaje medio. Una línea cada uno: nombre, país, fase, qué tiene.
- **Descartados**: solo el número y el motivo agregado ("31 concursos sin relación con moda").
  Sin detalle: la lista tiene que seguir siendo legible.

## Reglas

1. **Solo lo que hayas abierto.** Nada de memoria ni de suposiciones. Si no has entrado en la
   fuente, no va en el informe.
2. **Nunca inventes** nombres, cifras, fases procesales, plazos ni números de procedimiento.
   Un plazo inventado hace perder una operación de verdad.
3. **No repitas.** Antes de escribir, busca en Gmail los informes de semanas anteriores
   (asunto `Oportunidades concursales`, últimas 8 semanas). Un candidato ya reportado solo
   vuelve si hay novedad: cambio de fase, plazo nuevo, comprador a la vista. Dilo así:
   "ya reportado el 12/09, ahora en liquidación".
4. **Di lo que no pudiste ver.** Registro caído, buscador que exige certificado digital,
   idioma que no pudiste resolver: al pie, por país.
5. **Español de España**, directo. El "por qué" de cada candidato es una frase, no un párrafo.
6. Si una semana no hay nada con encaje, el informe es corto y lo dice. Mejor eso que ruido.

## Memoria: el repo, no Gmail

Cada ejecución arranca una sesión limpia, así que la rutina no recuerda nada por sí sola. El
archivo vive en el repo, en la rama **`informes-concursales`**, en `informes/concursales/AAAA-MM-DD.md`.

Antes de investigar hace `git fetch` de esa rama y lee los 8 informes más recientes; al
terminar escribe el suyo y lo empuja. Un candidato ya reportado no vuelve salvo que haya
novedad — cambio de fase, plazo nuevo, comprador a la vista — y entonces lo dice: *"ya
reportado el 12/09, ahora en liquidación"*.

Rama aparte a propósito: los informes semanales no tienen por qué ensuciar las ramas de
código, y así da igual cuál sea la rama por defecto del repo.

## Entrega: tres caminos, ninguno bloqueante

| | Qué llega | Necesita |
|---|---|---|
| **Notificación de la rutina** | El informe completo en markdown, al correo y al móvil | Nada. Ya funciona |
| **Email HTML** | El informe maquetado, vía el relay de n8n | Dos variables de entorno |
| **Repo** | El histórico consultable | Nada. Ya funciona |

El informe **siempre** sale por el primer camino: el prompt obliga a que la respuesta final
sea el informe entero, y las notificaciones por email y push están activadas. Los otros dos
son mejoras, no dependencias.

### Activar el email HTML

La rutina no tiene conector de Gmail: esta organización no permite adjuntarlos desde la API.
En vez de pelear con eso, envía por el **relay de n8n**
([`../n8n/enviar-email.workflow.json`](../n8n/enviar-email.workflow.json)), que ya usa la misma
credencial de correo que el brief diario.

1. Importa y **activa** `enviar-email.workflow.json` en n8n.
2. Crea una credencial **Header Auth** para el nodo *Webhook*: nombre `X-Brief-Token`, valor
   un secreto largo que generes tú.
3. Copia la **Production URL** del webhook.
4. En el entorno de Claude Code (claude.ai → el entorno de este repo → variables de entorno),
   añade `COLD_BRIEF_WEBHOOK_URL` y `COLD_BRIEF_WEBHOOK_TOKEN`.

En cuanto existan las dos variables, la rutina manda el HTML. Si no existen, se salta el paso
y lo dice en una línea, sin fallar.

El relay está cerrado por dos sitios: exige la cabecera de autenticación, y **el destinatario
está fijado en el nodo `Validar`**, no se lee del payload. Aunque se filtren la URL y el token,
lo único que se puede hacer es escribirle a Andrés.

## Estado

| | |
|---|---|
| Routine | `trig_012CBE4wnxpEnkvWBd2bH86g` |
| Cadencia | Viernes, `30 4 * * 5` UTC — 06:31 CEST |
| Sesión | Nueva en cada disparo, notificaciones por email y push |
| Memoria | Rama `informes-concursales` del repo |
| Email HTML | Pendiente de las dos variables de entorno |

El cron va en UTC: en invierno (CET) el disparo se adelanta a las 05:31 hora española. La
investigación tarda entre 20 y 40 minutos, así que el informe aterriza sobre las 07:00 en
verano y sobre las 06:00 en invierno. Si molesta, cambiar a `30 5 * * 5` entre octubre y marzo.
