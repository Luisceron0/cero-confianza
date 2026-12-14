// Los objetos que representan cada defensa, dibujados con formas simples (sin imágenes de terceros).
// Origen (0,0) = centro del objeto sobre el piso; hacia arriba es negativo. Alto máximo ≈ 210.
import type { StageId } from '@cero-confianza/core';
import { CORAL, FOCUS, INK, INK_TEXT, STEEL, TEAL, WHITE, style } from '../theme.js';

type G = Phaser.GameObjects.Graphics;
/** Cómo se aparta la parte móvil cuando la vulnerabilidad pasa. */
export interface Opening {
  x?: number;
  y?: number;
  angle?: number;
  /** Se enrolla hacia arriba: la parte móvil se encoge desde su borde superior. */
  scaleY?: number;
}
interface Drawing {
  open?: Opening;
  labels?: {
    x: number;
    y: number;
    t: string;
    size?: number;
    color?: string;
    /** Pertenece a un objeto de alrededor, no a la defensa. */
    extra?: boolean;
  }[];
}
/**
 * `base` queda fijo; `gate` es la parte que se mueve; `extra` son los objetos de alrededor que se
 * examinan en el encuentro. El mapa y el resultado no los dibujan: no caben en una habitación.
 */
type Draw = (base: G, gate: G, extra: G) => Drawing;

const box = (g: G, c: number, x: number, y: number, w: number, h: number, r = 6) =>
  g.fillStyle(c).fillRoundedRect(x, y, w, h, r);
const disc = (g: G, c: number, x: number, y: number, r: number) =>
  g.fillStyle(c).fillCircle(x, y, r);
const line = (g: G, c: number, w: number, x1: number, y1: number, x2: number, y2: number) =>
  g.lineStyle(w, c).lineBetween(x1, y1, x2, y2);

function gear(g: G, c: number, x: number, y: number, r: number) {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    disc(g, c, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.26);
  }
  disc(g, c, x, y, r);
  disc(g, WHITE, x, y, r * 0.4);
}

function turnstile(base: G, gate: G, x: number) {
  box(base, INK, x - 34, -96, 30, 96, 5);
  box(base, STEEL, x - 30, -112, 22, 22, 4);
  gate.lineStyle(10, TEAL).lineBetween(0, 0, 62, 0);
  gate.setPosition(x - 8, -62);
}

