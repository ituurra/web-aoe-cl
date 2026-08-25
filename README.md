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
| `PYTHON_BIN` | Intérprete que analiza las repeticiones. Vacío = el de `.venv`, y si no existe, `python` |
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

No hace falta tener Mongo levantado para la suite unitaria: en entorno de test
el provider no se conecta (`providers/mongodb_provider.ts`) y las variables salen
de `.env.test`.

La suite **funcional** (`tests/functional/`) sí necesita Mongo, porque comprueba
la cadena entera —sesión, middleware y ruta— para saber quién puede hacer qué:
que un jugador normal no pueda subir ni borrar una repetición, que sin sesión no
se pase, y que el panel de administración esté cerrado. Si no hay Mongo, esos
tests **se saltan** en vez de fallar, para que `npm test` siga sirviendo:

```bash
docker start aoe_mongo && node ace test functional
```

Cada push pasa por CI (`.github/workflows/ci.yml`): lint, tipos y tests con Node
22, más una comprobación aparte de que el analizador de Python instala y
arranca.

**Con Node 24 el comando termina en error aunque diga `PASSED`.** El proceso
revienta con un *segfault* al salir, ya con todos los tests pasados, dentro del
cargador de TypeScript (`ts-node-maintained`): es un desbordamiento de pila que
se dispara por la cantidad de archivos cargados, así que aparece al agregar
cualquier `.spec` nuevo. No es la suite. Se evita usando **Node 22 LTS**; el
valor de `--stack-size` que lo esquiva depende de la consola, así que no está
puesto en el script.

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

### Estadísticas de una partida (post-partida)

Cuando la partida se reporta, su página muestra el botón **Ver estadísticas**,
que lleva a `/matches/<n>/stats`. Ahí está el resumen de esa partida concreta:

- **Titulares**: duración, si ganó el favorito o hubo sorpresa, el reparto de
  civilizaciones y cuántas veces se había jugado ese mapa.
- **ELO con el que llegaron**: cuánto sumaba cada equipo y qué tan desparejo
  quedó el cruce.
- **Jugador por jugador**: ELO antes → después, civilización, récord histórico,
  récord en ese mapa, récord con esa civilización, récord contra los rivales de
  esa partida, racha y los últimos cinco resultados.
- **Cara a cara**: matriz de cada jugador del equipo 1 contra cada uno del
  equipo 2, con su historial de enfrentamientos.
- **Estos mismos equipos**: si los ocho ya se habían enfrentado con el mismo
  reparto, cómo va la serie.

Todo se compara contra el historial **anterior** a esa partida: en la #40
interesa con qué números llegaba cada uno, no los de hoy. Por eso las consultas
de `app/services/match_stats_service.ts` filtran por `game_number` menor.

La duración que se muestra es el tiempo entre el lanzamiento y el reporte del
resultado, que es una cota superior: nadie reporta en el segundo exacto en que
termina la partida. Se etiqueta como tal para no hacerla pasar por la duración
real.

### Informe de la jornada

`/jornada` resume una noche de juego: quién subió y quién bajó, la sorpresa del
día, el mejor eAPM, cómo terminó cada jugador y las partidas que se jugaron, con
enlace a las estadísticas de cada una. El desplegable de arriba permite ver
jornadas anteriores (`/jornada/2026-08-23`).

**Qué cuenta como una jornada**: todo lo jugado desde las **6 de la mañana** de
un día hasta las 5:59 del siguiente, en horario de Chile. El corte no es la
medianoche a propósito: se juega de noche y una sesión que cruza las 00:00 se
partiría en dos informes, dejando "la jornada del sábado" con dos partidas y
"la del domingo" con las otras seis. Se cambia en `GAME_DAY_CUTOFF_HOUR`
(`app/services/session_report_service.ts`).

El informe **se calcula al vuelo** cada vez que se pide, no se guarda: son pocas
partidas por noche, y así el resumen se corrige solo si un administrador arregla
un resultado mal reportado.

La sorpresa del día es la victoria del equipo que llegaba con menos ELO sumado,
la de mayor diferencia. El mejor eAPM sale de las repeticiones analizadas y se
cruza por color, así que muestra el nombre de la liga y no el del juego.

### Entrar a la sala desde la web

La página de una partida **en curso** lista las salas que hay abiertas en AoE2
ahora mismo, para no tener que buscar la de la liga dentro del juego. Se filtra
por **servidor** —la liga juega en `chilecentral`, que es lo que viene
preseleccionado— y por nombre; el servidor elegido se recuerda en ese navegador.

El botón «Entrar» es un enlace `aoe2de://0/<id>`, un protocolo que atiende el
propio juego instalado: al pulsarlo, Windows abre AoE2 y mete al jugador en la
sala. La web no entra a ningún sitio, solo arma el enlace. Al lado va la
alternativa `steam://joinlobby/...` por si ese protocolo no está registrado,
que depende de cómo se instaló el juego.

