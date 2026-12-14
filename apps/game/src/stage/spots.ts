// Zonas clicables de cada escenario, en coordenadas relativas al objeto (origen = centro sobre el piso;
// arriba es negativo), como en props.ts. Las ids válidas las fija STAGE_SPOTS en el núcleo.
import type { STAGE_SPOTS } from '@cero-confianza/core';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SPOT_RECTS: {
  [S in keyof typeof STAGE_SPOTS]: Record<(typeof STAGE_SPOTS)[S][number], Rect>;
} = {
  login: {
    puesto: { x: -104, y: -120, w: 84, h: 120 },
    barrera: { x: 0, y: -112, w: 92, h: 112 },
    teclado: { x: -190, y: -100, w: 64, h: 100 },
  },
  cortina: {
    cortina: { x: -96, y: -190, w: 192, h: 160 },
    ventanilla: { x: 126, y: -150, w: 84, h: 72 },
    telefono: { x: -230, y: -70, w: 80, h: 70 },
    reloj: { x: 240, y: -190, w: 60, h: 60 },
  },
  casilleros: {
    'casillero-101': { x: -118, y: -150, w: 76, h: 150 },
    'casillero-102': { x: -38, y: -150, w: 76, h: 150 },
    'casillero-103': { x: 42, y: -150, w: 76, h: 150 },
    'sin-casillero': { x: 140, y: -150, w: 76, h: 150 },
  },
  torniquete: {
    barrera: { x: -34, y: -112, w: 90, h: 112 },
    pantalla: { x: -70, y: -186, w: 140, h: 48 },
    ranura: { x: -160, y: -116, w: 60, h: 60 },
  },
  archivo: {
    'cajon-propio': { x: -58, y: -182, w: 116, h: 54 },
    'cajon-vacio': { x: -58, y: -122, w: 116, h: 54 },
    'cajon-ajeno': { x: -58, y: -62, w: 116, h: 54 },
  },
  // La puerta de salida es de la habitación, no del objeto: queda a la derecha del origen.
  formulario: {
    formulario: { x: -82, y: -164, w: 164, h: 150 },
    puerta: { x: 490, y: -152, w: 92, h: 152 },
    administrador: { x: -250, y: -130, w: 70, h: 130 },
  },
  registro: {
    libro: { x: -90, y: -145, w: 180, h: 80 },
    sobre: { x: -190, y: -44, w: 76, h: 44 },
    archivador: { x: 200, y: -110, w: 64, h: 110 },
    tijeras: { x: 114, y: -52, w: 64, h: 52 },
  },
  consulta: {
    hueco: { x: 10, y: -166, w: 110, h: 54 },
    bloques: { x: -118, y: -162, w: 114, h: 46 },
    repetir: { x: 150, y: -84, w: 84, h: 52 },
  },
  estante: {
    'caja-legitima': { x: -32, y: -96, w: 68, h: 68 },
    'caja-parecida': { x: 36, y: -96, w: 68, h: 68 },
    telefono: { x: 140, y: -70, w: 80, h: 70 },
  },
  cinta: {
    entrada: { x: -48, y: -174, w: 96, h: 138 },
    cinta: { x: -130, y: -34, w: 260, h: 40 },
    lupa: { x: 150, y: -120, w: 90, h: 120 },
  },
  revision: {
    silla: { x: -14, y: -160, w: 70, h: 60 },
    mesa: { x: -40, y: -96, w: 150, h: 96 },
    letrero: { x: -240, y: -140, w: 80, h: 140 },
  },
  maquina: {
    tolva: { x: -80, y: -200, w: 100, h: 60 },
    botones: { x: 32, y: -136, w: 64, h: 44 },
    buzon: { x: -240, y: -110, w: 80, h: 110 },
  },
  lista: {
    cartel: { x: -112, y: -196, w: 108, h: 136 },
    disfraz: { x: 150, y: -160, w: 90, h: 160 },
    waf: { x: -240, y: -100, w: 70, h: 100 },
  },
  limpieza: {
    cepillos: { x: -60, y: -156, w: 120, h: 112 },
    rendija: { x: 106, y: -116, w: 68, h: 116 },
    bandeja: { x: -196, y: -60, w: 96, h: 60 },
  },
  panel: {
    pegatina: { x: 124, y: -120, w: 70, h: 60 },
    pantalla: { x: -100, y: -176, w: 200, h: 120 },
    teclado: { x: -230, y: -44, w: 100, h: 44 },
  },
  consola: {
    consola: { x: 90, y: -160, w: 140, h: 90 },
    puerto: { x: -150, y: -110, w: 70, h: 50 },
    aplicacion: { x: -260, y: -130, w: 100, h: 80 },
  },
  cartel: {
    error: { x: -120, y: -196, w: 240, h: 130 },
    registros: { x: -250, y: -100, w: 80, h: 100 },
    peticion: { x: 150, y: -110, w: 70, h: 90 },
  },
  bodega: {
    'puerta-abierta': { x: -50, y: -130, w: 100, h: 130 },
    sello: { x: -240, y: -70, w: 70, h: 70 },
    llavero: { x: 150, y: -150, w: 80, h: 70 },
  },
  candado: {
    ruedas: { x: -60, y: -100, w: 120, h: 70 },
    cadena: { x: -250, y: -70, w: 100, h: 50 },
    ranura: { x: 120, y: -90, w: 80, h: 60 },
  },
  llave: {
    llave: { x: -34, y: -170, w: 68, h: 76 },
    interruptor: { x: 104, y: -150, w: 60, h: 70 },
    papeles: { x: -210, y: -70, w: 90, h: 70 },
  },
};

export const spotRect = (stage: string, spot: string): Rect | undefined =>
  (SPOT_RECTS as Record<string, Record<string, Rect> | undefined>)[stage]?.[spot];
