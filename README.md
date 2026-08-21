# AoE2 Ranked Chile

Ranked propio de Age of Empires II por equipos, con login de Discord, cola de
matchmaking, ELO, reparto automático de colores y civilizaciones, y panel de
administración.

Es la migración a web del bot de Discord `bot-aoe-ranked`: se portó la lógica de
balanceo de equipos, rotación de mapas y reparto de civilizaciones, y se
reemplazó Discord por una interfaz propia.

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

Los mapas que **ya existen no se tocan**: sus probabilidades y sus puntajes de
civilización se editan desde `/admin/maps` y el comando no debe pisar ese
trabajo. Para volver a los valores del archivo, `node ace seed:maps --force`.

```bash
node ace seed:test-players
```

Crea 8 jugadores de prueba (`test-1` … `test-8`) que entran sin pasar por Discord.
`test-1` queda como administrador. Sirven para llenar una cola, que necesita 4,
6 u 8 jugadores.

## Levantar el proyecto

```bash
npm run dev
```

Abre http://localhost:3333.

- Con `ALLOW_DEV_LOGIN=true` la portada muestra los 8 botones de usuarios de prueba.
- Para probar una partida, abre varias ventanas privadas (cada una necesita su
  propia sesión) y entra con un usuario distinto en cada una.
- Una partida en la que **todos** son usuarios de prueba no toca la base: no
  mueve ELO, no gasta contadores de mapa y no queda en el historial.

## Tests

```bash
npm test
```

La suite unitaria cubre las piezas de decisión (ELO, balanceo, civilizaciones,
colores, rotación de mapas). Todas reciben su fuente de azar por parámetro, así
que los tests fijan la semilla y no quedan intermitentes.

No hace falta tener Mongo levantado: en entorno de test el provider no se
conecta (`providers/mongodb_provider.ts`) y las variables salen de `.env.test`.

## Cómo funciona

### ELO: puntos fijos

Cada partida mueve **15 puntos**: cada jugador del equipo ganador suma 15 y cada
uno del perdedor resta 15. No influye el ELO de nadie ni lo desparejo que sea el
cruce, y lo que gana un equipo es exactamente lo que pierde el otro.

Es a propósito: con la expectativa del Elo clásico, ganarle al favorito daba 3
puntos y perder contra el último costaba 40, lo que desincentivaba jugar. Así el
rating es directamente *victorias menos derrotas*.

Para cambiar cuánto vale una partida se toca una sola constante,
`PUNTOS_POR_PARTIDA` en `app/services/elo_service.ts`.

**ELO inicial**: quien ya jugaba en el bot conserva su rating — se importa con
`node ace import:bot-players` (ver más abajo). Quien entra por primera vez
arranca en **1600**.

### Cola

`app/services/queue_service.ts` mantiene una cola en memoria.

La partida **no arranca sola**: cuando la cola tiene un tamaño jugable (4, 6 u 8)
se habilita el botón `14!`, igual que en el bot de Discord. Lo puede pulsar
**cualquiera de los que están en esa cola**, no hace falta un admin.

Es a propósito: si arrancara sola al llegar al primer tamaño válido, un 3v3 o un
4v4 serían imposibles, porque dispararía un 2v2 apenas entra el cuarto jugador.
Con el botón, el grupo decide si juega ya o espera a juntar más gente.

Al lanzar se arman los equipos, se sortea el mapa, se reparten colores y civs, y
se guarda una copia de los ajustes de sala. Los jugadores que están en la página
son redirigidos automáticamente por SSE.

### Balanceo de equipos

`team_balance_service.ts` prueba 5000 particiones al azar y elige la de menor
costo, combinando la diferencia de ELO total y la diferencia entre el mejor
jugador de cada equipo (para no juntar a los dos más fuertes).

### Civilizaciones (segundo nivel de balance)

