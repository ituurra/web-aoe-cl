/*
|--------------------------------------------------------------------------
| Calculo de ELO: puntos fijos
|--------------------------------------------------------------------------
|
| Toda partida mueve la misma cantidad de puntos: el equipo ganador suma
| PUNTOS_POR_PARTIDA a cada uno de sus jugadores y el perdedor resta lo mismo.
| No influye el ELO de nadie ni lo desparejo que sea el cruce.
|
| Es a proposito: en una liga chica la expectativa de Elo clasico hacia que
| ganarle al favorito diera 3 puntos y perder contra el ultimo costara 40, y
| eso desincentivaba jugar. Con puntos fijos el rating es directamente
| "victorias menos derrotas" y siempre suma cero entre los dos equipos.
|
| Para ajustar cuanto vale una partida se cambia solo la constante de abajo.
*/

/** Lo que gana cada jugador del equipo ganador y pierde cada uno del perdedor. */
export const PUNTOS_POR_PARTIDA = 15

/** Cuanto mueve el ELO de un jugador segun si su equipo gano o perdio. */
export function cambioPorPartida(gano: boolean): number {
  return gano ? PUNTOS_POR_PARTIDA : -PUNTOS_POR_PARTIDA
}

/**
 * Cambio de ELO de cada jugador de un equipo. Todos los del mismo equipo
 * mueven exactamente lo mismo.
 */
export function calcularCambios(playerIds: string[], gano: boolean): Record<string, number> {
  const cambio = cambioPorPartida(gano)

  const cambios: Record<string, number> = {}
  for (const id of playerIds) cambios[id] = cambio

  return cambios
}
