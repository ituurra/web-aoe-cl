# La app necesita dos runtimes: Node para la web y Python para el analizador de
# repeticiones (mgz). Los buildpacks de Render y compania instalan uno u otro,
# no los dos, asi que la imagen se arma a mano.
#
# Se parte de la imagen de Node y se le agrega Python, y no al reves, porque lo
# que corre todo el rato es el servidor; Python solo se invoca al analizar una
# repeticion.

FROM node:22-trixie-slim AS build

WORKDIR /app

# Primero las dependencias: si no cambian, esta capa se reutiliza entre
# despliegues y la subida es mucho mas rapida.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN node ace build

# Las dependencias de produccion, ya dentro de la carpeta compilada.
WORKDIR /app/build
RUN npm ci --omit=dev


# Trixie (Debian 13) y no la slim por defecto: esa trae Python 3.11 y mgz
# necesita 3.12 o mas nuevo. Con bookworm la imagen no llega ni a construirse.
FROM node:22-trixie-slim AS runtime

# git hace falta porque mgz se instala desde un repositorio (ver requirements).
RUN apt-get update \
  && apt-get install --no-install-recommends -y python3 python3-pip python3-venv git \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# El analizador vive en su propio entorno de Python, igual que en desarrollo.
COPY requirements.txt ./
RUN python3 -m venv .venv && .venv/bin/pip install --no-cache-dir -r requirements.txt

COPY --from=build /app/build ./
COPY scripts ./scripts

# La web busca el interprete aqui (ver replay_service.pythonBin).
ENV PYTHON_BIN=/app/.venv/bin/python
ENV NODE_ENV=production

# El servidor tiene que escuchar en todas las interfaces, no en localhost, o el
# servicio no puede enrutarle trafico. PORT lleva un valor por defecto porque la
# app no arranca sin el: Render y compania lo sobrescriben con el suyo.
ENV HOST=0.0.0.0
ENV PORT=3333
ENV LOG_LEVEL=info
ENV SESSION_DRIVER=cookie

# En falso a proposito: si alguien olvida definirla al desplegar, la app arranca
# con el login de prueba APAGADO y no dejando entrar como cualquiera.
ENV ALLOW_DEV_LOGIN=false
EXPOSE 3333

CMD ["node", "bin/server.js"]
