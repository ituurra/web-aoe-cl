/*
|--------------------------------------------------------------------------
| Repeticiones de AoE2 (.aoe2record)
|--------------------------------------------------------------------------
|
| Solo un administrador sube la repeticion de una partida, desde la pagina de
| estadisticas. Es a proposito: el analisis es una escritura sobre una partida
| ya cerrada, y con ocho jugadores subiendo su copia se pisarian entre ellos.
|
| El analisis lo hace `scripts/parse_replay.py` (libreria mgz) en un proceso
| aparte: es codigo Python y ademas conviene que un archivo binario ajeno se
| parsee fuera del proceso que atiende las peticiones. Si el script falla, la
| partida se queda sin repeticion y el error se muestra tal cual.
*/

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import { Match } from '#models/match'
import { Player } from '#models/player'
import type { ReplayPlayerStats, ReplayStats } from '#models/match'
import aoeApiService, { pickMatch } from '#services/aoe_api_service'
import matchService, { isTransient } from '#services/match_service'

const run = promisify(execFile)

/** Extensiones que acepta la subida. */
export const REPLAY_EXTENSIONS = ['aoe2record', 'mgz', 'mgx', 'mgx2']

/**
 * Tamano maximo del archivo. Una partida larga de 4v4 ronda los 5 MB.
 *
 * Es el mismo limite que el multipart de config/bodyparser.ts a proposito: si
 * fuera mayor, el body parser cortaria antes con un error generico en vez del
 * mensaje de aqui.
 */
export const REPLAY_MAX_SIZE = '20mb'

/**
 * Corte del analisis. Una repeticion de 4v4 tarda unos segundos; pasado esto
 * se asume que el parser se colgo con un archivo que no entiende.
 */
const PARSE_TIMEOUT_MS = 120_000

/** Salida del script de Python, antes de darle forma de ReplayStats. */
interface ParsedReplay {
  ok: boolean
  durationSeconds: number | null
  apmBucketSeconds: number
  timeseriesSeconds: number[]
  completed: boolean
  map: string | null
  gameVersion: string | null
  dataset: string | null
  playedAt: string | null
  resigns: ReplayStats['resigns']
  chat: ReplayStats['chat']
  players: ReplayPlayerStats[]
}

export class ReplayError extends Error {}

/** Donde quedan los archivos subidos. Fuera de public: no se sirven. */
export function replayStoragePath(gameNumber: number): string {
  return app.makePath('storage/replays', `${gameNumber}.aoe2record`)
}

/**
 * Interprete de Python que corre el script.
 *
 * Por defecto el del entorno virtual del proyecto, que es donde queda mgz al
 * seguir el README. Con PYTHON_BIN se puede apuntar a otro (en produccion, al
 * del sistema).
 */
export function pythonBin(): string {
  const configured = env.get('PYTHON_BIN')
  if (configured) return configured

  const venv =
    process.platform === 'win32'
      ? app.makePath('.venv/Scripts/python.exe')
      : app.makePath('.venv/bin/python')

  return existsSync(venv) ? venv : 'python'
}

class ReplayService {
  /**
   * Analiza un archivo ya guardado en disco.
   *
   * Lanza ReplayError con un motivo legible: es lo que ve el administrador que
   * subio el archivo.
   */
  async parse(filePath: string): Promise<ParsedReplay> {
    const script = app.makePath('scripts/parse_replay.py')

    let stdout: string
    try {
      const result = await run(pythonBin(), [script, filePath], {
        timeout: PARSE_TIMEOUT_MS,
        // El JSON de una partida de 4v4 no llega al mega, pero el limite por
        // defecto (1 MB) queda demasiado justo.
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true,
      })
      stdout = result.stdout
    } catch (error: any) {
      if (error?.code === 'ENOENT') {
        throw new ReplayError(
          'No se encontró Python. Instálalo y crea el entorno del README, o apunta PYTHON_BIN al intérprete.'
        )
      }

      if (error?.killed) {
        throw new ReplayError('El análisis tardó demasiado y se canceló.')
      }

      // stderr del script: la primera linea suele decir de que version es la
      // repeticion y la ultima el error del parser. Las dos importan.
      const detail = String(error?.stderr ?? '')
        .trim()
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(-2)
        .join(' — ')

      if (detail?.includes('ModuleNotFoundError')) {
        throw new ReplayError(
          'Falta la librería mgz en el entorno de Python. Instálala con: pip install -r requirements.txt'
        )
      }

      throw new ReplayError(
        `No se pudo leer la repetición. Suele pasar cuando es de una versión de AoE2 más nueva que la que entiende mgz. Detalle: ${detail || 'sin detalle'}`
      )
    }

    let parsed: ParsedReplay
    try {
      parsed = JSON.parse(stdout)
    } catch {
      throw new ReplayError('El analizador devolvió una respuesta que no se entiende.')
    }

    if (!parsed.ok) throw new ReplayError('El analizador no pudo leer la repetición.')

    return parsed
  }

