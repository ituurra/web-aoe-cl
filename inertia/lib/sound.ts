/*
|--------------------------------------------------------------------------
| Sonidos de la liga
|--------------------------------------------------------------------------
|
| Por ahora solo el de derrota: lo escucha el equipo que pierde cuando alguien
| reporta el resultado.
|
| Si existe public/sounds/defeat.mp3 se usa ese archivo. Si no (o si el
| navegador no lo puede reproducir), se sintetiza un "wah wah wah waaah" con la
| Web Audio API, para que la broma funcione sin depender de ningun archivo.
|
| El navegador bloquea el audio hasta que el usuario interactua con la pagina.
| Como Inertia no recarga el documento, el clic con el que entro a la cola o
| lanzo la partida ya cuenta: en la practica suena. Si aun asi lo bloquea, se
| ignora en silencio; nunca debe romper la pagina.
*/

import { ref } from 'vue'

const DEFEAT_FILE = '/sounds/defeat.mp3'
const VOLUME = 0.35
const STORAGE_KEY = 'aoe:sound'

/** Si el usuario quiere escuchar sonidos. Se recuerda entre visitas. */
export const soundEnabled = ref(true)

if (typeof window !== 'undefined') {
  soundEnabled.value = window.localStorage.getItem(STORAGE_KEY) !== 'off'
}

export function toggleSound(useFile = false) {
  soundEnabled.value = !soundEnabled.value
  window.localStorage.setItem(STORAGE_KEY, soundEnabled.value ? 'on' : 'off')

  // Al encenderlo se da una prueba, que ademas sirve de interaccion valida
  // para que el navegador deje sonar el resto.
  if (soundEnabled.value) void playDefeat(useFile)
}

/** Reproduce el archivo del proyecto. Devuelve false si no se pudo. */
async function playFile(): Promise<boolean> {
  try {
    const audio = new Audio(DEFEAT_FILE)
    audio.volume = VOLUME
    await audio.play()
    return true
  } catch {
    return false
  }
}

/** "Wah wah wah waaah": cuatro notas que bajan, la ultima con temblor. */
function playSynth() {
  const AudioCtx = window.AudioContext ?? (window as any).webkitAudioContext
  if (!AudioCtx) return

  const ctx: AudioContext = new AudioCtx()

  // Si b3 la3 lab3 sol3: el descenso de toda la vida.
  const notes = [233.08, 220, 207.65, 196]
  const noteLength = 0.26
  const lastLength = 0.75

  const master = ctx.createGain()
  master.gain.value = VOLUME
  master.connect(ctx.destination)

  notes.forEach((frequency, index) => {
    const isLast = index === notes.length - 1
    const start = ctx.currentTime + index * noteLength
    const length = isLast ? lastLength : noteLength

    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(frequency, start)
    // La ultima cae un poco mas, como un trombon desinflandose.
    if (isLast) osc.frequency.exponentialRampToValueAtTime(frequency * 0.87, start + length)

    // Filtro para que el diente de sierra no suene a alarma.
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1100

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(1, start + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)

    osc.connect(filter).connect(gain).connect(master)
    osc.start(start)
    osc.stop(start + length + 0.02)

    // Cerrar el contexto libera el audio: los navegadores permiten pocos a la vez.
    if (isLast) osc.onended = () => void ctx.close()
  })
}

/**
 * Sonido de derrota. No hace nada si el usuario apago el sonido.
 *
 * useFile lo dice el servidor (props compartidas, hasDefeatSound): solo se
 * pide el mp3 cuando esta puesto de verdad.
 */
export async function playDefeat(useFile = false) {
  if (!soundEnabled.value) return

  if (useFile && (await playFile())) return

  playSynth()
}