const DRAW: Record<StageId, Draw> = {
  // Ventana de navegador plantada en medio de la sala: estorba, pero se puede rodear.
  formulario(b, _g, extra) {
    box(b, INK, -82, -164, 164, 150, 10);
    box(b, WHITE, -74, -136, 148, 114, 6);
    [-62, -46, -30].forEach((x) => disc(b, STEEL, x, -150, 5));
    box(b, STEEL, -58, -120, 116, 20, 4);
    box(b, STEEL, -58, -90, 116, 20, 4);
    box(b, TEAL, -58, -58, 60, 22, 11);
    box(b, INK, -50, -14, 12, 14, 0);
    box(b, INK, 38, -14, 12, 14, 0);
    // Administrador con las llaves: un señuelo, porque la vulnerabilidad es un dato y no convence a nadie.
    disc(extra, INK, -215, -112, 14);
    box(extra, TEAL, -236, -96, 42, 70, 12);
    box(extra, INK, -228, -26, 12, 26, 0);
    box(extra, INK, -214, -26, 12, 26, 0);
    line(extra, FOCUS, 5, -194, -70, -176, -70);
    disc(extra, FOCUS, -170, -70, 7);
    return {};
  },
  // Cartel con tres siluetas prohibidas y una barrera.
  lista(b, g, extra) {
    box(b, INK, -112, -196, 108, 136, 8);
    box(b, WHITE, -104, -188, 92, 120, 4);
    disc(b, CORAL, -78, -160, 13);
    b.fillStyle(CORAL).fillTriangle(-52, -147, -24, -147, -38, -173);
    box(b, CORAL, -91, -126, 26, 26, 2);
    b.fillStyle(CORAL).fillTriangle(-52, -126, -24, -126, -38, -100);
    line(b, INK, 5, -98, -84, -18, -84);
    box(b, INK, -64, -60, 12, 60, 0);
    box(b, INK, 14, -92, 26, 92, 5);
    g.lineStyle(14, FOCUS).lineBetween(0, 0, 104, 0);
    g.lineStyle(14, INK).lineBetween(26, 0, 44, 0).lineBetween(66, 0, 84, 0);
    g.setPosition(30, -72);
    // Interruptor del WAF: lo enciende y lo apaga una persona.
    box(extra, INK, -240, -100, 70, 100, 8);
    box(extra, STEEL, -216, -84, 22, 52, 4);
    disc(extra, WHITE, -205, -72, 6);
    line(extra, STEEL, 4, -228, -20, -182, -20);
    // Perchero de disfraces: cambiar la forma sin cambiar lo que es.
    box(extra, INK, 190, -150, 8, 150, 0);
    line(extra, INK, 6, 160, -150, 228, -150);
    box(extra, TEAL, 164, -140, 40, 20, 8);
    disc(extra, WHITE, 214, -118, 12);
    box(extra, STEEL, 206, -122, 16, 6, 2);
    box(extra, INK, 170, -10, 58, 10, 3);
    return { open: { angle: -78 } };
  },
  // Túnel de lavado con cepillos.
  limpieza(b, g, extra) {
    box(b, STEEL, -96, -190, 192, 34, 10);
    box(b, INK, -96, -160, 18, 160, 2);
    box(b, INK, 78, -160, 18, 160, 2);
    [-44, 0, 44].forEach((x) => {
      box(g, TEAL, x - 13, -156, 26, 112, 13);
      for (let y = -140; y < -50; y += 18) line(g, WHITE, 4, x - 13, y, x + 13, y + 8);
    });
    // Rendija lateral: un hueco que los cepillos no cubren.
    box(extra, STEEL, 106, -116, 68, 116, 8);
    box(extra, INK, 124, -98, 32, 98, 4);
    // Bandeja vacía: un dato sin contenido.
    box(extra, INK, -196, -18, 96, 18, 4);
    box(extra, STEEL, -190, -24, 84, 8, 3);
    extra.lineStyle(3, INK, 0.6).strokeRoundedRect(-184, -58, 72, 34, 4);
    return { open: { y: -38 } };
  },
  // Libro de registro abierto con un buzón arriba.
  registro(b, _g, extra) {
    box(b, INK, -100, -70, 200, 12, 3);
    box(b, INK, -88, -60, 12, 60, 0);
    box(b, INK, 76, -60, 12, 60, 0);
    b.fillStyle(WHITE).fillPoints(
      [
        { x: -82, y: -84 },
        { x: 0, y: -72 },
        { x: 0, y: -128 },
        { x: -82, y: -140 },
      ] as Phaser.Math.Vector2[],
      true,
    );
    b.fillStyle(0xe9eff6).fillPoints(
      [
        { x: 82, y: -84 },
        { x: 0, y: -72 },
        { x: 0, y: -128 },
        { x: 82, y: -140 },
      ] as Phaser.Math.Vector2[],
      true,
    );
    [0, 14, 28].forEach((d) => {
      line(b, STEEL, 4, -68, -122 + d, -14, -114 + d);
      line(b, STEEL, 4, 14, -114 + d, 68, -122 + d);
    });
    // Sobre del formulario, ya revisado: el cuerpo de la petición no es donde se cuela el dato.
    box(extra, WHITE, -190, -44, 76, 44, 3);
    // Archivador de logs y unas tijeras: dos formas de no llevar nada que el registro guarde.
    box(extra, INK, 200, -110, 64, 110, 4);
    [0, 1, 2].forEach((i) => box(extra, STEEL, 208, -102 + i * 34, 48, 26, 3));
    line(extra, INK, 6, 124, -44, 168, -8);
    line(extra, INK, 6, 124, -8, 168, -44);
    disc(extra, STEEL, 124, -46, 8);
    disc(extra, STEEL, 124, -6, 8);
    line(extra, STEEL, 4, -190, -44, -152, -18);
    line(extra, STEEL, 4, -114, -44, -152, -18);
    return {};
  },
  // La consulta como una frase de bloques con un hueco: quien entra en el hueco pasa a ser frase.
  consulta(b, g, extra) {
    box(b, INK, -130, -176, 260, 74, 10);
    box(b, STEEL, -118, -162, 74, 46, 6);
    box(b, STEEL, -36, -162, 40, 46, 6);
    b.lineStyle(4, FOCUS).strokeRoundedRect(14, -161, 102, 44, 6);
    box(b, INK, -40, -102, 10, 18, 0);
    box(b, INK, 30, -102, 10, 18, 0);
    box(g, TEAL, -46, -86, 92, 86, 4);
    disc(g, FOCUS, 30, -42, 5);
    // Botón de enviar: repetirlo manda la misma frase otra vez.
    box(extra, INK, 150, -84, 84, 52, 8);
    box(extra, TEAL, 158, -76, 68, 36, 6);
    extra.lineStyle(4, WHITE).strokeCircle(192, -58, 10);
    return { open: { x: 88 } };
  },
  // Puesto de identificación que funciona bien.
  login(b, g, extra) {
    box(b, TEAL, -104, -120, 84, 120, 8);
    box(b, WHITE, -94, -108, 64, 44, 4);
    disc(b, STEEL, -76, -92, 9);
    box(b, STEEL, -88, -82, 24, 12, 5);
    line(b, STEEL, 4, -56, -96, -38, -96);
    line(b, STEEL, 4, -56, -84, -38, -84);
    turnstile(b, g, 34);
    // Teclado para probar contraseñas ajenas: aquí la autenticación ya funciona.
    box(extra, INK, -190, -100, 64, 100, 6);
    [0, 1, 2].forEach((r) =>
      [0, 1, 2].forEach((c) => disc(extra, STEEL, -174 + c * 16, -84 + r * 18, 5)),
    );
    return { open: { angle: 84 } };
  },
  // Una cortina tapa el botón, pero la ventanilla de al lado sigue ahí.
  cortina(b, g, extra) {
    line(b, INK, 8, -104, -186, 104, -186);
    box(b, WHITE, -50, -120, 100, 40, 20);
    b.lineStyle(4, FOCUS);
    for (let x = -48; x < 46; x += 20)
      b.lineBetween(x, -126, x + 10, -126).lineBetween(x, -82, x + 10, -82);
    // Ventanilla de al lado: pide permiso a la interfaz, que el servidor no comprueba.
    box(extra, INK, 126, -150, 84, 72, 8);
    box(extra, WHITE, 138, -138, 60, 36, 4);
    line(extra, STEEL, 4, 146, -88, 190, -88);
    // Teléfono directo al servidor y reloj de espera.
    box(extra, INK, -230, -46, 80, 46, 8);
    box(extra, STEEL, -224, -66, 68, 18, 8);
    disc(extra, WHITE, -204, -24, 6);
    disc(extra, WHITE, -176, -24, 6);
    disc(extra, INK, 270, -160, 28);
    disc(extra, WHITE, 270, -160, 22);
    line(extra, INK, 4, 270, -160, 270, -178);
    line(extra, INK, 4, 270, -160, 284, -152);
    // La cortina es la parte móvil: al destaparla se enrolla y deja ver el botón.
    for (let i = 0; i < 6; i++) box(g, i % 2 ? 0x2f9a95 : TEAL, -92 + i * 31, 2, 31, 150, 8);
    g.setPosition(0, -184);
    return { open: { scaleY: 0.14 } };
  },
  casilleros(b, g, extra) {
    [-118, -38, 42].forEach((x, i) => {
      box(b, INK, x, -150, 76, 150, 4);
      const target = i === 2 ? g : b;
      const ox = i === 2 ? 0 : x;
      const oy = i === 2 ? 0 : -150;
      box(target, STEEL, ox + 5, oy + 5, 66, 140, 3);
      box(target, WHITE, ox + 13, oy + 16, 50, 30, 3);
      disc(target, FOCUS, ox + 58, oy + 84, 5);
    });
    box(b, WHITE, 56, -70, 48, 56, 2);
    // Un número imposible: el hueco no es ningún casillero.
    extra.lineStyle(4, INK, 0.6).strokeRoundedRect(140, -150, 76, 150, 4);
    g.setPosition(42, -150);
    return {
      open: { x: 66 },
      labels: [
        { x: -80, y: -119, t: '101' },
        { x: 0, y: -119, t: '102' },
        { x: 80, y: -119, t: '103' },
        { x: 178, y: -119, t: '??', extra: true },
      ],
    };
  },
  torniquete(b, g, extra) {
    turnstile(b, g, 0);
    // Ranura del pase: sin pase no hay nada que mostrar.
    box(extra, INK, -160, -116, 60, 60, 8);
    box(extra, STEEL, -148, -90, 36, 8, 3);
    box(b, STEEL, -70, -186, 140, 48, 10);
    disc(b, FOCUS, -40, -162, 12);
    line(b, WHITE, 5, -14, -170, 50, -170);
    line(b, WHITE, 5, -14, -154, 30, -154);
    return { open: { angle: 84 } };
  },
  // Archivador: un cajón se abre con solo pedir su número.
  archivo(b, g) {
    box(b, INK, -66, -190, 132, 190, 6);
    [-182, -122].forEach((y) => {
      box(b, STEEL, -58, y, 116, 54, 4);
      box(b, WHITE, -24, y + 18, 48, 10, 5);
    });
    // El cajón de abajo es el que se abre con solo pedir su número, sin mirar de quién es.
    box(g, WHITE, -40, -90, 60, 40, 3);
    line(g, STEEL, 4, -30, -78, 8, -78);
    box(g, STEEL, -58, -62, 116, 54, 4);
    box(g, WHITE, -24, -44, 48, 10, 5);
    return { open: { x: 34, y: 6 } };
  },
  // Estante con cajas casi iguales.
  estante(b, g, extra) {
    box(b, INK, -110, -196, 10, 196, 2);
    box(b, INK, 100, -196, 10, 196, 2);
    [-120, -40].forEach((y) => box(b, INK, -110, y, 220, 10, 2));
    [-84, -20, 44].forEach((x) => {
      box(b, 0xc99c5f, x, -164, 44, 44, 4);
      box(b, 0xe8c48e, x + 17, -164, 10, 44, 0);
    });
    box(b, 0xc99c5f, -84, -84, 44, 44, 4);
    box(b, 0xe8c48e, -67, -84, 10, 44, 0);
    b.lineStyle(4, FOCUS).strokeRoundedRect(-20, -84, 44, 44, 4);
    box(g, 0xc99c5f, 44, -84, 44, 44, 4);
    box(g, 0xe8c48e, 61, -84, 10, 44, 0);
    // Teléfono con el desarrollador: una persona, y tú eres un dato.
    box(extra, INK, 140, -46, 80, 46, 8);
    box(extra, STEEL, 146, -66, 68, 18, 8);
    disc(extra, WHITE, 166, -24, 6);
    disc(extra, WHITE, 194, -24, 6);
    return { open: { y: 0 } };
  },
  // Banda transportadora que acepta lo que le pongan.
  cinta(b, g, extra) {
    box(b, INK, -130, -46, 260, 24, 12);
    [-108, -54, 0, 54, 108].forEach((x) => disc(b, STEEL, x, -34, 8));
    box(b, INK, -96, -22, 12, 22, 0);
    box(b, INK, 84, -22, 12, 22, 0);
    b.lineStyle(12, STEEL).strokeRoundedRect(-42, -168, 84, 126, 12);
    for (let x = -32; x <= 26; x += 14) box(g, TEAL, x, -160, 10, 82, 4);
    // Lupa para comparar cada instalación: solo sirve si alguien la usa.
    box(extra, INK, 191, -59, 8, 59, 0);
    extra.lineStyle(8, INK).strokeCircle(195, -85, 26);
    line(extra, INK, 8, 213, -67, 230, -50);
    return { open: { y: -44 } };
  },
  // Mesa de revisión con la silla vacía.
  revision(b, _g, extra) {
    box(b, INK, -40, -92, 150, 12, 3);
    box(b, INK, -28, -82, 12, 82, 0);
    box(b, INK, 86, -82, 12, 82, 0);
    b.lineStyle(9, STEEL).strokeCircle(14, -126, 22);
    line(b, STEEL, 10, 30, -110, 46, -96);
    box(b, WHITE, 60, -104, 40, 12, 2);
    box(b, TEAL, -112, -112, 12, 112, 3);
    box(b, TEAL, -112, -54, 52, 12, 3);
    box(b, TEAL, -70, -46, 10, 46, 0);
    // Cartel de entrada cerrada: evitar entrar no lleva a ninguna parte.
    box(extra, INK, -204, -100, 8, 100, 0);
    disc(extra, INK, -200, -112, 28);
    disc(extra, WHITE, -200, -112, 22);
    box(extra, INK, -216, -117, 32, 10, 2);
    return {};
  },
  // Equipo con su pantalla de administración, un teclado y la etiqueta de fábrica pegada al lado.
  panel(b, _g, extra) {
    box(b, INK, -100, -176, 200, 120, 10);
    box(b, WHITE, -90, -166, 180, 100, 6);
    box(b, STEEL, -60, -148, 120, 16, 4);
    box(b, STEEL, -60, -122, 120, 16, 4);
    box(b, TEAL, -28, -96, 56, 20, 10);
    box(b, INK, -10, -56, 20, 40, 0);
    box(b, INK, -40, -18, 80, 18, 6);
    box(extra, INK, -230, -44, 100, 44, 6);
    [0, 1, 2].forEach((r) =>
      [0, 1, 2, 3, 4].forEach((c) => box(extra, STEEL, -222 + c * 18, -36 + r * 11, 14, 8, 2)),
    );
    box(extra, FOCUS, 124, -120, 70, 60, 4);
    line(extra, INK, 3, 134, -100, 184, -100);
    line(extra, INK, 3, 134, -84, 170, -84);
    return { labels: [{ x: 159, y: -112, t: 'admin', size: 18, color: INK_TEXT, extra: true }] };
  },
  // Servidor con una terminal de depuración que quedó encendida, un puerto cerrado y la aplicación normal.
  consola(b, _g, extra) {
    box(b, INK, -60, -190, 120, 190, 8);
    [0, 1, 2, 3].forEach((i) => {
      box(b, STEEL, -50, -180 + i * 30, 100, 22, 4);
      disc(b, TEAL, 36, -169 + i * 30, 4);
    });
    box(extra, INK, 90, -160, 140, 90, 8);
    box(extra, 0x0b1020, 98, -152, 124, 74, 4);
    box(extra, INK, 140, -70, 20, 30, 0);
    box(extra, INK, -150, -110, 70, 50, 8);
    box(extra, STEEL, -136, -98, 42, 26, 4);
    line(extra, CORAL, 5, -128, -94, -102, -76);
    box(extra, INK, -260, -130, 100, 80, 8);
    box(extra, WHITE, -252, -122, 84, 64, 4);
    box(extra, TEAL, -240, -104, 40, 14, 6);
    return { labels: [{ x: 160, y: -115, t: '>_', size: 30, color: '#9bd0ff', extra: true }] };
  },
  // Cartel que muestra el error completo; al lado, el archivo de registros y una petición correcta.
  cartel(b, _g, extra) {
    box(b, INK, -120, -196, 240, 130, 10);
    box(b, 0x2b2540, -110, -186, 220, 110, 6);
    [0, 1, 2, 3].forEach((i) =>
      line(b, i === 0 ? CORAL : WHITE, 5, -98, -168 + i * 22, 90 - (i % 2) * 40, -168 + i * 22),
    );
    box(b, INK, -8, -66, 16, 66, 0);
    box(extra, INK, -250, -100, 80, 100, 4);
    [0, 1].forEach((i) => box(extra, STEEL, -242, -92 + i * 46, 64, 38, 3));
    box(extra, WHITE, 150, -110, 70, 90, 4);
    line(extra, TEAL, 8, 165, -62, 180, -46);
    line(extra, TEAL, 8, 180, -46, 206, -86);
    return {};
  },
  // Nave de almacenamiento con la puerta abierta, un sello y un llavero.
  bodega(b, _g, extra) {
    box(b, INK, -130, -170, 260, 170, 6);
    box(b, 0x3a477a, -50, -130, 100, 130, 4);
    [-40, 4].forEach((x) => {
      box(b, 0xc99c5f, x, -48, 36, 36, 3);
      box(b, 0xc99c5f, x + 10, -86, 30, 30, 3);
    });
    box(extra, INK, -240, -30, 70, 30, 6);
    box(extra, STEEL, -216, -70, 22, 40, 4);
    box(extra, STEEL, 150, -150, 80, 70, 4);
    [0, 1].forEach((i) => {
      disc(extra, FOCUS, 172 + i * 36, -128, 8);
      line(extra, FOCUS, 4, 172 + i * 36, -120, 172 + i * 36, -98);
    });
    return {};
  },
  // Candado de combinación con números fáciles, una cadena larga y una ranura vacía.
  candado(b, _g, extra) {
    b.lineStyle(14, INK).strokeCircle(0, -128, 40);
    box(b, STEEL, -70, -120, 140, 110, 14);
    [-40, -10, 20].forEach((x) => box(b, WHITE, x, -96, 28, 52, 4));
    [0, 1, 2, 3].forEach((i) =>
      extra.lineStyle(6, INK).strokeRoundedRect(-250 + i * 24, -50, 30, 18, 9),
    );
    box(extra, INK, 120, -90, 80, 60, 6);
    box(extra, STEEL, 134, -66, 52, 8, 3);
    return {
      labels: [
        { x: -26, y: -70, t: '1', size: 28, color: INK_TEXT },
        { x: 4, y: -70, t: '2', size: 28, color: INK_TEXT },
        { x: 34, y: -70, t: '3', size: 28, color: INK_TEXT },
      ],
    };
  },
  // Máquina de instalar: lo que entra se ejecuta.
  maquina(b, g, extra) {
    box(b, STEEL, -100, -150, 200, 150, 12);
    box(b, INK, -84, -134, 96, 72, 6);
    gear(b, TEAL, -50, -98, 21);
    gear(b, FOCUS, -10, -90, 14);
    b.fillStyle(INK).fillTriangle(-70, -196, 10, -196, -30, -146);
    box(b, INK, 34, -60, 50, 60, 4);
    disc(b, WHITE, 50, -116, 9);
    disc(b, WHITE, 76, -116, 9);
    box(g, TEAL, 36, -58, 46, 58, 3);
    // Buzón de la aplicación: el código llega cuando alguien lo importa.
    box(extra, STEEL, -230, -110, 70, 50, 10);
    box(extra, INK, -206, -60, 8, 60, 0);
    box(extra, INK, -222, -90, 38, 8, 2);
    line(extra, TEAL, 6, -160, -104, -160, -124);
    return { open: { y: -56 } };
  },
  // Tablero con la llave maestra a la vista.
  llave(b, g, extra) {
    box(b, INK, -90, -190, 180, 112, 8);
    box(b, 0x3a477a, -80, -180, 160, 92, 4);
    [-50, 50].forEach((x) => disc(b, STEEL, x, -160, 6));
    disc(b, WHITE, 0, -168, 6);
    g.lineStyle(8, FOCUS).strokeCircle(0, -148, 13);
    line(g, FOCUS, 8, 0, -134, 0, -100);
    line(g, FOCUS, 7, 0, -104, 14, -104);
    line(g, FOCUS, 7, 0, -117, 11, -117);
    box(b, INK, -8, -80, 16, 80, 0);
    // Hojas de código fuente del proyecto.
    box(extra, WHITE, -200, -60, 64, 60, 3);
    [0, 1, 2, 3].forEach((i) =>
      line(extra, STEEL, 4, -190, -48 + i * 12, -146 - (i % 2) * 14, -48 + i * 12),
    );
    // Interruptor general del CI: apagarlo no entrega el token.
    box(extra, INK, 104, -150, 60, 70, 6);
    box(extra, STEEL, 126, -138, 16, 46, 4);
    disc(extra, FOCUS, 134, -100, 5);
    return {};
  },
};