  /**
   * Guarda el archivo de una partida y lo analiza. Devuelve lo que se guardo
   * en la partida.
   *
   * El archivo se mueve primero y se analiza despues: si el analisis falla, el
   * archivo queda igual en disco y se puede reintentar sin volver a subirlo.
   */
  async attach(
    gameNumber: number,
    file: { move: (dir: string, options: { name: string; overwrite: boolean }) => Promise<void> },
    fileName: string,
    uploadedBy: string
  ): Promise<ReplayStats> {
    const directory = app.makePath('storage/replays')
    await mkdir(directory, { recursive: true })

    await file.move(directory, { name: `${gameNumber}.aoe2record`, overwrite: true })

    const parsed = await this.parse(replayStoragePath(gameNumber))
    return this.save(gameNumber, parsed, fileName, uploadedBy)
  }

  /**
   * Guarda en la partida lo que devolvio el analizador.
   *
   * `uploadedBy` es el userId de quien la subio, o 'api' cuando la bajo la web
   * sola de las APIs del juego.
   */
  private async save(
    gameNumber: number,
    parsed: ParsedReplay,
    fileName: string,
    uploadedBy: string
  ): Promise<ReplayStats> {
    const replay: ReplayStats = {
      source: 'mgz (scripts/parse_replay.py)',
      parsedAt: new Date(),
      fileName,
      uploadedBy,
      durationSeconds: parsed.durationSeconds,
      apmBucketSeconds: parsed.apmBucketSeconds,
      timeseriesSeconds: parsed.timeseriesSeconds,
      completed: parsed.completed,
      map: parsed.map,
      gameVersion: parsed.gameVersion,
      dataset: parsed.dataset,
      playedAt: parsed.playedAt,
      resigns: parsed.resigns,
      chat: parsed.chat,
      players: parsed.players,
    }

    await Match.updateOne({ game_number: gameNumber }, { $set: { replay } })

    return replay
  }

  /** Quita la repeticion de una partida. El archivo en disco se deja. */
  async detach(gameNumber: number) {
    await Match.updateOne({ game_number: gameNumber }, { $set: { replay: null } })
  }

  /**
   * Busca la repeticion de una partida en las APIs del juego y la analiza.
   *
   * Devuelve por que no se pudo, en vez de lanzar, porque casi todos los "no"
   * son normales: la partida acaba de terminar y el juego todavia no publico el
   * archivo, o los jugadores no tienen guardado su id de perfil.
   */
  async fetchFromApi(gameNumber: number): Promise<{ ok: boolean; reason?: string }> {
    const match = await matchService.findByNumber(gameNumber)
    if (!match) return { ok: false, reason: 'La partida no existe.' }
    if (isTransient(match))
      return { ok: false, reason: 'Las partidas de prueba no tienen repetición.' }
    if (match.replay) return { ok: false, reason: 'Esta partida ya tiene repetición.' }

    const userIds = [...match.team1, ...match.team2].map((p) => p.id)
    const players = await Player.find({
      userId: { $in: userIds },
      aoeProfileId: { $ne: null },
    }).lean()

    const profileIds = players
      .map((p) => p.aoeProfileId)
      .filter((id): id is number => typeof id === 'number')

    // Con uno o dos perfiles no se puede distinguir esta partida de cualquier
    // otra que hayan jugado esa tarde.
    if (profileIds.length < 3) {
      return {
        ok: false,
        reason:
          'Hacen falta al menos 3 jugadores con su id de perfil de AoE2 guardado para reconocer la partida.',
      }
    }

    const history = await aoeApiService.recentMatches(profileIds)

    // Se exige que coincida la mayoria de los perfiles conocidos.
    const minimumOverlap = Math.max(3, Math.ceil(profileIds.length * 0.6))
    const found = pickMatch(history, profileIds, new Date(match.createdAt), minimumOverlap)

    if (!found) {
      return { ok: false, reason: 'No se encontró ninguna partida del juego que calce con esta.' }
    }

    const file = await aoeApiService.downloadReplayFor(found.gameId, profileIds)
    if (!file) {
      return {
        ok: false,
        reason:
          'El juego todavía no publicó la repetición de esa partida (tarda un rato) o ya la borró.',
      }
    }

    const directory = app.makePath('storage/replays')
    await mkdir(directory, { recursive: true })

    // Llega comprimida; el analizador entiende el zip tal cual.
    const path = `${directory}/${gameNumber}.zip`
    await writeFile(path, file)

    const parsed = await this.parse(path)
    await this.save(gameNumber, parsed, `AgeIIDE_Replay_${found.gameId}.zip`, 'api')

    return { ok: true }
  }
}

export default new ReplayService()