Cada mapa trae en `civ_rating` un puntaje por civilización: lo fuerte que es esa
civ **en ese mapa** (Britons 99 en Arabia, Goths 84). `civ_assignment_service.ts`
—portado de `assign_civs` del bot— lo usa para emparejar la partida después de
armar los equipos:

1. El equipo con más ELO sumado recibe civs al azar.
2. Al equipo con menos ELO se le busca la combinación de civs cuyo promedio
   quede lo más cerca posible de `promedio_del_fuerte + difELO / 75`.

O sea: mientras más desparejo quede el cruce, mejores civs le tocan al equipo
débil. Con equipos parejos ambos reciben civs equivalentes.

Cada jugador recibe además una **civ alternativa** de fuerza parecida (hasta 2
puntos de diferencia), por si la principal no le acomoda. Ninguna civilización
se repite entre los ocho jugadores.

Los puntajes se editan mapa por mapa en `/admin/maps` → columna «civs». Una
civilización que el mapa no califica vale 90.

### Colores

El equipo 1 se queda con los colores **impares** (1 azul, 3 verde, 5 cian, 7 gris)
y el equipo 2 con los **pares** (2 rojo, 4 amarillo, 6 morado, 8 naranja), así se
distingue de un vistazo quién es aliado dentro del juego. Se asignan solos al
lanzar y quedan guardados en la partida.

### Ajustes de la sala

En `/admin/settings` se define con qué configuración se crea la partida en AoE2:
tipo de partida, tamaño del mapa, dificultad, velocidad, población, edad inicial,
recursos, condición de victoria, revelar mapa, equipos bloqueados, todas las
tecnologías y **posiciones** (aleatorias o que cada uno elija la suya).

Son únicos para toda la liga y se muestran en la cola, en la portada y en el
detalle de cada partida. Cada partida guarda una **copia** de los ajustes al
crearse, así el historial sigue mostrando cómo se jugó realmente aunque después
se cambien.

### Sonido de derrota

Cuando alguien reporta el resultado, la página de la partida se actualiza sola
para todos los que la tengan abierta (SSE, canal `match/<numero>`) y **solo los
jugadores del equipo perdedor escuchan un sonido**. El ganador no oye nada, y
una partida cancelada no suena para nadie.

El archivo es `public/sounds/defeat.mp3`. Si no está, la web sintetiza un
"wah wah wah waaah" con la Web Audio API, así que funciona sin agregar nada. El
servidor avisa por props compartidas si el archivo existe (`hasDefeatSound`),
para no pedir un mp3 inexistente y ensuciar la consola con un 404.

Se puede apagar con el botón del altavoz en la barra superior; la preferencia se
guarda en ese navegador. El volumen está al 35% (`inertia/lib/sound.ts`).

Detalle: los navegadores bloquean el audio hasta que hay interacción con la
página. Como Inertia no recarga el documento, el clic con el que entraste a la
cola o lanzaste la partida ya sirve. Si aun así lo bloquea, se ignora en
silencio.

### Rotación de mapas

`map_rotation_service.ts` elige el mapa de forma ponderada por `chance`. Un mapa
que ya salió baja su probabilidad a la mitad (hasta dos veces) y nunca se repite
el mapa de la partida anterior. Desde el panel de admin se puede forzar el
próximo mapa; se consume una sola vez.

**Imágenes**: el detalle de cada partida muestra la foto del mapa. Los archivos
están en `public/maps/` (copiados del bot) y se resuelven por convención de
nombre: el nombre del mapa en minúsculas y sin espacios más `.png` — *African
Clearing* → `africanclearing.png`.

Los mapas se agregan desde `/admin/maps`; la lista marca los que todavía no
tienen imagen. Si falta, el recuadro simplemente no se muestra: la partida se ve
igual.

### Estadísticas

`/stats` muestra una tabla con todos los jugadores registrados: partidas
jugadas, victorias, derrotas, porcentaje de victorias, racha actual y ELO. Las
columnas son ordenables, hay buscador por nombre y una casilla para ocultar a
quien no ha jugado. Las partidas **canceladas** (`winner = 0`) no cuentan.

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

