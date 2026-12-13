# Cero Confianza

**ES** · Juego web por turnos donde **tú eres la vulnerabilidad**. Recorre un sistema real, aprovecha las defensas mal implementadas y entiende por qué fallaron. Después, elige el arreglo correcto y mira cómo la vulnerabilidad se estrella.
**EN** · A turn-based web game where **you are the vulnerability**. Travel through a real system, slip past badly implemented defenses and learn why they failed. Then pick the right fix and watch the vulnerability crash.

Hackathon AWS desde Cero (Código Facilito × AWS) · Reto 4: Videojuegos

> Estado / Status: en desarrollo / in development.

## Jugar / Play

Demo: _URL pendiente / pending_

## Niveles / Levels (OWASP Top 10:2025)

| Nivel / Level                     | Categoría / Category                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| La comilla que cambió la consulta | A05 Inyección / Injection                                                                                           |
| La factura de otra persona        | A01 Control de acceso roto / Broken Access Control                                                                  |
| El paquete con nombre parecido    | A03 Fallas en la cadena de suministro / Software Supply Chain Failures (ataque y defensa / attack and defense runs) |

## Cómo se juega / How it works

1. **Pasada de ataque / Attack run:** las defensas fallan y la vulnerabilidad gana; cada nodo explica por qué. / Defenses fail and the vulnerability wins; each node explains why.
2. **Pasada de defensa / Defense run:** eliges el arreglo; si es falso, la vulnerabilidad vuelve a pasar. / You pick the fix; a fake fix lets the vulnerability through again.

## Arquitectura en AWS / AWS architecture

```mermaid
flowchart LR
  P[Jugador / Player] --> CF[CloudFront + Response Headers Policy]
  CF -->|OAC| S3[(S3 privado)]
  P -->|HTTPS| APIGW[API Gateway HTTP API<br/>throttling por ruta]
  APIGW --> L1[Lambda ranking]
  APIGW --> L2[Lambda tutor]
  L1 --> DDB[(DynamoDB<br/>TTL + escritura condicional)]
  L1 --> SSM[SSM SecureString<br/>clave HMAC]
  L2 --> BR[Bedrock Nova Lite<br/>+ Guardrails]
  L1 & L2 --> CW[CloudWatch<br/>EMF + alarmas + dashboard]
```

- **Amazon CloudFront + S3 (privado, OAC):** entrega del juego con CSP y cabeceras de seguridad. / Game delivery with CSP and security headers.
- **Amazon API Gateway (HTTP API):** límites de peticiones por ruta. / Per-route throttling.
- **AWS Lambda:** recalcula el puntaje rejugando tus movimientos; nunca confía en el cliente. / Recomputes the score by replaying your moves; never trusts the client.
- **Amazon DynamoDB:** ranking y sesiones de un solo uso con escrituras condicionales. / Leaderboard and single-use sessions with conditional writes.
- **AWS Systems Manager Parameter Store (SecureString):** clave de firma de sesiones, creada fuera del código. / Session signing key, created outside the code.
- **Amazon Polly:** narración en español (voz Mia, es-MX) generada en el build. / Spanish narration generated at build time.
- **Amazon Bedrock (Nova Lite) + Guardrails:** "Pregúntale al auditor", limitado al texto oficial de cada nodo; la IA explica, no decide. / "Ask the auditor", limited to each node's official text; AI explains, never decides.
- **Amazon CloudWatch:** dashboard de partidas, rechazos antitrampas y latencia. / Dashboard of runs, anti-cheat rejections and latency.
- **AWS CDK:** toda la infraestructura como código. / All infrastructure as code.

## El juego aplica lo que enseña / The game practices what it teaches

- El servidor nunca guarda un puntaje del cliente: rejuega tus movimientos con el mismo núcleo y recalcula. / The server never stores a client score: it replays your moves with the same core.
- Tokens HMAC con comparación en tiempo constante y sesiones de un solo uso. / HMAC tokens, constant-time compare, one-time sessions.
- Validación con zod en cada cuerpo; textos de jugadores solo como texto, nunca HTML. / zod on every body; player text is rendered as text only.
- Mínimo privilegio por función, bucket privado, lockfile y `npm ci --ignore-scripts`. / Least privilege per function, private bucket, lockfile and `--ignore-scripts`.

## Resultados medidos / Measured results

- Bundle del juego: 404 KB de JavaScript comprimido (gzip) más 34 KB de tipografía, medido con `vite build`. / Game bundle: 404 KB of gzipped JavaScript plus a 34 KB font, measured with `vite build`.
- Tiempo a la primera lección (primer panel educativo, solo con teclado): 7,3 a 7,8 s en 3 corridas con red 4G simulada (1,6 Mbps, 150 ms) y CPU 4× más lenta; el lienzo aparece a los 3,2 s y se transfieren 430 KB. Es una cota superior: incluye esperas fijas del script y la animación de la primera jugada, que se puede saltar. Método: `apps/game/perf.mjs`. / Time to first lesson: 7.3 to 7.8 s over 3 runs on simulated 4G and 4× CPU slowdown; canvas at 3.2 s, 430 KB transferred; an upper bound including scripted waits and the first move's skippable animation. Method: `apps/game/perf.mjs`.
- Costo estimado por 1.000 jugadores: ≈ 0,8 USD con uso típico del tutor (3 preguntas por jugador) y ≈ 6,6 USD en el máximo permitido (10 preguntas por nivel); el tutor domina el costo. Es una estimación con precios públicos de 2024 y 2025 aún no contrastados con la página vigente. / Estimated cost per 1,000 players: ≈ USD 0.8 typical, ≈ USD 6.6 at the allowed maximum; the tutor dominates. An estimate using 2024 and 2025 public prices, not yet checked against the current pricing page.
- _Pendiente: prueba de juego (quiz antes/después). / Pending: playtest (pre/post quiz)._

## Desarrollo local / Local development

```
npm ci --ignore-scripts
npm run dev -w @cero-confianza/game      # juego en modo local, sin API / local mode, no API
npm run dev -w @cero-confianza/api       # API local en :8787 (VITE_API_URL=http://127.0.0.1:8787)
npm test && npm run lint && npm run typecheck
```

## Límites / Limits

- Los ataques se muestran de forma conceptual; no hay payloads listos para usar. / Attacks are conceptual; no ready-to-use payloads.
- Solo alias anónimos; no se guardan datos personales. / Anonymous aliases only; no personal data stored.

## Licencia / License

Apache-2.0
