#!/usr/bin/env node
// Genera los ficheros .workflow.json importables en n8n a partir de fuentes.json
// y del código de src/. Fuente única de verdad: no edites los JSON a mano.
//
//   node automations/n8n/build.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const leer = (p) => readFileSync(join(AQUI, p), 'utf8');

const fuentes = JSON.parse(leer('fuentes.json'));

// El nodo "Fuentes" lleva la lista incrustada: los Code node de n8n no pueden
// leer ficheros, así que build.mjs la inyecta entre los marcadores.
const codigoFuentes = leer('src/fuentes.js').replace(
  /\/\/ __FUENTES_INICIO__[\s\S]*?\/\/ __FUENTES_FIN__/,
  '// __FUENTES_INICIO__  (generado por build.mjs — no editar aquí)\nconst CONFIG = ' +
    JSON.stringify({ fuentes: fuentes.fuentes, google_news: fuentes.google_news }, null, 2) +
    ';\n// __FUENTES_FIN__',
);

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 ColdCultureBrief/1.0';
const ACCEPT = 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.8';

const nodo = (id, name, type, typeVersion, position, parameters, extra = {}) => ({
  parameters,
  id,
  name,
  type,
  typeVersion,
  position,
  ...extra,
});

const nota = (id, position, width, height, content, color = 7) =>
  nodo(id, 'Instrucciones', 'n8n-nodes-base.stickyNote', 1, position, { content, width, height, color });

const nodoFuentes = (id, position) =>
  nodo(id, 'Fuentes', 'n8n-nodes-base.code', 2, position, { jsCode: codigoFuentes });

const nodoDescarga = (id, position) =>
  nodo(
    id,
    'Descargar feeds',
    'n8n-nodes-base.httpRequest',
    4.2,
    position,
    {
      url: '={{ $json.url }}',
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: 'User-Agent', value: UA },
          { name: 'Accept', value: ACCEPT },
        ],
      },
      options: {
        // De 6 en 6: descargar 40 feeds a la vez hace que algunos editores corten.
        batching: { batch: { batchSize: 6, batchInterval: 400 } },
        redirect: { redirect: { followRedirects: true, maxRedirects: 5 } },
        response: { response: { neverError: true, responseFormat: 'text', outputPropertyName: 'data' } },
        timeout: 20000,
      },
    },
    { alwaysOutputData: true, onError: 'continueRegularOutput' },
  );

const conexion = (destino) => ({ main: [[{ node: destino, type: 'main', index: 0 }]] });

// --------------------------------------------------------------- brief diario

