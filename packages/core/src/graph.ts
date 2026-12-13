import type { Level } from './level.js';

/** Id del nodo siguiente. El esquema exige una sola salida por nodo (ver checkLevel). */
export function nextNodeId(level: Level, nodeId: string): string | undefined {
  return level.edges.find((e) => e.from === nodeId)?.to;
}

function duplicates(ids: string[]): string[] {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

/**
 * Chequeo de bloqueo del nivel (skill level-design, RF-001). Devuelve la lista de problemas;
 * vacía = jugable. Una sola salida por nodo: el motor no tiene decisión de ruta todavía.
 */
export function checkLevel(level: Level): string[] {
  const problems: string[] = [];
  const nodeIds = level.nodes.map((n) => n.id);
  const nodeSet = new Set(nodeIds);

  for (const d of duplicates(nodeIds)) problems.push(`nodo duplicado: ${d}`);
  for (const d of duplicates(level.encounters.map((e) => e.id)))
    problems.push(`encuentro duplicado: ${d}`);
  for (const d of duplicates(level.fixes.map((f) => f.id)))
    problems.push(`arreglo duplicado: ${d}`);

  if (!nodeSet.has(level.startNodeId)) problems.push('el nodo inicial no existe');
  if (!nodeSet.has(level.finalNodeId)) problems.push('el nodo final no existe');
  for (const e of level.edges) {
    if (!nodeSet.has(e.from) || !nodeSet.has(e.to))
      problems.push(`arista a nodo inexistente: ${e.from}->${e.to}`);
  }

  for (const n of level.nodes) {
    const out = level.edges.filter((e) => e.from === n.id).length;
    if (n.id === level.finalNodeId) {
      if (out > 0) problems.push('el nodo final no puede tener salidas');
    } else if (out === 0) {
      problems.push(`callejón sin salida: ${n.id}`);
    } else if (out > 1) {
      problems.push(`ramificación no soportada en ${n.id}`);
    }
  }

  // Recorrido desde el inicio: debe llegar al final sin ciclos y pasar por todos los nodos.
  const visited = new Set<string>();
  let cur: string | undefined = level.startNodeId;
  while (cur !== undefined && !visited.has(cur)) {
    visited.add(cur);
    cur = cur === level.finalNodeId ? undefined : nextNodeId(level, cur);
  }
  if (!visited.has(level.finalNodeId)) problems.push('el nodo final no es alcanzable');
  for (const id of nodeIds) if (!visited.has(id)) problems.push(`nodo inalcanzable: ${id}`);

  const usedEnc = new Set<string>();
  const usedFix = new Set<string>();
  for (const n of level.nodes) {
    if (n.encounterId) {
      if (!level.encounters.some((e) => e.id === n.encounterId))
        problems.push(`encuentro inexistente: ${n.encounterId}`);
      if (usedEnc.has(n.encounterId))
        problems.push(`encuentro usado en dos nodos: ${n.encounterId}`);
      usedEnc.add(n.encounterId);
    }
    if (n.fixId) {
      if (!level.fixes.some((f) => f.id === n.fixId))
        problems.push(`arreglo inexistente: ${n.fixId}`);
      if (usedFix.has(n.fixId)) problems.push(`arreglo usado en dos nodos: ${n.fixId}`);
      usedFix.add(n.fixId);
    }
  }
  const fin = level.nodes.find((n) => n.id === level.finalNodeId);
  if (fin?.encounterId || fin?.fixId) problems.push('el nodo final no puede tener decisiones');
  for (const e of level.encounters)
    if (!usedEnc.has(e.id)) problems.push(`encuentro sin nodo: ${e.id}`);
  for (const f of level.fixes) if (!usedFix.has(f.id)) problems.push(`arreglo sin nodo: ${f.id}`);

  for (const e of level.encounters) {
    for (const d of duplicates(e.cards.map((c) => c.id)))
      problems.push(`carta duplicada en ${e.id}: ${d}`);
    if (!e.cards.some((c) => c.effect.kind === 'breach'))
      problems.push(`${e.id}: sin carta correcta`);
    if (e.cards.filter((c) => c.effect.kind === 'bounce').length < 2)
      problems.push(`${e.id}: menos de 2 cartas incorrectas`);
  }
  for (const f of level.fixes) {
    for (const d of duplicates(f.options.map((o) => o.id)))
      problems.push(`opción duplicada en ${f.id}: ${d}`);
    if (!f.options.some((o) => o.correct)) problems.push(`${f.id}: sin arreglo correcto`);
    if (f.options.filter((o) => !o.correct).length < 2)
      problems.push(`${f.id}: menos de 2 arreglos falsos`);
  }

  // Una pasada que no se puede perder no enseña nada: los fallos tienen que alcanzar para la alarma.
  const attackMisses = level.encounters
    .filter((e) => !e.teaching)
    .reduce((n, e) => n + e.cards.filter((c) => c.effect.kind === 'bounce').length, 0);
  if (attackMisses < level.maxStrikes) problems.push('la pasada de ataque no se puede perder');
  if (level.fixes.length > 0) {
    const defenseMisses = level.fixes.reduce(
      (n, f) => n + f.options.filter((o) => !o.correct).length,
      0,
    );
    if (defenseMisses < level.maxStrikes) problems.push('la pasada de defensa no se puede perder');
  }
  return problems;
}
