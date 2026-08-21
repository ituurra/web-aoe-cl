# Sonidos

## defeat.mp3

Lo escucha **solo el equipo que pierde**, cuando alguien reporta el resultado
de la partida.

Deja aquí un archivo llamado exactamente `defeat.mp3` y se usará ese. Si no
existe, la web sintetiza un "wah wah wah waaah" con la Web Audio API, así que
la broma funciona igual sin agregar nada.

Recomendado: menos de 3 segundos y no muy fuerte; el volumen se baja al 35%.

El código está en `inertia/lib/sound.ts`.
