import type { HttpContext } from '@adonisjs/core/http'
import transmit from '@adonisjs/transmit/services/main'
import logger from '@adonisjs/core/services/logger'
import type { MatchPlayer } from '#models/match'
import { DEFAULT_ROOM_CONFIG } from '#models/settings'
import { colorInfo } from '#services/lobby_service'
import matchService, { isTransient } from '#services/match_service'
import matchStatsService from '#services/match_stats_service'
import playerService from '#services/player_service'
import aoeLobbyService from '#services/aoe_lobby_service'
import replayService, {
  ReplayError,
  REPLAY_EXTENSIONS,
  REPLAY_MAX_SIZE,
} from '#services/replay_service'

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
      // Los numeros del post-partida solo tienen sentido con un resultado: en
      // curso no hay nada que comparar todavia.
      hasStats: match.status !== 'ongoing',
    })
  }

  /** Post-partida: como llegaba cada uno y como quedo. Ver match_stats_service. */
  async stats({ params, inertia, response, player }: HttpContext) {
    const stats = await matchStatsService.forMatch(Number(params.gameNumber))
    if (!stats) return response.notFound('Partida no encontrada.')

    return inertia.render('MatchStats', {
      stats,
      // La repeticion la sube solo un administrador (ver replay_service).
      canUploadReplay: Boolean(player?.isAdmin) && !stats.match.isTest,
    })
  }

  /**
   * Sube la repeticion de una partida y la analiza. Solo administradores: la
   * ruta esta detras del middleware admin.
   */
  async uploadReplay({ params, request, response, session, player }: HttpContext) {
    const gameNumber = Number(params.gameNumber)

    const match = await matchService.findByNumber(gameNumber)
    if (!match) return response.notFound('Partida no encontrada.')

    if (isTransient(match)) {
      session.flash('error', 'Las partidas de prueba no guardan repetición.')
      return response.redirect().back()
    }

    const file = request.file('replay', {
      size: REPLAY_MAX_SIZE,
      extnames: REPLAY_EXTENSIONS,
    })

    if (!file) {
      session.flash('error', 'No llegó ningún archivo.')
      return response.redirect().back()
    }

    if (!file.isValid) {
      session.flash('error', file.errors[0]?.message ?? 'El archivo no sirve.')
      return response.redirect().back()
    }

    try {
      await replayService.attach(gameNumber, file, file.clientName, player!.userId)
      session.flash('success', 'Repetición analizada.')
    } catch (error) {
      session.flash(
        'error',
        error instanceof ReplayError ? error.message : 'No se pudo analizar la repetición.'
      )
    }

    return response.redirect().back()
  }

  /** Quita la repeticion de una partida (solo administradores). */
  async deleteReplay({ params, response, session }: HttpContext) {
    await replayService.detach(Number(params.gameNumber))
    session.flash('success', 'Repetición quitada de la partida.')

    return response.redirect().back()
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

    // Se intenta bajar la repeticion sola, sin hacer esperar a quien reporto.
    // Casi siempre fallara aqui —el juego tarda en publicarla— y de eso se
    // encarga despues `node ace fetch:replays`.
    if (!isTransient(claimed)) {
      void replayService
        .fetchFromApi(gameNumber)
        .then((result) => {
          if (result.ok) logger.info(`Repetición de la partida ${gameNumber} descargada sola.`)
        })
        .catch((error) => {
          logger.warn(
            { err: error },
            `No se pudo buscar la repetición de la partida ${gameNumber}.`
          )
        })
    }

    return response.redirect().back()
  }

  /** Salas abiertas del juego, para el buscador de la pagina de la partida. */
  async lobbies({ response }: HttpContext) {
    return response.json(await aoeLobbyService.listSafe())
  }

  /**
   * Busca la repeticion en las APIs del juego, a peticion de un administrador.
   * La ruta esta detras del middleware admin.
   */
  async fetchReplay({ params, response, session }: HttpContext) {
    const gameNumber = Number(params.gameNumber)

    try {
      const result = await replayService.fetchFromApi(gameNumber)

      if (result.ok) session.flash('success', 'Repetición encontrada y analizada.')
      else session.flash('error', result.reason ?? 'No se encontró la repetición.')
    } catch (error) {
      session.flash(
        'error',
        error instanceof ReplayError ? error.message : 'No se pudo buscar la repetición.'
      )
    }

    return response.redirect().back()
  }
}
