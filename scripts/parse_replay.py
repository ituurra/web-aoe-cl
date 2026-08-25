"""
Analiza una repeticion de AoE2 (.aoe2record) y escribe un resumen en JSON.

Lo llama la web cuando un administrador sube la repeticion de una partida
(app/services/replay_service.ts). No imprime nada mas que el JSON en stdout,
porque el que llama lo parsea entero; los errores salen por stderr y con codigo
de salida distinto de cero.

    python scripts/parse_replay.py <archivo.aoe2record>

Del modelo completo de mgz solo se saca lo que la pagina de estadisticas
muestra: duracion real, quien gano, y por jugador su civilizacion, su color
—que es como se emparejan estos datos con los jugadores de la liga—, su eAPM y
en que minuto subio a cada edad.
"""

import collections
import io
import json
import struct
import sys
import zipfile
import zlib

from importlib.metadata import PackageNotFoundError, version as package_version

from mgz.model import parse_match

# La web lee las dos salidas como UTF-8. En Windows la consola es cp1252 y sin
# esto los acentos del mensaje de error llegan rotos.
sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')

# Nombre de la edad en mgz -> clave de salida. La Edad Oscura no interesa:
# todos empiezan ahi.
AGES = {
    'FEUDAL_AGE': 'feudal',
    'CASTLE_AGE': 'castle',
    'IMPERIAL_AGE': 'imperial',
}

# Investigar una edad es una tecnologia mas, pero interesa aparte: la diferencia
# entre pulsarla y llegar a la edad es el tiempo de transicion.
AGE_TECHS = {
    'Feudal Age': 'feudal',
    'Castle Age': 'castle',
    'Imperial Age': 'imperial',
}

# Acciones de las que se saca la produccion y la construccion.
QUEUE_ACTIONS = {'DE_QUEUE', 'QUEUE'}
BUILD_ACTIONS = {'BUILD', 'WALL'}

# Age of Empires II DE salio en 2019. Algunas repeticiones traen una fecha sin
# sentido (1970) en vez de cuando se jugo, asi que se descarta.
FIRST_VALID_YEAR = 2019

# Tamano de la ventana con la que se mide el APM a lo largo de la partida.
# Un minuto: mas fino salta demasiado entre picos y valles, mas grueso aplana
# justo lo que interesa ver (el arranque, los tiempos muertos, las peleas).
APM_BUCKET_SECONDS = 60


def seconds(delta):
    """timedelta -> segundos enteros. None si no hay dato."""
    return None if delta is None else int(delta.total_seconds())


def age_key(uptime):
    """Nombre de la edad de un evento de subida, o None si no interesa."""
    name = getattr(uptime.age, 'name', str(uptime.age)).upper()
    return AGES.get(name)


