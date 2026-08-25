# Poner la liga en línea

Guía para dejar la web accesible para todos, no solo en tu máquina. Al final
está el atajo por si quieres jugar **hoy mismo** sin montar nada.

La app necesita **dos cosas que la mayoría de los servicios instalan por
separado**: Node para la web y **Python para analizar las repeticiones**. Por eso
el proyecto trae un `Dockerfile` que arma una imagen con los dos: es lo que hace
que el análisis de repeticiones funcione en el servidor y no solo en tu PC.

---

## Atajo: jugar esta noche sin desplegar

Si lo único que quieres es que los ocho entren desde sus casas y jugar ya, no
hace falta desplegar nada: se abre un túnel a tu propia máquina.

```bash
# 1. Levanta Mongo y la app como siempre
docker start aoe_mongo
npm run dev

# 2. En otra terminal, abre el túnel (elige uno)
npx localtunnel --port 3333
# o, si tienes cuenta: ngrok http 3333
```

Te da una URL pública (algo como `https://xxx.loca.lt`). Con eso:

1. Pon esa URL en `APP_URL` dentro de tu `.env` y **reinicia** `npm run dev`.
2. En https://discord.com/developers/applications → tu app → OAuth2, agrega el
   redirect `<esa URL>/auth/discord/callback`.
3. Pasa el enlace a los jugadores.

**Lo que hay que saber**: mientras tu PC esté encendida y la terminal abierta,
funciona; si se apaga, se cae la web. La URL cambia cada vez que reinicias el
túnel, y hay que volver a actualizar `APP_URL` y el redirect de Discord. Sirve
para una noche, no para la liga.

---

## Despliegue de verdad

### 1. Base de datos

La app no lleva la base dentro: necesita un MongoDB al que conectarse desde
internet. La opción gratuita es **MongoDB Atlas**:

1. Crea un clúster gratuito (M0) en https://cloud.mongodb.com
2. En **Database Access**, crea un usuario con contraseña.
3. En **Network Access**, permite el acceso desde donde corra la app. Si el
   servicio no te da IPs fijas, toca `0.0.0.0/0`.
4. Copia la cadena de conexión y ponle al final el nombre de la base:
   `.../aoe_web`

> Si `mongodb+srv://...` te da `querySrv ECONNREFUSED`, usa la cadena estándar
> con los hosts explícitos en vez del formato SRV. Atlas la ofrece en la misma
> pantalla, en la pestaña de drivers.

**Antes de nada, haz una copia de la base local si ya tienes historial**:

```bash
docker exec aoe_mongo mongodump --db aoe_web --archive=/tmp/aoe.archive
docker cp aoe_mongo:/tmp/aoe.archive ./aoe.archive
# y para subirla a Atlas:
mongorestore --uri "<tu cadena de Atlas>" --archive=./aoe.archive
```

### 2. Probar la imagen antes de subirla (opcional pero recomendable)

Si tienes Docker, comprueba en tu máquina lo mismo que va a correr en el
servidor:

```bash
docker build -t aoe-web .

docker run --rm -p 3400:3333 \
  -e MONGO_URI="mongodb://host.docker.internal:27017/aoe_web" \
  -e APP_KEY="pon-aqui-una-clave-de-32-caracteres" \
  -e APP_URL="http://localhost:3400" \
  aoe-web
```

`host.docker.internal` es como el contenedor llega al Mongo que corre en tu
máquina; desde dentro, `localhost` sería el propio contenedor.

Abre http://localhost:3400. Y para confirmar que el analizador está dentro:

```bash
docker run --rm --entrypoint /app/.venv/bin/python aoe-web -c "import mgz; print('ok')"
```

### 3. Desplegar la imagen

Sirve cualquier servicio que acepte un `Dockerfile` (Render, Railway, Fly.io, un
VPS). Con **Render**:

1. Sube el proyecto a GitHub.
2. En Render: **New → Blueprint**, elige el repositorio y confirma. El
   `render.yaml` del proyecto crea el servicio ya en Docker y, de paso, el cron
   de repeticiones. Te irá pidiendo las variables.

También puedes hacerlo a mano con **New → Web Service** eligiendo **Docker** en
**Language**; en ese caso deja vacíos los comandos de build y arranque, ya están
en el `Dockerfile`.

La primera construcción tarda varios minutos: instala Node, Python y compila.
Las siguientes son más rápidas.