const brief = {
  name: 'Brief diario — Cold Culture',
  nodes: [
    nodo('a1000000-0000-4000-8000-000000000001', 'Cada día a las 07:00', 'n8n-nodes-base.scheduleTrigger', 1.2, [-260, 300], {
      rule: { interval: [{ field: 'days', triggerAtHour: 7, triggerAtMinute: 0 }] },
    }),
    nodoFuentes('a1000000-0000-4000-8000-000000000002', [-40, 300]),
    nodoDescarga('a1000000-0000-4000-8000-000000000003', [180, 300]),
    nodo('a1000000-0000-4000-8000-000000000004', 'Preparar contexto', 'n8n-nodes-base.code', 2, [400, 300], {
      jsCode: leer('src/preparar-contexto.js'),
    }),
    nodo(
      'a1000000-0000-4000-8000-000000000005',
      'Redactar brief (Claude)',
      'n8n-nodes-base.httpRequest',
      4.2,
      [620, 300],
      {
        method: 'POST',
        url: 'https://api.anthropic.com/v1/messages',
        authentication: 'genericCredentialType',
        genericAuthType: 'httpHeaderAuth',
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: 'anthropic-version', value: '2023-06-01' },
            { name: 'content-type', value: 'application/json' },
          ],
        },
        sendBody: true,
        specifyBody: 'json',
        jsonBody: '={{ JSON.stringify($json.cuerpo) }}',
        options: {
          timeout: 300000,
          response: { response: { neverError: true } },
        },
      },
      { retryOnFail: true, maxTries: 3, waitBetweenTries: 5000, alwaysOutputData: true, onError: 'continueRegularOutput' },
    ),
    nodo('a1000000-0000-4000-8000-000000000006', 'Construir email', 'n8n-nodes-base.code', 2, [840, 300], {
      jsCode: leer('src/construir-email.js'),
    }),
    nodo('a1000000-0000-4000-8000-000000000007', 'Enviar (Gmail)', 'n8n-nodes-base.gmail', 2.1, [1060, 220], {
      resource: 'message',
      operation: 'send',
      sendTo: '={{ $json.para }}',
      subject: '={{ $json.asunto }}',
      emailType: 'html',
      message: '={{ $json.html }}',
      options: { appendAttribution: false },
    }),
    nodo(
      'a1000000-0000-4000-8000-000000000008',
      'Enviar (SMTP alternativo)',
      'n8n-nodes-base.emailSend',
      2.1,
      [1060, 400],
      {
        fromEmail: 'brief@coldcultureworldwide.com',
        toEmail: '={{ $json.para }}',
        subject: '={{ $json.asunto }}',
        emailFormat: 'html',
        html: '={{ $json.html }}',
        options: {},
      },
      { disabled: true },
    ),
    nota(
      'b1000000-0000-4000-8000-000000000001',
      [-260, -100],
      700,
      340,
      [
        '## Brief diario — Cold Culture',
        '',
        'Sale cada mañana a las **07:00 (Europe/Madrid)** con moda/negocio, suministro y política,',
        'IA y streetwear.',
        '',
        '### Antes de activarlo',
        '1. **Credencial `Header Auth`** para el nodo *Redactar brief*: nombre `x-api-key`, valor tu API key de Anthropic.',
        '2. **Credencial Gmail OAuth2** en *Enviar (Gmail)*. Si prefieres SMTP: activa el nodo alternativo y desactiva el de Gmail.',
        '3. Comprueba la **zona horaria** del workflow (Settings → Timezone = `Europe/Madrid`).',
        '4. Ejecuta primero **Verificar fuentes** para descartar feeds caídos.',
        '',
        '### Qué se toca y dónde',
        '- Destinatario, modelo y ventana de horas → nodo **Preparar contexto**, objeto `CONFIG` arriba del todo.',
        '- Fuentes → `automations/n8n/fuentes.json` en el repo + `node automations/n8n/build.mjs` + reimportar.',
        '',
        '> El nodo *Preparar contexto* recuerda los titulares ya enviados (workflow static data),',
        '> así que no repite noticias de un día para otro. Esa memoria solo se guarda en',
        '> ejecuciones de producción, no al pulsar "Test workflow".',
      ].join('\n'),
      4,
    ),
  ],
  connections: {
    'Cada día a las 07:00': conexion('Fuentes'),
    Fuentes: conexion('Descargar feeds'),
    'Descargar feeds': conexion('Preparar contexto'),
    'Preparar contexto': conexion('Redactar brief (Claude)'),
    'Redactar brief (Claude)': conexion('Construir email'),
    'Construir email': {
      main: [
        [
          { node: 'Enviar (Gmail)', type: 'main', index: 0 },
          { node: 'Enviar (SMTP alternativo)', type: 'main', index: 0 },
        ],
      ],
    },
  },
  settings: {
    executionOrder: 'v1',
    timezone: 'Europe/Madrid',
    saveDataErrorExecution: 'all',
    saveDataSuccessExecution: 'all',
    saveExecutionProgress: true,
  },
  pinData: {},
};

// ----------------------------------------------------------- verificar feeds

const verificar = {
  name: 'Verificar fuentes — Brief Cold Culture',
  nodes: [
    nodo('c1000000-0000-4000-8000-000000000001', 'Ejecutar a mano', 'n8n-nodes-base.manualTrigger', 1, [-260, 300], {}),
    nodoFuentes('c1000000-0000-4000-8000-000000000002', [-40, 300]),
    nodoDescarga('c1000000-0000-4000-8000-000000000003', [180, 300]),
    nodo('c1000000-0000-4000-8000-000000000004', 'Informe de fuentes', 'n8n-nodes-base.code', 2, [400, 300], {
      jsCode: leer('src/verificar-fuentes.js'),
    }),
    nota(
      'd1000000-0000-4000-8000-000000000001',
      [-260, 60],
      620,
      180,
      [
        '## Verificar fuentes',
        '',
        'Pulsa **Test workflow** y mira la salida del último nodo:',
        '',
        '- `resumen` → cuántas fuentes responden.',
        '- `a_revisar` → las que hay que arreglar o quitar.',
        '',
        'Arregla la URL en `automations/n8n/fuentes.json`, ejecuta `node automations/n8n/build.mjs`',
        'y vuelve a importar los dos workflows.',
      ].join('\n'),
      4,
    ),
  ],
  connections: {
    'Ejecutar a mano': conexion('Fuentes'),
    Fuentes: conexion('Descargar feeds'),
    'Descargar feeds': conexion('Informe de fuentes'),
  },
  settings: { executionOrder: 'v1', timezone: 'Europe/Madrid' },
  pinData: {},
};