La lista sale de la misma API pública de Relic que usa el navegador de salas del
juego (`findAdvertisements`), a través de `/lobbies`. Se guarda diez segundos en
memoria porque la piden todos los jugadores a la vez, y la página la refresca
sola cada quince.

**Cuidado con el id de sala de Steam**: ronda los 1,1 · 10^17 y no cabe en un
número de JavaScript, que llega hasta 9 · 10^15. Con `JSON.parse` a secas los
últimos dígitos cambian y el enlace lleva a ninguna parte, así que se lee
conservando el texto original del número (`parseLobbies`).

### Repeticiones (.aoe2record)

La web **baja sola** la repetición de cada partida desde las APIs públicas del
juego, y un **administrador** puede subirla a mano si eso falla. Con la
repetición analizada, la página muestra además de lo anterior:

- La **duración real** en vez del tiempo hasta el reporte.
- Por jugador: la **civilización que realmente jugó** (si no es la que le tocó,
  se marca), su **eAPM** y en qué minuto subió a **Feudal, Castillos e
  Imperial**.
- Tres **gráficos por jugador** con las subidas de edad marcadas sobre la curva:
  APM minuto a minuto, **crecimiento** (todo lo que tenía vivo: aldeanos,
  ejército y edificios) y **recursos sin gastar** en el banco.
- **Qué hizo cada uno**: unidades y edificios que pidió, tecnologías con su
  minuto y en qué minuto se rindió.
- El **chat** de la partida y el tiempo de transición de cada edad (lo que tardó
  desde que la pidió hasta que llegó).
- El **ganador según la repetición**. Si no coincide con lo reportado a mano, se
  avisa en rojo: es la forma de cazar un resultado mal reportado.

Solo el administrador puede subirla a propósito: el análisis reescribe datos de
una partida ya cerrada, y con ocho jugadores subiendo su copia se pisarían.

#### Bajarla sola de las APIs del juego

Para que la web la encuentre, cada jugador necesita guardado su **id de perfil
de AoE2** en `/admin/players` (el número que sale en la URL de su perfil
oficial). Con eso:

1. Se pide a la API de Relic el historial reciente de esos perfiles. Incluye las
   partidas de **sala personalizada**, que son las que juega la liga, con el
   nombre de la sala.
2. Se busca cuál corresponde a la partida de la liga: la que comparta más
   jugadores y, a igualdad, la primera que empezó **después** del lanzamiento.
   Es importante que sea "después" y no "la más cercana": encadenando partidas
   con la misma gente, la anterior queda a pocos minutos del lanzamiento de la
   siguiente y se colaba la repetición equivocada. Si ninguna candidata alcanza
   la mayoría de los jugadores, no se cuelga ninguna.
3. Con el id de esa partida se descarga el archivo de
   `api.ageofempires.com`, que lo entrega en un zip y sin pedir autenticación.

**El juego tarda en publicar la repetición.** Recién terminada la partida
responde 404 y un rato después, 200. Por eso al reportar el resultado se intenta
una vez —sin bloquear a quien reporta— y el trabajo de verdad lo hace un comando
que conviene dejar en un cron cada pocas horas:

```bash
node ace fetch:replays              # repasa los últimos 30 días
node ace fetch:replays --days=7
node ace fetch:replays --dry-run    # solo dice qué haría
```

**Caducan.** Las partidas de hace un par de meses siguen disponibles y las de
hace medio año ya no, así que esto no sirve para rescatar historial viejo.

Las dos APIs son públicas pero no hay contrato: si cambian, deja de encontrar
partidas y queda la subida manual. Nada más se rompe.


**Cómo se emparejan los jugadores**: por el **color**. El nombre dentro del juego
no tiene por qué ser el de Discord, pero el color lo reparte la liga al lanzar la
partida y es el que cada uno usa en la sala. A quien no calce por color se le
nombra aparte y sus datos no se muestran.

El archivo queda en `storage/replays/<número>.aoe2record` (fuera de `public`: no
se sirve) y el resumen en `Match.replay`.

#### Los gráficos

Va **un gráfico por jugador** en vez de todas las líneas superpuestas: con seis
u ocho encima no se distingue ninguna, y los colores de AoE2 (verde, cian, gris)
tampoco se diferencian bien entre sí. Todos comparten la misma escala vertical,
que es lo que permite compararlos; si cada uno se escalara a su propio máximo,
una curva plana y una explosiva se verían iguales. Al pasar el puntero, la
cruceta se mueve a la vez en todos para leer el mismo minuto en cada jugador.
El botón de arriba cambia la métrica de los seis paneles a la vez: dieciocho
gráficos en pantalla no los mira nadie.

