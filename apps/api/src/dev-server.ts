// Servidor LOCAL de desarrollo y pruebas e2e: mismos handlers que la Lambda, almacén en memoria y
// tutor simulado (sin AWS). Nunca se despliega. Uso: npm run dev -w @cero-confianza/api
import { createServer } from 'node:http';
import { handleAsk, type Tutor } from './ask.js';
import { handle, MAX_BODY_BYTES, realDeps } from './handlers.js';
import { MemoryStore } from './memory-store.js';

const port = Number(process.env['PORT'] ?? 8787);
const origin = process.env['ALLOWED_ORIGIN'] ?? 'http://127.0.0.1:5173';
const deps = realDeps(
  new MemoryStore(),
  Buffer.from('clave-solo-para-desarrollo-local-0123456789'),
);
deps.logError = (e) => console.error('error interno:', e instanceof Error ? e.name : e);

// Tutor simulado: bloquea lo que pida payloads, como lo haría el Guardrail real.
const fakeTutor: Tutor = {
  answer: async ({ question }) =>
    /payload|exploit/i.test(question)
      ? { text: 'No puedo responder eso. La fuente oficial es OWASP.', blocked: true }
      : {
          text: 'Respuesta simulada (sin Bedrock): revisa el texto del panel y la fuente oficial.',
          blocked: false,
        },
};

createServer(async (req, res) => {
  const cors = {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST',
  };
  if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY_BYTES + 1) break;
    chunks.push(c as Buffer);
  }
  const raw = chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined;
  const path = new URL(req.url ?? '/', 'http://x').pathname;
  const request = { method: req.method ?? 'GET', path, body: raw };
  const r =
    path === '/ask'
      ? await handleAsk(request, deps, fakeTutor, 'dev')
      : await handle(request, deps, 'dev');
  res
    .writeHead(r.status, { ...cors, 'content-type': 'application/json' })
    .end(JSON.stringify(r.body));
}).listen(port, '127.0.0.1', () =>
  console.log(`API local en http://127.0.0.1:${port} (origen permitido: ${origin})`),
);