def apm_series(match):
    """
    Acciones por minuto de cada jugador, ventana a ventana.

    Cuenta lo mismo que el eAPM de mgz (toda accion del jugador que no sea de
    la IA), pero repartido en el tiempo en vez de promediado sobre la partida
    entera. Asi la suma de la serie, dividida por la duracion, vuelve a dar el
    eAPM que se muestra al lado.

    La ultima ventana casi nunca esta completa —una partida no termina en un
    minuto redondo—, asi que se divide por los segundos que duro de verdad; si
    no, el ultimo punto siempre aparecia hundido.
    """
    total_seconds = match.duration.total_seconds() if match.duration else 0
    if total_seconds <= 0:
        return {}, 0

    buckets = int(total_seconds // APM_BUCKET_SECONDS) + 1
    counts = {player.number: [0] * buckets for player in match.players}

    for action in match.actions:
        if action.player is None:
            continue

        series = counts.get(action.player.number)
        if series is None:
            continue

        index = int(action.timestamp.total_seconds() // APM_BUCKET_SECONDS)
        if 0 <= index < buckets:
            series[index] += 1

    # Cuantos segundos dura cada ventana; la ultima puede ser mas corta.
    spans = [
        min(APM_BUCKET_SECONDS, total_seconds - i * APM_BUCKET_SECONDS) for i in range(buckets)
    ]

    series = {}
    for number, values in counts.items():
        series[number] = [
            round(count / (span / 60)) if span > 0 else 0 for count, span in zip(values, spans)
        ]

    return series, buckets


def timeseries_of(player):
    """
    Recursos en el banco y objetos vivos, tal como los graba la repeticion.

    Son dos series paralelas a la del APM pero con su propio ritmo (la
    repeticion las escribe cada pocos segundos, no cada minuto), asi que se
    devuelven crudas junto al intervalo entre filas.
    """
    return (
        [row.total_resources for row in player.timeseries],
        [row.total_objects for row in player.timeseries],
    )


def timeseries_seconds(match):
    """
    Segundo de partida de cada fila de la serie.

    Se guardan uno a uno en vez de un intervalo fijo porque el juego no las
    graba a ritmo constante: en esta partida las primeras van cada 6,5 s y la
    media acaba siendo de 9,2 s. Dando por bueno el primer intervalo, el eje del
    grafico se quedaba corto y la curva parecia terminar antes que la partida.

    Todos los jugadores comparten los mismos instantes, asi que basta una lista.
    """
    for player in match.players:
        if player.timeseries:
            return [seconds(row.timestamp) for row in player.timeseries]
    return []


def build_order(match):
    """
    Que produjo, construyo e investigo cada jugador.

    Las ordenes de produccion no son unidades terminadas —se puede cancelar una
    cola, y la partida puede acabar con gente dentro— pero son lo que hay: la
    repeticion guarda ordenes, no resultados.
    """
    units = collections.defaultdict(collections.Counter)
    buildings = collections.defaultdict(collections.Counter)
    techs = collections.defaultdict(list)
    age_clicks = collections.defaultdict(dict)
    resigns = []

    for action in match.actions:
        player = action.player
        name = action.type.name

        if name == 'RESIGN' and player is not None:
            resigns.append({'player': player.number, 'at': seconds(action.timestamp)})
            continue

        if player is None:
            continue

        if name in QUEUE_ACTIONS:
            unit = action.payload.get('unit')
            if unit:
                units[player.number][unit] += action.payload.get('amount', 1) or 1

        elif name in BUILD_ACTIONS:
            building = action.payload.get('building')
            if building:
                buildings[player.number][building] += 1

        elif name == 'RESEARCH':
            tech = action.payload.get('technology')
            if not tech:
                continue

            age = AGE_TECHS.get(tech)
            if age:
                # Se puede pulsar dos veces (cancelar y repetir): vale la primera.
                age_clicks[player.number].setdefault(age, seconds(action.timestamp))
            else:
                techs[player.number].append({'name': tech, 'at': seconds(action.timestamp)})


    return units, buildings, techs, age_clicks, resigns


def chat_of(match):
    """
    Mensajes de la partida, sin repetidos.

    La repeticion guarda un mismo mensaje una vez por destinatario, asi que sin
    deduplicar salen dos y tres copias de cada linea.
    """
    seen = set()
    messages = []

    for entry in match.chat:
        player = getattr(entry, 'player', None)
        key = (seconds(entry.timestamp), player.number if player else None, entry.message)
        if key in seen:
            continue

        seen.add(key)
        messages.append(
            {
                'at': key[0],
                'player': key[1],
                'name': player.name if player else None,
                'message': entry.message,
            }
        )

    return messages


def open_replay(path):
    """
    Abre la repeticion, venga suelta o dentro de un zip.

    La API del juego entrega las repeticiones comprimidas y el administrador
    sube el archivo suelto, asi que se acepta cualquiera de las dos. Se mira el
    contenido y no la extension porque el nombre no siempre dice la verdad.
    """
    with open(path, 'rb') as handle:
        magic = handle.read(2)

    if magic == b'PK':
        with zipfile.ZipFile(path) as archive:
            names = [n for n in archive.namelist() if not n.endswith('/')]
            if not names:
                raise ValueError('el zip no trae ningun archivo')

            # Una descarga del juego trae una sola repeticion dentro.
            return io.BytesIO(archive.read(names[0]))

    return open(path, 'rb')


def summarize(path):
    with open_replay(path) as handle:
        match = parse_match(handle)

    # Los eventos de subida de edad vienen sueltos: se agrupan por jugador.
    uptimes = {}
    for uptime in match.uptimes:
        key = age_key(uptime)
        if key is None or uptime.player is None:
            continue
        uptimes.setdefault(uptime.player.number, {})[key] = seconds(uptime.timestamp)

    apm, _ = apm_series(match)
    units, buildings, techs, age_clicks, resigns = build_order(match)

    # El team_id de mgz es la lista de companeros, no un numero: el equipo se
    # saca de la posicion dentro de match.teams.
    team_of = {}
    for index, team in enumerate(match.teams, start=1):
        for player in team:
            team_of[player.number] = index

    players = []
    for player in match.players:
        ages = uptimes.get(player.number, {})
        resources, objects = timeseries_of(player)

        players.append(
            {
                'number': player.number,
                'name': player.name,
                'profileId': player.profile_id,
                'civilization': player.civilization,
                # color_id viene 0-7 y en la liga los colores son 1-8.
                'color': None if player.color_id is None else player.color_id + 1,
                'colorName': player.color,
                'team': team_of.get(player.number),
                'winner': bool(player.winner),
                'eapm': player.eapm,
                # Acciones por minuto ventana a ventana (ver APM_BUCKET_SECONDS).
                'apmSeries': apm.get(player.number, []),
                # Recursos sin gastar y objetos vivos, al ritmo de la repeticion.
                'resourcesSeries': resources,
                'objectsSeries': objects,
                'feudalAt': ages.get('feudal'),
                'castleAt': ages.get('castle'),
                'imperialAt': ages.get('imperial'),
                # Cuando pulso subir de edad, que es antes de llegar a ella.
                'feudalClickedAt': age_clicks.get(player.number, {}).get('feudal'),
                'castleClickedAt': age_clicks.get(player.number, {}).get('castle'),
                'imperialClickedAt': age_clicks.get(player.number, {}).get('imperial'),
                # Rating del propio AoE2, que no es el ELO de la liga.
                'gameElo': player.rate_snapshot,
                'units': dict(units.get(player.number, {})),
                'buildings': dict(buildings.get(player.number, {})),
                'techs': techs.get(player.number, []),
            }
        )

    return {
        'ok': True,
        'durationSeconds': seconds(match.duration),
        'apmBucketSeconds': APM_BUCKET_SECONDS,
        'timeseriesSeconds': timeseries_seconds(match),
        'resigns': resigns,
        'chat': chat_of(match),
        'completed': bool(match.completed),
        'map': match.map.name if match.map else None,
        'mapSize': match.map.size if match.map else None,
        'gameVersion': match.game_version,
        'dataset': match.dataset,
        'difficulty': match.difficulty,
        'speed': match.speed,
        'population': match.population,
        'playedAt': (
            match.timestamp.isoformat()
            if match.timestamp and match.timestamp.year >= FIRST_VALID_YEAR
            else None
        ),
        'players': players,
    }


def file_version(path):
    """
    Version del archivo, leida a mano de la cabecera.

    Se usa solo cuando mgz no pudo con la repeticion: el motivo casi siempre es
    que el juego cambio el formato en un parche posterior a la libreria, y saber
    el numero convierte un "no se pudo parsear" en algo accionable.
    """
    try:
        with open_replay(path) as handle:
            data = handle.read()

        header_len = struct.unpack('<I', data[0:4])[0]
        blob = data[8:header_len]

        raw = zlib.decompressobj(-15).decompress(blob, 16)
        game, save = struct.unpack('<7sxf', raw[:12])
        if save == -1:
            save = struct.unpack('<I', raw[12:16])[0] / (1 << 16)

        return game.decode('ascii', 'replace'), round(save, 2)
    except Exception:  # noqa: BLE001 - es informacion extra, no puede tumbar el error real
        return None, None


def main():
    if len(sys.argv) != 2:
        print('uso: parse_replay.py <archivo.aoe2record>', file=sys.stderr)
        return 2

    try:
        summary = summarize(sys.argv[1])
    except Exception as error:  # noqa: BLE001 - cualquier fallo del parser es "no se pudo leer"
        game, save = file_version(sys.argv[1])
        if save is not None:
            try:
                mgz_version = package_version('mgz')
            except PackageNotFoundError:
                mgz_version = 'desconocida'

            print(
                f'repetición {game} (save {save}), mgz {mgz_version} no la entiende',
                file=sys.stderr,
            )
        print(f'{type(error).__name__}: {error}', file=sys.stderr)
        return 1

    json.dump(summary, sys.stdout, ensure_ascii=False)
    return 0


if __name__ == '__main__':
    sys.exit(main())
