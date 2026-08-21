import type { HttpContext } from '@adonisjs/core/http'
import transmit from '@adonisjs/transmit/services/main'
import type { MatchPlayer } from '#models/match'
import { DEFAULT_ROOM_CONFIG } from '#models/settings'
import { colorInfo } from '#services/lobby_service'
import matchService, { isTransient } from '#services/match_service'
import playerService from '#services/player_service'

export default class MatchController {
  async show({ params, inertia, response, player }: HttpContext) {
    const match = await matchService.findByNumber(Number(params.gameNumber))
    if (!match) return response.notFound('Partida no encontrada.')

    const participantIds = [...match.team1, ...match.team2].map((p) => p.id)
    const elos = await playerService.getElos(participantIds)

    const withDetails = (team: MatchPlayer[]) =>
      team.map((p) => {
        const color = colorInfo(p.color)

        return {
          userId: p.id,
          name: p.name,
          elo: elos[p.id] ?? null,
          eloChange: match.elo_changes?.[p.id]?.change ?? null,
          colorNumber: p.color ?? null,
          colorName: color?.name ?? null,
          colorHex: color?.hex ?? null,
          civ: p.civ ?? null,
          civScore: p.civScore ?? null,
          civAlt: p.civAlt ?? null,
          civAltScore: p.civAltScore ?? null,
        }
      })

    return inertia.render('MatchDetail', {
      match: {
        gameNumber: match.game_number,
        map: match.map,
        status: match.status,
        winner: match.winner,
        team1: withDetails(match.team1),
        team2: withDetails(match.team2),
        createdAt: match.createdAt,
        isTest: isTransient(match),
        // Las partidas anteriores a los ajustes de sala no traen copia:
        // se muestran con los valores por defecto de la liga.
        roomConfig: match.room_config ?? DEFAULT_ROOM_CONFIG,
      },
      canReport: match.status === 'ongoing' && participantIds.includes(player!.userId),
    })
  }

  /**
   * Reporta el resultado. winner: 1 gana team1, 2 gana team2, 0 cancelada.
   * Cualquier participante puede reportar (igual que el bot de Discord).
   */
  async report({ params, request, response, session, player }: HttpContext) {
    const gameNumber = Number(params.gameNumber)
    const winner = Number(request.input('winner'))

    if (![0, 1, 2].includes(winner)) {
      session.flash('error', 'Resultado invalido.')
      return response.redirect().back()
    }

    const match = await matchService.findByNumber(gameNumber)
    if (!match) return response.notFound('Partida no encontrada.')

    const participantIds = [...match.team1, ...match.team2].map((p) => p.id)
    if (!participantIds.includes(player!.userId)) {
      session.flash('error', 'Solo los jugadores de la partida pueden reportar el resultado.')
      return response.redirect().back()
    }

    // Cierra la partida ANTES de tocar el ELO. Si dos jugadores reportan a la
    // vez, solo uno se queda con ella y el ELO se aplica una sola vez.
    const claimed = await matchService.claimReport(gameNumber, winner, player!.userId)
    if (!claimed) {
      session.flash('error', 'Esta partida ya fue reportada.')
      return response.redirect().back()
    }

    // Las partidas de prueba (solo usuarios test) no mueven el ELO real.
    const eloChanges = isTransient(claimed)
      ? {}
      : await playerService.updateRatings(
          winner,
          claimed.team1.map((p) => p.id),
          claimed.team2.map((p) => p.id)
        )

    await matchService.saveEloChanges(gameNumber, eloChanges)

    // Los demas jugadores tienen la pagina de la partida abierta: se les avisa
    // para que vean el resultado sin recargar. Quien perdio, ademas, escucha.
    transmit.broadcast(`match/${gameNumber}`, { winner } as any)

    return response.redirect().back()
  }
}
