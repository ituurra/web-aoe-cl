/**
 * Azar reproducible para los tests.
 *
 * Los servicios de balanceo reciben su funcion de azar como parametro, asi que
 * con esto una misma semilla siempre produce el mismo reparto y los tests no
 * se vuelven intermitentes.
 */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0

    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
