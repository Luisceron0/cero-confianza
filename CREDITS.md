# Créditos / Credits

## Contenido educativo / Educational content

Los textos de los niveles se basan en [OWASP Top 10:2025](https://owasp.org/Top10/2025/) y en la
[OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/) (CC BY-SA 4.0 / CC BY-SA 3.0 según la hoja).
Cada panel enlaza su fuente.

## Tipografía / Fonts

[Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), del Braille Institute, diseñada para
distinguir letras parecidas. Licencia SIL Open Font License 1.1. Se sirve desde el propio sitio mediante el
paquete `@fontsource-variable/atkinson-hyperlegible-next`.

## Audio

Narración generada en el build con Amazon Polly (voz Mia, es-MX, motor estándar) a partir de los textos del propio
juego; los MP3 se generan con `npm run audio -w @cero-confianza/scripts`. No hay música ni efectos
de sonido de terceros.

## Arte / Art

Todo el arte son formas dibujadas por código (Phaser Graphics/Rectangle). No hay imágenes de terceros.

## Software de terceros / Third-party software

| Paquete                                                                          | Licencia   |
| -------------------------------------------------------------------------------- | ---------- |
| [Phaser](https://phaser.io) 4.2.1                                                | MIT        |
| [Vite](https://vite.dev) 8                                                       | MIT        |
| [zod](https://zod.dev) 4                                                         | MIT        |
| [Vitest](https://vitest.dev) 5                                                   | MIT        |
| [TypeScript](https://www.typescriptlang.org) 6                                   | Apache-2.0 |
| [ESLint](https://eslint.org), typescript-eslint, [Prettier](https://prettier.io) | MIT        |
| [esbuild](https://esbuild.github.io)                                             | MIT        |
| [Playwright](https://playwright.dev) (`playwright-core`)                         | Apache-2.0 |
| [AWS CDK](https://github.com/aws/aws-cdk) (`aws-cdk-lib`, `constructs`)          | Apache-2.0 |
| [AWS SDK for JavaScript v3](https://github.com/aws/aws-sdk-js-v3)                | Apache-2.0 |

El proyecto se publica bajo la licencia indicada en `LICENSE`.
