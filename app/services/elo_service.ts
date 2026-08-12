/*
|--------------------------------------------------------------------------
| Calculo de ELO (portado de utils/elo.py del bot de Discord)
|--------------------------------------------------------------------------
|
| Cada jugador tiene una expectativa de ganar segun SU PROPIO ELO frente al
| PROMEDIO del equipo rival. En team games el jugador mas fuerte gana menos al
| ganar y pierde mas al perder.
|
| Los parametros de abajo son los ajustables; la logica no deberia tocarse.
*/

/**
 * Factor K segun el promedio de ELO de la partida. Se lee de arriba hacia
 * abajo: gana el primer tramo cuyo umbral se cumpla.
 */
const K_TABLE: Array<[number, number]> = [
  [1600, 40],
  [2100, 32],
  [Number.POSITIVE_INFINITY, 24],
]

/** 400 = valor estandar del ajedrez: 400 puntos ~ 10 veces mas probabilidad. */
const ELO_DIVISOR = 400

/** true = cada jugador usa su ELO; false = todos usan el promedio del equipo. */
const EXPECTATIVA_INDIVIDUAL = true

/** true = reescala al perdedor para que el pool total quede constante. */
const SUMA_CERO = false

/** Topes de seguridad sobre el cambio de cada jugador (valor absoluto). */
const MIN_DELTA: number | null = 3
const MAX_DELTA: number | null = 50

const ROUND_CHANGES = true

export function kFactor(promedioPartida: number): number {
  for (const [umbral, k] of K_TABLE) {
    if (promedioPartida < umbral) return k
  }
  return K_TABLE[K_TABLE.length - 1][1]
}

export function expectedScore(eloPropio: number, eloRival: number): number {
  return 1 / (1 + 10 ** ((eloRival - eloPropio) / ELO_DIVISOR))
}

export function teamAverage(elos: number[]): number {
  return elos.length ? elos.reduce((a, b) => a + b, 0) / elos.length : 0
}

function aplicarTopes(cambio: number, gano: boolean): number {
  const signo = gano ? 1 : -1
  let magnitud = Math.abs(cambio)

  if (MIN_DELTA !== null && magnitud < MIN_DELTA) magnitud = MIN_DELTA
  if (MAX_DELTA !== null && magnitud > MAX_DELTA) magnitud = MAX_DELTA

  return signo * magnitud
}

export function eloChange(
  eloReferencia: number,
  avgRival: number,
  gano: boolean,
  k: number
): number {
  const esperado = expectedScore(eloReferencia, avgRival)
  const resultado = gano ? 1 : 0
  let cambio = k * (resultado - esperado)

  if (ROUND_CHANGES) cambio = Math.round(cambio)

  return aplicarTopes(cambio, gano)
}

export function calcularCambios(
  elosEquipo: Record<string, number>,
  avgPropio: number,
  avgRival: number,
  gano: boolean,
  k: number
): Record<string, number> {
  const cambios: Record<string, number> = {}
  for (const [pid, elo] of Object.entries(elosEquipo)) {
    const referencia = EXPECTATIVA_INDIVIDUAL ? elo : avgPropio
    cambios[pid] = eloChange(referencia, avgRival, gano, k)
  }
  return cambios
}

export function normalizarSumaCero(
  cambiosGanador: Record<string, number>,
  cambiosPerdedor: Record<string, number>
): [Record<string, number>, Record<string, number>] {
  const totalGanado = Object.values(cambiosGanador).reduce((a, b) => a + b, 0)
  const totalPerdido = Math.abs(Object.values(cambiosPerdedor).reduce((a, b) => a + b, 0))

  if (totalPerdido === 0 || totalGanado === 0) return [cambiosGanador, cambiosPerdedor]

  const factor = totalGanado / totalPerdido
  const ajustados: Record<string, number> = {}
  for (const [pid, delta] of Object.entries(cambiosPerdedor)) {
    ajustados[pid] = aplicarTopes(Math.round(delta * factor), false)
  }
  return [cambiosGanador, ajustados]
}

export const sumaCeroEnabled = SUMA_CERO