// ------------------------------------------------------- relay de email

// Webhook que envía un correo HTML. Lo usa la rutina semanal de concursos, que
// corre en una sesión sin conector de Gmail y no puede enviar por su cuenta.
const relay = {
  name: 'Enviar email — relay Cold Culture',
  nodes: [
    nodo('e1000000-0000-4000-8000-000000000001', 'Webhook', 'n8n-nodes-base.webhook', 2, [-260, 300], {
      httpMethod: 'POST',
      path: 'cold-brief-email',
      authentication: 'headerAuth',
      responseMode: 'lastNode',
      options: {},
    }),
    nodo('e1000000-0000-4000-8000-000000000002', 'Validar', 'n8n-nodes-base.code', 2, [-40, 300], {
      jsCode: leer('src/validar-envio.js'),
    }),
    nodo('e1000000-0000-4000-8000-000000000003', 'Enviar (Gmail)', 'n8n-nodes-base.gmail', 2.1, [180, 220], {
      resource: 'message',
      operation: 'send',
      sendTo: '={{ $json.para }}',
      subject: '={{ $json.asunto }}',
      emailType: 'html',
      message: '={{ $json.html }}',
      options: { appendAttribution: false },
    }),
    nodo(
      'e1000000-0000-4000-8000-000000000004',
      'Enviar (SMTP alternativo)',
      'n8n-nodes-base.emailSend',
      2.1,
      [180, 400],
      {
        fromEmail: 'brief@coldcultureworldwide.com',
        toEmail: '={{ $json.para }}',
        subject: '={{ $json.asunto }}',
        emailFormat: 'html',
        html: '={{ $json.html }}',
        options: {},
      },
      { disabled: true },
    ),
    nota(
      'f1000000-0000-4000-8000-000000000001',
      [-260, 20],
      680,
      240,
      [
        '## Relay de email',
        '',
        'Recibe `POST {asunto, html}` y lo manda por correo. Lo usa la **rutina semanal de',
        'oportunidades concursales**, que corre en una sesión de Claude Code sin conector de Gmail.',
        '',
        '### Cerrado por dos sitios',
        '1. **Header Auth** en el nodo Webhook: crea la credencial (p. ej. `X-Brief-Token: <secreto largo>`).',
        '2. El **destinatario está fijado en el nodo Validar**, no se lee del payload. Aunque se filtre la',
        '   URL y el token, solo se puede escribir a Andrés — no es un relay abierto.',
        '',
        'Copia la **Production URL** del webhook y pégala en la rutina (ver',
        '`automations/claude-code/oportunidades-concursales.md`). Hay que **activar** el workflow:',
        'la URL de test solo vive un rato.',
      ].join('\n'),
      4,
    ),
  ],
  connections: {
    Webhook: conexion('Validar'),
    Validar: {
      main: [
        [
          { node: 'Enviar (Gmail)', type: 'main', index: 0 },
          { node: 'Enviar (SMTP alternativo)', type: 'main', index: 0 },
        ],
      ],
    },
  },
  settings: { executionOrder: 'v1', timezone: 'Europe/Madrid', saveDataErrorExecution: 'all' },
  pinData: {},
};

for (const [fichero, wf] of [
  ['brief-diario.workflow.json', brief],
  ['verificar-fuentes.workflow.json', verificar],
  ['enviar-email.workflow.json', relay],
]) {
  writeFileSync(join(AQUI, fichero), `${JSON.stringify(wf, null, 2)}\n`);
  console.log(`escrito ${fichero} (${wf.nodes.length} nodos)`);
}
