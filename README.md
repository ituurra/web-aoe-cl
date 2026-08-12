# AoE2 Ranked — web

Ranked propio de Age of Empires II con login de Steam, cola de matchmaking (1v1 y
equipos), doble ELO y panel de administración.

Es la migración a web del bot de Discord `bot-aoe-ranked`: se portó la lógica de
ELO, balanceo de equipos y rotación de mapas, y se reemplazó Discord por una
interfaz propia.

## Stack

- **AdonisJS 6** (backend y servidor de la app)
- **Inertia.js + Vue 3** para el front, dentro del mismo proyecto (no hay API separada)
- **MongoDB + Mongoose** (base `aoe_web`, separada de la que usa el bot)
- **Adonis Transmit** (SSE) para actualizar la cola en vivo sin recargar
- **Tailwind CSS 4** con paleta inspirada en AoE2

## Requisitos

- Node.js 20.6 o superior
- MongoDB corriendo en local (`mongodb://localhost:27017`)

Si no tienes Mongo instalado, con Docker:

```bash
docker run -d -p 27017:27017 --name aoe_mongo mongo:7
```

## Instalación

```bash
npm install
```

Copia el archivo de variables y complétalo:

```bash
cp .env.example .env
```

Variables importantes:

| Variable | Para qué sirve |
|---|---|
| `MONGO_URI` | Base de datos. Por defecto `mongodb://localhost:27017/aoe_web` |
| `APP_URL` | URL pública de la app. Steam vuelve aquí tras el login |
| `STEAM_API_KEY` | Tu key de https://steamcommunity.com/dev/apikey |
| `ALLOW_DEV_LOGIN` | `true` habilita el login de prueba sin Steam. **Debe ser `false` en producción** |
| `APP_KEY` | Clave de sesión. Genérala con `node ace generate:key` |

Si usas MongoDB Atlas y `mongodb+srv://...` te da `querySrv ECONNREFUSED` en Node,
usa la cadena estándar con hosts explícitos en lugar del formato SRV. Atlas
expone esos hosts en la pestaña de conexión para drivers.

## Carga inicial de datos

```bash
node ace seed:maps
```

Carga los 26 mapas con sus probabilidades y puntajes de civilizaciones desde
`database/data/maps.json` (export de la base del bot).

```bash
node ace seed:test-players
```

Crea 8 jugadores de prueba (`test-1` … `test-8`) que entran sin pasar por Steam.
`test-1` queda como administrador. Sirven para llenar una cola de equipos, que
necesita 4, 6 u 8 jugadores.

## Levantar el proyecto

```bash
npm run dev
```

Abre http://localhost:3333.

- Con `ALLOW_DEV_LOGIN=true` la portada muestra los 8 botones de usuarios de prueba.
- Para probar una partida de equipos, abre varias ventanas privadas (cada una
  necesita su propia sesión) y entra con un usuario distinto en cada una.

## Cómo funciona

### Doble ELO

Cada jugador tiene `elo_solo` y `elo_team` independientes, ambos empiezan en
**1600**. Una partida 1v1 nunca toca el ELO de equipos y viceversa.

El cálculo está en `app/services/elo_service.ts`, portado tal cual de
`utils/elo.py` del bot:

- Cada jugador se compara con **su propio ELO** contra el **promedio del equipo
  rival**, así que en equipos el más fuerte gana menos y pierde más.
- El factor **K** es único por partida según el promedio de todos los jugadores
  (40 bajo 1600, 32 entre 1600 y 2099, 24 de 2100 en adelante).
- Topes de seguridad: mínimo ±3, máximo ±50 por partida.

Los parámetros están marcados arriba del archivo para ajustarlos sin tocar la lógica.

### Cola y balanceo

`app/services/queue_service.ts` mantiene una cola en memoria por modo. Cuando
llega al tamaño válido (2 para 1v1; 4, 6 u 8 para equipos) dispara la partida:
arma los equipos, elige mapa y crea el match. Los jugadores en la página son
redirigidos automáticamente por SSE.

El balanceo (`team_balance_service.ts`) prueba 5000 particiones al azar y elige
la de menor costo, combinando diferencia de ELO total y diferencia entre el mejor
jugador de cada equipo (para no juntar a los dos más fuertes).

### Rotación de mapas

`map_rotation_service.ts` elige el mapa de forma ponderada por `chance`. Un mapa
que ya salió baja su probabilidad a la mitad (hasta dos veces) y nunca se repite
el mapa de la partida anterior. Desde el panel de admin se puede forzar el próximo
mapa de un modo; se consume una sola vez.

### Reporte de resultados

Cualquier jugador de la partida puede reportar quién ganó (o cancelarla, sin
cambios de ELO). Se guarda cuánto cambió el ELO de cada jugador, lo que permite
revertir con exactitud desde el panel de admin si el resultado se reportó mal.

## Panel de administración

Disponible en `/admin` para jugadores con `isAdmin`. Permite:

- **Mapas**: editar probabilidades, ver cuántas veces salió cada uno, reiniciar
  contadores y forzar el próximo mapa por modo.
- **Jugadores**: ajustar el ELO de cada modo, dar o quitar admin, sacar de la cola.
- **Partidas**: corregir un resultado mal reportado (revierte el ELO y aplica el
  correcto) o reabrir la partida para que la vuelvan a reportar.

Para hacer administrador a una cuenta de Steam:

```bash
node ace make:admin <steamId>
```

## Estructura

```
app/
  controllers/      rutas HTTP (auth, cola, partidas, rankings, perfil, admin/)
  middleware/       carga de sesión, guard de auth y de admin
  models/           esquemas de Mongoose (player, map, match, counter)
  services/         lógica portada del bot (elo, equipos, mapas, cola, partidas, steam)
commands/           node ace seed:maps, seed:test-players, make:admin
config/             configuración de Adonis (inertia, transmit, sesión, ...)
database/data/      maps.json con los 26 mapas y sus civs
inertia/
  pages/            páginas Vue (Home, Queue, Rankings, Profile, MatchDetail, Admin/)
  layouts/          layout general y layout del panel de admin
  css/app.css       paleta y componentes de AoE2
providers/          conexión a MongoDB
start/routes.ts     definición de rutas
```

## Producción

```bash
npm run build
cd build
npm ci --omit="dev"
node bin/server.js
```

Antes de desplegar: pon `ALLOW_DEV_LOGIN=false`, genera un `APP_KEY` nuevo y
apunta `APP_URL` al dominio real (Steam valida que la vuelta coincida).

Si lo despliegas en Render, define también `HOST=0.0.0.0`. Si queda en
`localhost`, el servidor arranca pero Render no puede detectarlo ni enrutarle
tráfico.
