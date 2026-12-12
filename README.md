# Cero Confianza

**ES** · Juego web por turnos donde **tú eres la vulnerabilidad**. Recorre un sistema real, aprovecha las defensas mal implementadas y entiende por qué fallaron. Después, elige el arreglo correcto y mira cómo la vulnerabilidad se estrella.
**EN** · A turn-based web game where **you are the vulnerability**. Travel through a real system, slip past badly implemented defenses and learn why they failed. Then pick the right fix and watch the vulnerability crash.

Hackathon AWS desde Cero (Código Facilito × AWS) · Reto 4: Videojuegos

> Estado / Status: en desarrollo / in development.

## Jugar / Play

Demo: _URL pendiente / pending_

## Niveles / Levels (OWASP Top 10:2025)

| Nivel / Level                     | Categoría / Category                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| La comilla que cambió la consulta | A05 Inyección / Injection                                                                              |
| La factura de otra persona        | A01 Control de acceso roto / Broken Access Control                                                     |
| El paquete con nombre parecido    | A03 Fallas en la cadena de suministro / Software Supply Chain Failures (pasada de ataque / attack run) |

## Cómo se juega / How it works

1. **Pasada de ataque / Attack run:** las defensas fallan y la vulnerabilidad gana; cada nodo explica por qué. / Defenses fail and the vulnerability wins; each node explains why.
2. **Pasada de defensa / Defense run:** eliges el arreglo; si es falso, la vulnerabilidad vuelve a pasar. / You pick the fix; a fake fix lets the vulnerability through again.

## Arquitectura en AWS / AWS architecture

_Diagrama pendiente / Diagram pending_

- **Amazon CloudFront + S3 (privado, OAC):** entrega del juego con CSP y cabeceras de seguridad. / Game delivery with CSP and security headers.
- **Amazon API Gateway (HTTP API):** límites de peticiones por ruta. / Per-route throttling.
- **AWS Lambda:** recalcula el puntaje rejugando tus movimientos; nunca confía en el cliente. / Recomputes the score by replaying your moves; never trusts the client.
- **Amazon DynamoDB:** ranking y sesiones de un solo uso con escrituras condicionales. / Leaderboard and single-use sessions with conditional writes.
- **AWS Secrets Manager:** clave de firma de sesiones. / Session signing key.
- **Amazon Polly:** narración en español generada en el build. / Spanish narration generated at build time.
- **Amazon Bedrock (Nova Lite) + Guardrails:** "Pregúntale al auditor", limitado al texto oficial de cada nodo; la IA explica, no decide. / "Ask the auditor", limited to each node's official text; AI explains, never decides.
- **Amazon CloudWatch:** dashboard de partidas, rechazos antitrampas y latencia. / Dashboard of runs, anti-cheat rejections and latency.
- **AWS CDK:** toda la infraestructura como código. / All infrastructure as code.

## El juego aplica lo que enseña / The game practices what it teaches

_Pendiente: validación en servidor, mínimo privilegio, lockfile e `ignore-scripts`. / Pending: server-side validation, least privilege, lockfile and `ignore-scripts`._

## Resultados medidos / Measured results

_Pendiente: prueba de juego (quiz antes/después), tamaño del bundle, tiempo a la primera lección, costo por 1.000 jugadores. / Pending: playtest (pre/post quiz), bundle size, time to first lesson, cost per 1,000 players._

## Desarrollo local / Local development

_Pendiente / Pending_

## Límites / Limits

- Los ataques se muestran de forma conceptual; no hay payloads listos para usar. / Attacks are conceptual; no ready-to-use payloads.
- Solo alias anónimos; no se guardan datos personales. / Anonymous aliases only; no personal data stored.

## Licencia / License

Apache-2.0