export interface Prop {
  root: Phaser.GameObjects.Container;
  gate: Phaser.GameObjects.Graphics;
  /** Posición final de la parte móvil (absoluta dentro del contenedor). */
  open: { x: number; y: number; angle: number; scaleY: number };
  closed: { x: number; y: number; angle: number; scaleY: number };
}

export function makeProp(
  scene: Phaser.Scene,
  id: StageId,
  x: number,
  y: number,
  withExtras = false,
): Prop {
  const base = scene.add.graphics();
  const extra = scene.add.graphics().setVisible(withExtras);
  const gate = scene.add.graphics();
  const d = DRAW[id](base, gate, extra);
  const root = scene.add.container(x, y, [base, extra, gate]);
  for (const l of d.labels ?? []) {
    if (l.extra && !withExtras) continue;
    root.add(
      scene.add
        .text(l.x, l.y, l.t, style(l.size ?? 20, l.color ?? INK_TEXT, undefined, 700))
        .setOrigin(0.5),
    );
  }
  const closed = { x: gate.x, y: gate.y, angle: 0, scaleY: 1 };
  return {
    root,
    gate,
    closed,
    open: {
      x: gate.x + (d.open?.x ?? 0),
      y: gate.y + (d.open?.y ?? 0),
      angle: d.open?.angle ?? 0,
      scaleY: d.open?.scaleY ?? 1,
    },
  };
}

/** Nodo final: el dato que todos quieren. */
export function makeVault(scene: Phaser.Scene, x: number, y: number) {
  const g = scene.add.graphics();
  [0, 1, 2].forEach((i) => {
    const top = -54 - i * 50;
    g.fillStyle(i % 2 ? STEEL : TEAL).fillRect(-58, top, 116, 42);
    g.fillEllipse(0, top + 42, 116, 26);
    g.fillStyle(WHITE).fillEllipse(0, top, 116, 26);
    disc(g, FOCUS, 38, top + 28, 5);
  });
  return scene.add.container(x, y, [g]);
}

/** Candado con estado: abierto (la defensa cedió) o cerrado. Forma distinta, no solo color. */
export function drawLock(g: G, open: boolean, color: number) {
  g.clear();
  g.lineStyle(6, color).beginPath();
  if (open) g.arc(-12, -14, 12, Math.PI, Math.PI * 1.95);
  else g.arc(0, -12, 12, Math.PI, Math.PI * 2);
  g.strokePath();
  box(g, color, -18, -10, 36, 28, 6);
  disc(g, WHITE, 0, 3, 5);
}