### Reporte de resultados

Cualquier jugador de la partida puede reportar quién ganó (o cancelarla, sin
cambios de ELO). La partida se cierra **antes** de tocar el ELO, con una
escritura condicionada a que siguiera en curso: si dos jugadores reportan a la
vez, solo uno se queda con ella y los puntos se aplican una sola vez.

Se guarda cuánto cambió el ELO de cada jugador, lo que permite revertir con
exactitud desde el panel de admin si el resultado se reportó mal.

### Importar jugadores del bot

```bash
node ace import:bot-players --dry-run
node ace import:bot-players
```

Copia los jugadores de la base del bot (`aoe_bot.players`) a la web con su
`elo_team`, usando el id de Discord como `userId`. Así la liga arranca con el
rating que ya tenían. A quien ya exista en la web **no se le toca el ELO**: el de
esta liga manda sobre el del bot.

El nombre y el avatar se actualizan cuando cada uno entra con Discord.

### Traducir ids de un jugador (caso raro)

```bash
node ace map:player <idViejo> <idNuevo> --dry-run
```

Reescribe el id de un jugador dentro del historial: en `team1`/`team2` y también
la clave dentro de `elo_changes` (que está indexado por jugador). Con el login
de Discord no debería hacer falta; queda por si alguien cambia de cuenta.

## Panel de administración

Disponible en `/admin` para jugadores con `isAdmin`. Permite:

- **Mapas**: agregar y eliminar mapas, editar probabilidades y tipo, ver cuántas
  veces salió cada uno, reiniciar contadores y forzar el próximo mapa. Un mapa
  nuevo puede copiar las civilizaciones de otro para no escribir las 45 a mano.
- **Civilizaciones**: editar el puntaje de cada civilización **por mapa**
  (agregar, renombrar, quitar), y agregar o quitar una civilización de todos los
  mapas de una vez, para cuando sale una nueva.
- **Jugadores**: ajustar el ELO, dar o quitar admin, sacar de la cola, borrar.
- **Partidas**: corregir un resultado mal reportado (revierte el ELO y aplica el
  correcto) o reabrir la partida para que la vuelvan a reportar.
- **Sala**: los ajustes con los que se crea la partida en AoE2.

### Quién es administrador

Hay dos formas:

**1. Permanente, por `.env`** — los ids de Discord listados en
`ADMIN_DISCORD_IDS` quedan admin en cada login, para siempre:

```bash
ADMIN_DISCORD_IDS=326566738026168320,203254476289736704
```

Si a alguno le quitan el rol (a mano en la base o por error), vuelve a ser admin
la próxima vez que entre. El panel no deja quitarles el rol ni borrarlos:
primero hay que sacarlos de la variable.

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
  models/           esquemas de Mongoose (player, map, match, counter, settings)
  services/         lógica portada del bot (elo, equipos, civs, mapas, cola, sala)
commands/           node ace seed:maps, seed:test-players, make:admin, ...
config/             configuración de Adonis (inertia, transmit, sesión, ...)
database/data/      maps.json con los 26 mapas y sus civs
inertia/
  pages/            páginas Vue (Home, Queue, Rankings, Profile, MatchDetail, Admin/)
  components/       piezas reutilizables (ficha de ajustes de sala, bandera)
  layouts/          layout general y layout del panel de admin
  css/app.css       paleta y componentes de AoE2
providers/          conexión a MongoDB
tests/unit/         tests de las funciones de decisión
start/routes.ts     definición de rutas
```

## Estado en memoria

La cola, el mapa forzado, el último mapa jugado y las partidas de prueba viven en
la memoria del proceso. La app está pensada para **una sola instancia**: al
reiniciarse se vacía la cola, y con dos instancias cada una tendría la suya
(Transmit también está sin transporte compartido). Si algún día hace falta
escalar, eso es lo primero que hay que mover a Mongo o Redis.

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
