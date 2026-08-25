/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import transmit from '@adonisjs/transmit/services/main'

const HomeController = () => import('#controllers/home_controller')
const AuthController = () => import('#controllers/auth_controller')
const QueueController = () => import('#controllers/queue_controller')
const MatchController = () => import('#controllers/match_controller')
const RankingController = () => import('#controllers/ranking_controller')
const StatsController = () => import('#controllers/stats_controller')
const SessionController = () => import('#controllers/session_controller')
const ProfileController = () => import('#controllers/profile_controller')
const AdminMapsController = () => import('#controllers/admin/maps_controller')
const AdminPlayersController = () => import('#controllers/admin/players_controller')
const AdminMatchesController = () => import('#controllers/admin/matches_controller')
const AdminSettingsController = () => import('#controllers/admin/settings_controller')

transmit.registerRoutes()

router.get('/', [HomeController, 'show']).as('home')

router.get('/auth/discord/redirect', [AuthController, 'discordRedirect'])
router.get('/auth/discord/callback', [AuthController, 'discordCallback'])
router.get('/auth/dev-login/:userId', [AuthController, 'devLogin'])
router.post('/auth/logout', [AuthController, 'logout']).as('logout')

router.get('/rankings', [RankingController, 'index']).as('rankings')
router.get('/stats', [StatsController, 'index']).as('stats')
router.get('/jornada', [SessionController, 'show']).as('session')
router.get('/jornada/:day', [SessionController, 'show'])
router.get('/players/:userId', [ProfileController, 'show']).as('profile')

router
  .group(() => {
    router.get('/queue', [QueueController, 'show']).as('queue')
    router.get('/queue/state', [QueueController, 'state'])
    router.post('/queue/join', [QueueController, 'join'])
    router.post('/queue/leave', [QueueController, 'leave'])
    router.post('/queue/start', [QueueController, 'start'])

    router.get('/matches/:gameNumber', [MatchController, 'show']).as('match')
    router.get('/matches/:gameNumber/stats', [MatchController, 'stats']).as('match.stats')
    router.get('/lobbies', [MatchController, 'lobbies'])
    router.post('/matches/:gameNumber/report', [MatchController, 'report'])
  })
  .use(middleware.auth())

// La repeticion la sube solo un administrador: analizarla reescribe datos de
// una partida ya cerrada, y con ocho jugadores subiendo su copia se pisarian.
router
  .group(() => {
    router.post('/matches/:gameNumber/replay', [MatchController, 'uploadReplay'])
    router.post('/matches/:gameNumber/replay/delete', [MatchController, 'deleteReplay'])
    router.post('/matches/:gameNumber/replay/fetch', [MatchController, 'fetchReplay'])
  })
  .use([middleware.auth(), middleware.admin()])

router
  .group(() => {
    router.get('/maps', [AdminMapsController, 'index']).as('admin.maps')
    router.post('/maps', [AdminMapsController, 'store'])
    router.post('/maps/chance', [AdminMapsController, 'updateChance'])
    router.post('/maps/force', [AdminMapsController, 'forceMap'])
    router.post('/maps/reset-chosen', [AdminMapsController, 'resetChosenTimes'])
    router.post('/maps/delete', [AdminMapsController, 'destroy'])

    // El :map de la URL es el nombre en minusculas y sin espacios, el mismo
    // que usa el archivo de imagen: /admin/maps/africanclearing/civs
    router.get('/maps/:map/civs', [AdminMapsController, 'showCivs']).as('admin.map.civs')
    router.post('/maps/:map/civs', [AdminMapsController, 'updateCivs'])

    router.post('/civs/add-to-all', [AdminMapsController, 'addCivEverywhere'])
    router.post('/civs/remove-from-all', [AdminMapsController, 'removeCivEverywhere'])

    router.get('/players', [AdminPlayersController, 'index']).as('admin.players')
    router.post('/players/elo', [AdminPlayersController, 'setElo'])
    router.post('/players/aoe-profile', [AdminPlayersController, 'setAoeProfile'])
    router.post('/players/toggle-admin', [AdminPlayersController, 'toggleAdmin'])
    router.post('/players/kick', [AdminPlayersController, 'kickFromQueue'])
    router.post('/players/delete', [AdminPlayersController, 'deletePlayer'])

    router.get('/matches', [AdminMatchesController, 'index']).as('admin.matches')
    router.post('/matches/:gameNumber/fix', [AdminMatchesController, 'fixResult'])
    router.post('/matches/:gameNumber/reopen', [AdminMatchesController, 'reopen'])

    router.get('/settings', [AdminSettingsController, 'index']).as('admin.settings')
    router.post('/settings', [AdminSettingsController, 'update'])
    router.post('/settings/reset', [AdminSettingsController, 'reset'])
  })
  .prefix('/admin')
  .use([middleware.auth(), middleware.admin()])
