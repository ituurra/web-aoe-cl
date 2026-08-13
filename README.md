# AoE2 Ranked — webasdadasd

Ranked propio de Age of Empires II con login de Discord, cola de matchmaking (1v1 y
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
| `APP_URL` | URL pública de la app. Discord vuelve aquí tras el login |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | Credenciales de tu app de Discord |
| `DISCORD_GUILD_ID` | Id de tu servidor: solo sus miembros pueden entrar |
| `ADMIN_DISCORD_IDS` | Ids de Discord que son admin siempre, separados por coma |
| `ALLOW_DEV_LOGIN` | `true` habilita el login de prueba sin Discord. **Debe ser `false` en producción** |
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

Crea 8 jugadores de prueba (`test-1` … `test-8`) que entran sin pasar por Discord.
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

Cada jugador tiene `elo_solo` y `elo_team` independientes. Una partida 1v1 nunca
toca el ELO de equipos y viceversa.

**ELO inicial**: quien ya jugaba en el bot conserva su rating — se importa con
`node ace import:bot-players` (ver más abajo). Quien entra por primera vez y no
estaba en el bot arranca en **1600**.

Existe además `app/services/aoe_rating_service.ts`, que lee el ELO real de 1v1
Random Map del ladder oficial de AoE2 a partir de un steamId. Se usaba cuando el
login era con Steam y hoy no se llama desde ningún sitio; queda disponible si
algún día se agrega la opción de vincular la cuenta de Steam.

El cálculo está en `app/services/elo_service.ts`, portado tal cual de
`utils/elo.py` del bot:

- Cada jugador se compara con **su propio ELO** contra el **promedio del equipo
  rival**, así que en equipos el más fuerte gana menos y pierde más.
- El factor **K** es único por partida según el promedio de todos los jugadores
  (40 bajo 1600, 32 entre 1600 y 2099, 24 de 2100 en adelante).
- Topes de seguridad: mínimo ±3, máximo ±50 por partida.

Los parámetros están marcados arriba del archivo para ajustarlos sin tocar la lógica.

### Cola y balanceo

`app/services/queue_service.ts` mantiene una cola en memoria por modo.

La partida **no arranca sola**: cuando la cola tiene un tamaño jugable (2 para
1v1; 4, 6 u 8 para equipos) se habilita el botón de lanzar — `GO 1v1` y `14!`,
igual que en el bot de Discord. Lo puede pulsar **cualquiera de los que están en
esa cola**, no hace falta un admin.

Es a propósito: si arrancara sola al llegar al primer tamaño válido, un 3v3 o un
4v4 serían imposibles, porque la cola de equipos dispararía un 2v2 apenas entra
el cuarto jugador. Con el botón, el grupo decide si juega ya o espera a juntar
más gente.

Al lanzar se arman los equipos, se elige mapa y se crea el match; los jugadores
que están en la página son redirigidos automáticamente por SSE.

El balanceo (`team_balance_service.ts`) prueba 5000 particiones al azar y elige
la de menor costo, combinando diferencia de ELO total y diferencia entre el mejor
jugador de cada equipo (para no juntar a los dos más fuertes).

### Rotación de mapas

`map_rotation_service.ts` elige el mapa de forma ponderada por `chance`. Un mapa
que ya salió baja su probabilidad a la mitad (hasta dos veces) y nunca se repite
el mapa de la partida anterior. Desde el panel de admin se puede forzar el próximo
mapa de un modo; se consume una sola vez.

**Imágenes**: el detalle de cada partida muestra la foto del mapa. Los archivos
están en `public/maps/` (copiados del bot) y se resuelven por convención de
nombre: el nombre del mapa en minúsculas y sin espacios más `.png` — *African
Clearing* → `africanclearing.png`.

Para agregar un mapa nuevo basta con dejar su imagen ahí con ese formato. Si
falta, el recuadro simplemente no se muestra: la partida se ve igual.

### Estadísticas

`/stats` muestra una tabla con todos los jugadores registrados: partidas
jugadas, victorias, derrotas, porcentaje de victorias, racha actual y ELO.

- Se puede filtrar por **Todo / 1v1 / Equipos**; las cifras y la racha se
  recalculan según el modo elegido.
- Las columnas son ordenables (pulsando el encabezado) y hay buscador por
  nombre y una casilla para ocultar a quien no ha jugado.
- Las partidas **canceladas** (`winner = 0`) no cuentan para ninguna cifra.

El cálculo está en `app/services/stats_service.ts`: recorre las partidas
terminadas una sola vez y acumula por jugador, en vez de lanzar una consulta por
cada uno.

### Login con Discord

Se entra con Discord (OAuth2, vía `@adonisjs/ally`). El `userId` de cada jugador
**es su id de Discord**, el mismo que usaba el bot. Gracias a eso el historial
heredado enlaza solo, sin traducir ids.

Configuración:

1. Crea una aplicación en https://discord.com/developers/applications
2. En **OAuth2** agrega el redirect: `<APP_URL>/auth/discord/callback`
3. Copia `CLIENT_ID` y `CLIENT_SECRET` al `.env`

```bash
DISCORD_CLIENT_ID=...
DISCORD_CLIENT_SECRET=...
DISCORD_GUILD_ID=...      # solo miembros de ese servidor pueden entrar
```

Si `DISCORD_GUILD_ID` está puesto, tras el login se consulta la lista de
servidores del usuario (scope `guilds`) y se rechaza a quien no pertenezca al
servidor de la comunidad. Vacío = abierto a cualquier cuenta de Discord.

Ante un fallo de red al comprobar la pertenencia se **deniega** el acceso: es
preferible que alguien reintente a colar a quien no es de la comunidad.

### Importar jugadores del bot

```bash
node ace import:bot-players --dry-run
node ace import:bot-players
```

Copia los jugadores de la base del bot (`aoe_bot.players`) a la web con su
`elo_solo` y `elo_team`, usando el id de Discord como `userId`. Así la liga
arranca con el rating que ya tenían. A quien ya exista en la web **no se le
toca el ELO**: el de esta liga manda sobre el del bot.

El nombre y el avatar se actualizan cuando cada uno entra con Discord.

### Traducir ids de un jugador (caso raro)

```bash
node ace map:player <idViejo> <idNuevo> --dry-run
```

Reescribe el id de un jugador dentro del historial: en `team1`/`team2` y también
la clave dentro de `elo_changes` (que está indexado por jugador). Con el login
de Discord no debería hacer falta; queda por si alguien cambia de cuenta.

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

### Quién es administrador

Hay dos formas:

**1. Permanente, por `.env`** — los ids de Discord listados en
`ADMIN_DISCORD_IDS` quedan admin en cada login, para siempre:

```bash
ADMIN_DISCORD_IDS=326566738026168320,203254476289736704
```

Si a alguno le quitan el rol (a mano en la base o por error), vuelve a ser admin
la próxima vez que entre. El panel no deja quitarles el rol: primero hay que
sacarlos de la variable.

Se usa el **id y no el nick** a propósito: el nombre de Discord lo puede cambiar
cualquiera en segundos, así que una regla por nick permitiría que un extraño se
renombrara y se hiciera admin de la liga. El id es inmutable.

**2. Puntual, desde el panel** — un admin puede dar o quitar el rol a cualquiera
en `/admin/players`. Ese rol no se pierde al volver a entrar.

También existe el comando, útil si prefieres no tocar el `.env`:

```bash
node ace make:admin <discordId>
```

Para saber un id de Discord: activa el Modo Desarrollador en Discord (Ajustes →
Avanzado) y haz clic derecho sobre la persona → "Copiar ID".

## Estructura

```
app/
  controllers/      rutas HTTP (auth, cola, partidas, rankings, perfil, admin/)
  middleware/       carga de sesión, guard de auth y de admin
  models/           esquemas de Mongoose (player, map, match, counter)
  services/         lógica portada del bot (elo, equipos, mapas, cola, partidas, discord)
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
apunta `APP_URL` al dominio real, y agrega ese mismo dominio como redirect en
la app de Discord (`<APP_URL>/auth/discord/callback`).

Si lo despliegas en Render, define también `HOST=0.0.0.0`. Si queda en
`localhost`, el servidor arranca pero Render no puede detectarlo ni enrutarle
tráfico.
