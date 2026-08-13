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
const ProfileController = () => import('#controllers/profile_controller')
const AdminMapsController = () => import('#controllers/admin/maps_controller')
const AdminPlayersController = () => import('#controllers/admin/players_controller')
const AdminMatchesController = () => import('#controllers/admin/matches_controller')

transmit.registerRoutes()

router.get('/', [HomeController, 'show']).as('home')

router.get('/auth/discord/redirect', [AuthController, 'discordRedirect'])
router.get('/auth/discord/callback', [AuthController, 'discordCallback'])
router.get('/auth/dev-login/:userId', [AuthController, 'devLogin'])
router.post('/auth/logout', [AuthController, 'logout']).as('logout')

router.get('/rankings', [RankingController, 'index']).as('rankings')
router.get('/stats', [StatsController, 'index']).as('stats')
router.get('/players/:userId', [ProfileController, 'show']).as('profile')

router
  .group(() => {
    router.get('/queue', [QueueController, 'show']).as('queue')
    router.get('/queue/state', [QueueController, 'state'])
    router.post('/queue/:mode/join', [QueueController, 'join'])
    router.post('/queue/:mode/leave', [QueueController, 'leave'])
    router.post('/queue/:mode/start', [QueueController, 'start'])

    router.get('/matches/:gameNumber', [MatchController, 'show']).as('match')
    router.post('/matches/:gameNumber/report', [MatchController, 'report'])
  })
  .use(middleware.auth())

router
  .group(() => {
    router.get('/maps', [AdminMapsController, 'index']).as('admin.maps')
    router.post('/maps/chance', [AdminMapsController, 'updateChance'])
    router.post('/maps/force', [AdminMapsController, 'forceMap'])
    router.post('/maps/reset-chosen', [AdminMapsController, 'resetChosenTimes'])

    router.get('/players', [AdminPlayersController, 'index']).as('admin.players')
    router.post('/players/elo', [AdminPlayersController, 'setElo'])
    router.post('/players/toggle-admin', [AdminPlayersController, 'toggleAdmin'])
    router.post('/players/kick', [AdminPlayersController, 'kickFromQueue'])
    router.post('/players/delete', [AdminPlayersController, 'deletePlayer'])

    router.get('/matches', [AdminMatchesController, 'index']).as('admin.matches')
    router.post('/matches/:gameNumber/fix', [AdminMatchesController, 'fixResult'])
    router.post('/matches/:gameNumber/reopen', [AdminMatchesController, 'reopen'])
  })
  .prefix('/admin')
  .use([middleware.auth(), middleware.admin()])
