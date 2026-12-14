# Cero Confianza

Juego web por turnos, en español, donde **tú eres la vulnerabilidad**. Recorres un sistema, pasas por defensas mal implementadas y ves por qué fallaron. Después cambias de lado: eliges el arreglo y compruebas si la detiene.

**[Jugar ahora](https://dbcr4iwvl0pv8.cloudfront.net)** · sin registro, en el navegador, con teclado, ratón o pantalla táctil · [English](#english)

![Panel del juego: la vulnerabilidad cruzó un registro que arma consultas uniendo texto y el panel explica la debilidad, por qué falló y cómo debe funcionar](.github/juego.png)

Proyecto para el Hackathon AWS desde Cero (Código Facilito × AWS), Reto 4: Videojuegos.

## Qué problema resuelve

El OWASP Top 10 se suele aprender como una lista de definiciones. Aquí cada categoría es un recorrido: ves qué defensa concreta falla, dónde está dentro del sistema y qué cambio la corrige. Está pensado para estudiantes y desarrolladores que empiezan en seguridad.

## Cómo se juega

1. **Pasada de ataque.** Examina los objetos de cada habitación y elige cómo cruzar la defensa. Al pasar, un panel explica la debilidad, por qué falló y cómo debe funcionar, con enlace a la fuente de OWASP.
2. **Pasada de defensa.** Elige el arreglo. Si es falso, como escapar las comillas a mano, la vulnerabilidad vuelve a pasar y el juego explica por qué.
3. **Ranking.** Cada acierto suma 100 puntos y cada error resta 40. Con tres errores en una pasada salta la alarma y pierdes.

Si queda una duda, «Pregúntale al auditor» responde a partir del texto de esa habitación.

## Niveles (OWASP Top 10:2025)

| Nivel                             | Categoría                                 |
| --------------------------------- | ----------------------------------------- |
| La factura de otra persona        | A01 Control de acceso roto                |
| El servidor que salió de fábrica  | A02 Configuración de seguridad incorrecta |
| El paquete con nombre parecido    | A03 Fallas en la cadena de suministro     |
| La comilla que cambió la consulta | A05 Inyección                             |
| La lista de claves filtradas      | A07 Fallas de autenticación               |

Los cinco tienen pasada de ataque y de defensa. Los ataques son conceptuales: no hay cargas listas para usar.

## Arquitectura en AWS

```mermaid
flowchart LR
  P[Jugador] --> CF[CloudFront<br/>CSP y cabeceras]
  CF -->|OAC| S3[(S3 privado)]
  P -->|HTTPS| APIGW[API Gateway<br/>límite por ruta]
  APIGW --> L1[Lambda ranking]
  APIGW --> L2[Lambda tutor]
  L1 --> DDB[(DynamoDB<br/>TTL y escritura condicional)]
  L2 --> DDB
  L1 --> SSM[Parameter Store<br/>clave HMAC]
  L2 --> SSM
  L2 --> BR[Bedrock Nova Lite<br/>con Guardrails]
  L1 & L2 --> CW[CloudWatch<br/>métricas, alarmas y panel]
  PO[Polly, en el build] -.-> S3
```

| Servicio               | Para qué se usa                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| CloudFront y S3        | Entregan el juego. El bucket es privado y solo CloudFront lo lee (OAC); la CSP no admite código en línea |
| API Gateway (HTTP API) | Límite de peticiones por ruta y CORS solo para el sitio                                                  |
| Lambda                 | Dos funciones con permisos separados: ranking y tutor                                                    |
| DynamoDB               | Ranking y sesiones de un solo uso, con escrituras condicionales y caducidad (TTL)                        |
| Parameter Store        | Clave que firma las sesiones, como SecureString y fuera del código                                       |
| Bedrock y Guardrails   | Tutor con Nova Lite. Explica; nunca decide el puntaje ni el avance                                       |
| Polly                  | Narración en español generada antes de publicar (voz Mia)                                                |
| CloudWatch             | Partidas, rechazos por motivo y latencia, con alarmas                                                    |
| Budgets                | Avisos de gasto                                                                                          |
| CDK                    | Define la infraestructura como código                                                                    |

## El juego aplica lo que enseña

- **No confía en el cliente.** El servidor vuelve a jugar tus movimientos con el mismo motor del navegador y guarda su propio cálculo. Si envías 999999, lo ignora.
- **Una sesión, un envío.** Cada partida lleva un token firmado (HMAC-SHA256) que caduca a los 30 minutos. Reenviarlo devuelve un 409.
- **Valida toda entrada.** Esquema en cada cuerpo, máximo 500 jugadas, y los textos de jugadores se muestran siempre como texto.
- **Mínimo privilegio.** Cada Lambda accede solo a lo que usa.
- **Cuida sus dependencias.** Lockfile, instalación sin scripts, `npm audit`, gitleaks y Semgrep en CI.
- **No guarda datos personales.** Solo un alias.

## Resultados medidos

- **Ranking:** la mitad de las consultas respondió en 160 ms o menos y el 95 % en 378 ms o menos, medido de extremo a extremo (100 consultas, 13 de diciembre de 2026).
- **Peso:** 412 KB de JavaScript comprimido con gzip y 34 KB de tipografía.
- **Carga:** el menú aparece en unos 4 segundos con una red lenta simulada (1,6 Mbps, 150 ms de latencia) y un procesador 4 veces más lento, con 457 KB transferidos (3 mediciones en el sitio publicado, 14 de diciembre de 2026, `apps/game/perf.mjs`).
- **Costo estimado:** unos 2,6 USD por cada 1.000 jugadores si cada uno hace 3 preguntas al tutor. El máximo permitido, 10 preguntas en cada uno de los 5 niveles, costaría unos 43 USD. El tutor concentra casi todo el gasto y se puede apagar. Calculado con los precios de AWS para us-east-2 del 1 de diciembre de 2026, sin contar la capa gratuita ni la entrega por CloudFront.
- **Pruebas:** 231 pruebas automáticas, incluidas 1.500 partidas al azar por nivel que comprueban que ninguna queda atascada.

## Desarrollo local

Requiere Node.js 22.12 o superior. No hace falta una cuenta de AWS para jugar ni para correr las pruebas.

```sh
npm ci --ignore-scripts
npm run dev -w @cero-confianza/game       # juego en modo local, sin ranking ni tutor
npm test && npm run lint && npm run typecheck
```

Para probar el ranking en tu equipo, abre dos terminales:

```sh
PORT=8788 ALLOWED_ORIGIN=http://127.0.0.1:5174 npm run dev -w @cero-confianza/api
VITE_API_URL=http://127.0.0.1:8788 npm run dev -w @cero-confianza/game -- --host 127.0.0.1 --port 5174
```

| Carpeta         | Contenido                                                |
| --------------- | -------------------------------------------------------- |
| `packages/core` | Reglas y puntaje: puro y determinista, sin Phaser ni AWS |
| `apps/game`     | Juego (Phaser 4, TypeScript, Vite)                       |
| `apps/api`      | Funciones Lambda                                         |
| `levels`        | Los niveles, como datos validados con un esquema         |
| `infra`         | Infraestructura con AWS CDK                              |
| `scripts`       | Generación de la narración con Polly                     |

## Desplegar en tu cuenta de AWS

Necesitas credenciales de AWS, CDK preparado en `us-east-2` (`cdk bootstrap`) y acceso a Nova Lite en Bedrock. Esto crea recursos con costo.

1. Crea la clave que firma las sesiones. Queda cifrada y fuera del repositorio:

   ```sh
   aws ssm put-parameter --region us-east-2 --type SecureString \
     --name /cero-confianza/hmac-key --value "$(openssl rand -hex 32)"
   ```

2. Haz el primer despliegue para conocer la dirección de la API (salida `ApiHost`):

   ```sh
   npm run build -w @cero-confianza/game
   cd infra && npx cdk deploy
   ```

3. Compila el juego con esa dirección y vuelve a desplegar. La CSP queda limitada a ese host:

   ```sh
   VITE_API_URL=https://<ApiHost> npm run build -w @cero-confianza/game   # desde la raíz
   cd infra && npx cdk deploy -c apiHost=<ApiHost> -c budgetEmail=<tu correo>
   ```

Con `-c tutor=false` se despliega sin Bedrock. Para borrar todo: `npx cdk destroy` y elimina el parámetro de la clave.

## English

A turn-based web game, in Spanish, where **you are the vulnerability**. You travel through a system, get past badly implemented defenses and see why each one failed. Then you switch sides and pick the fix: a fake one lets the vulnerability through again.

- **Play:** <https://dbcr4iwvl0pv8.cloudfront.net> (no sign-up).
- **Content:** five levels from the OWASP Top 10:2025 (A01, A02, A03, A05, A07), each with an attack and a defense run and links to OWASP sources. Attacks are conceptual; there are no ready-to-use payloads.
- **AWS:** CloudFront, private S3, API Gateway, Lambda, DynamoDB, Parameter Store, Bedrock Nova Lite with Guardrails, Polly, CloudWatch and Budgets, defined with CDK.
- **It practices what it teaches:** the server never trusts the client's score. It replays your moves with the same engine, stores its own result and accepts each signed session only once.

## Créditos y licencia

Código bajo licencia Apache-2.0 ([LICENSE](LICENSE)). Contenido basado en OWASP; tipografía, voz y software de terceros en [CREDITS.md](CREDITS.md).