> **Un servicio ya creado no se puede pasar a Docker desde el panel.** Render no
> lo permite: el runtime se elige al crear el servicio y su documentación dice
> que cambiarlo solo es posible por API o Blueprint. Si tienes uno funcionando
> como Node, lo práctico es crear otro con el Blueprint y apuntarlo a la misma
> base de datos; cuando responda bien, borras el viejo.

#### Mientras tanto: analizar repeticiones desde tu PC

Si el servicio sigue como Node, la web funciona entera salvo el análisis de
repeticiones, que necesita Python. No hace falta esperar: el comando lee y
escribe en la base, así que puedes ejecutarlo **en tu máquina apuntando a la
base de producción** y el resultado aparece en la web para todos.

```bash
MONGO_URI="<la cadena de producción>" node ace fetch:replays
```

Las repeticiones siguen disponibles unos dos meses en los servidores del juego,
así que no corre prisa.

### 4. Variables de entorno

| Variable | Valor |
|---|---|
| `MONGO_URI` | La cadena de Atlas, terminada en `/aoe_web` |
| `APP_KEY` | Genérala con `node ace generate:key`. **Una nueva, no la de desarrollo** |
| `APP_URL` | La URL pública que te dé el servicio, sin barra final |
| `HOST` | `0.0.0.0` — ya viene puesto en el Dockerfile |
| `ALLOW_DEV_LOGIN` | `false`. Si lo dejas en `true`, cualquiera entra como cualquiera |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | De tu app de Discord |
| `DISCORD_GUILD_ID` | El id de tu servidor: solo sus miembros podrán entrar |
| `ADMIN_DISCORD_IDS` | Tu id de Discord, para ser admin siempre |
| `PYTHON_BIN` | No la toques: el Dockerfile ya apunta al intérprete correcto |
| `PORT` | Lo pone el servicio solo. La imagen trae 3333 por si acaso |
| `SESSION_DRIVER` | Ya viene puesto (`cookie`). No hace falta tocarlo |

La imagen trae valores por defecto para `PORT`, `HOST`, `LOG_LEVEL`,
`SESSION_DRIVER`, `NODE_ENV` y `ALLOW_DEV_LOGIN` (en `false`), así que aunque
olvides alguna, arranca y lo hace con la opción segura. Las que **sí** tienes
que poner son `MONGO_URI`, `APP_KEY` y `APP_URL`.

En Discord (OAuth2 → Redirects) agrega `<APP_URL>/auth/discord/callback`.

### 5. Carga inicial

Con el servicio ya en marcha, desde su consola (en Render: pestaña **Shell**):

```bash
node ace seed:maps            # los 26 mapas con sus civs
node ace import:bot-players   # opcional: los ELO que ya tenían en el bot
```

### 6. Repeticiones automáticas

Para que la web baje sola las repeticiones hacen falta dos cosas:

1. **Los ids de perfil de AoE2** de cada jugador, en `/admin/players`. Sin al
   menos tres, no se puede reconocer la partida.
2. **Un cron** que reintente, porque el juego tarda en publicar el archivo.
   En Render: **New → Cron Job**, mismo repositorio, cada 6 horas:

```bash
node ace fetch:replays
```

Si prefieres no montar el cron, cada partida tiene el botón «Buscar en el juego»
en su página de estadísticas, y siempre queda la subida manual del archivo.

---

## Comprobaciones después de desplegar

```bash
# La portada responde
curl -I https://<tu-dominio>/

# El analizador de repeticiones existe en el servidor (desde la Shell del servicio)
$PYTHON_BIN scripts/parse_replay.py            # debe decir "uso: ..." y salir con 2
$PYTHON_BIN -c "import mgz; print('mgz ok')"
```

En la web: entra con Discord, mira que `/rankings` y `/stats` carguen, y que en
`/admin/settings` estén los ajustes de sala.

---

## Mantenimiento

- **Copias de seguridad**: si usas Atlas, el plan gratuito no las incluye.
  Programa un `mongodump` periódico contra la cadena de Atlas y guárdalo fuera.
- **Actualizar el analizador**: cuando AoE2 rompa el formato de las
  repeticiones, cambia el hash de `mgz` en `requirements.txt` por el de un fork
  al día y vuelve a desplegar (ver el README).
- **Una sola instancia**: la cola vive en memoria y se copia a Mongo, así que
  sobrevive a un reinicio, pero **no** a dos procesos a la vez. No subas el
  número de instancias sin mover eso a Redis antes.