**APM**: cuenta lo mismo que el eAPM de mgz —toda acción del jugador que no sea
de la IA—, pero repartido en ventanas de un minuto en vez de promediado sobre la
partida entera, así que **el promedio de cada curva coincide con el eAPM** que se
muestra en la tabla. Ojo con leerlo como habilidad: más de la mitad de las
acciones de una partida son órdenes de movimiento, de modo que mide actividad,
no eficacia. La ventana se cambia en `APM_BUCKET_SECONDS`
(`scripts/parse_replay.py`).

**Crecimiento** y **recursos sin gastar** salen de la serie que graba el propio
juego. Esa serie **no va a ritmo constante** (en una partida de prueba las
primeras filas iban cada 6,5 s y la media acabó en 9,2 s), así que se guarda el
instante de cada punto, uno a uno, en `timeseriesSeconds`. Dando por bueno el
primer intervalo, el eje de tiempo se quedaba corto y la curva parecía terminar
diez minutos antes que la partida.

Las repeticiones ya subidas conservan los datos con los que se analizaron; para
recalcularlas hay que volver a subir el archivo.

#### Requisitos

El análisis lo hace `scripts/parse_replay.py` con la librería
[mgz](https://github.com/happyleavesaoc/aoc-mgz), en un proceso aparte:

```bash
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # Linux/Mac: .venv/bin/pip
```

Hace falta tener `git` disponible: la librería se instala desde un repositorio
(ver más abajo por qué).

La web busca el intérprete en `.venv` del proyecto; si no está, usa el `python`
del sistema. Con `PYTHON_BIN` en el `.env` se apunta a otro.

#### Por qué mgz sale de un fork y no de PyPI

AoE2 DE **cambia el formato de las repeticiones en cada parche**: se mueven los
offsets de la cabecera y el parser deja de leerlas hasta que alguien lo corrige.
Es la razón por la que los sitios que analizan repeticiones mantienen su parser
al día como parte de su operación; no usan ninguna vía distinta.

El mgz oficial de PyPI (1.8.51) se quedó en `save_version 66.6` y su repositorio
no recibe commits desde marzo de 2026. Las repeticiones actuales son `save 68`,
así que `requirements.txt` apunta a un **fork que sí las lee**
([CliveUnger/aoc-mgz](https://github.com/CliveUnger/aoc-mgz), commit *"full-parser
support for DE save_version 68"*), fijado a un hash concreto para que el código
no cambie solo.

Cuando salga un parche que rompa otra vez el formato, la subida avisará con el
número de versión exacto (`repetición VER 9.4 (save 68.0), mgz … no la
entiende`). La solución es buscar un fork al día y cambiar el hash en
`requirements.txt`; `scripts/parse_replay.py` no cambia.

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
- **Jugadores**: ajustar el ELO, guardar su **id de perfil de AoE2** (con el que
  se bajan solas sus repeticiones), dar o quitar admin, sacar de la cola, borrar.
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
                    y las estadísticas (globales y de cada partida)
commands/           node ace seed:maps, seed:test-players, make:admin, ...
config/             configuración de Adonis (inertia, transmit, sesión, ...)
database/data/      maps.json con los 26 mapas y sus civs
inertia/
  pages/            páginas Vue (Home, Queue, Rankings, Profile, MatchDetail,
                    MatchStats, Admin/)
  components/       piezas reutilizables (ficha de ajustes de sala, bandera)
  layouts/          layout general y layout del panel de admin
  css/app.css       paleta y componentes de AoE2
providers/          conexión a MongoDB
tests/unit/         tests de las funciones de decisión
start/routes.ts     definición de rutas
```

## Estado en memoria

La cola, el mapa forzado y el último mapa jugado viven en la memoria del proceso
—se leen en cada petición y en cada aviso por SSE— pero **se copian a Mongo en
cada cambio** (colección `app_state`) y se recuperan al arrancar. Así un
reinicio a mitad de armado ya no obliga a juntar a los ocho otra vez.

Las partidas de prueba siguen siendo solo de memoria, a propósito: son
efímeras por definición.

La app sigue pensada para **una sola instancia**: dos procesos tendrían cada uno
su copia en memoria y se pisarían, y Transmit tampoco tiene transporte
compartido. Para escalar de verdad, eso es lo primero que hay que mover a Redis.

## Producción

La guía completa está en **[DESPLIEGUE.md](DESPLIEGUE.md)**: base de datos,
variables, cron de repeticiones y un atajo con túnel para jugar una noche sin
montar nada.

En resumen: se despliega con el `Dockerfile` del proyecto, que trae **Node y
Python** en la misma imagen. Hace falta porque el analizador de repeticiones es
Python y los buildpacks de Render y compañía instalan un runtime u otro, no los
dos. La imagen ya define `HOST`, `PORT`, `SESSION_DRIVER` y `ALLOW_DEV_LOGIN=false`;
tú pones `MONGO_URI`, `APP_KEY` y `APP_URL`.

Compilar sin Docker sigue siendo posible (`npm run build`), pero entonces el
servidor necesita Python y `pip install -r requirements.txt` por su cuenta o el
análisis de repeticiones no funcionará.
