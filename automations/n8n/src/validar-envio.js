// Node: "Validar"  ·  Code (Run Once for All Items)
//
// El webhook envía correo, así que es un relay: hay que cerrarlo.
// El destinatario está fijado aquí y se ignora lo que venga en el payload —
// aunque alguien consiga la URL y la cabecera, solo puede escribirle a Andrés.

const DESTINO = 'andres@coldcultureworldwide.com';

const b = $input.first().json?.body ?? {};

const html = String(b.html ?? '');
if (html.length < 20) throw new Error('El campo "html" viene vacío o es demasiado corto.');
if (html.length > 900000) throw new Error(`El campo "html" ocupa ${html.length} bytes; el tope son 900 KB.`);

const asunto = String(b.asunto ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200) || 'Informe Cold Culture';

return [{ json: { para: DESTINO, asunto, html, bytes: html.length, recibido: new Date().toISOString() } }];
