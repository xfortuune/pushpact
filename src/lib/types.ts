import type { Dificultad, Duracion, Estilo, Modo } from '../config/planConfig'

export interface Reto {
  id: string
  /** Ranura (1..3) de esta partida en MI lista */
  ranura: number
  /** Primer día que juego en esta partida (fecha_inicio, o el día que me uní si fue a mitad) */
  desde: string
  /** Código de 6 letras para invitar al compañero (modo cooperativo) */
  codigo: string
  creado_por: string
  modo: Modo
  /** 1 en solo; de 2 a 4 en cooperativo */
  jugadores: number
  duracion: Duracion
  dificultad: Dificultad
  fecha_inicio: string
  fecha_viaje: string | null
  destino: string | null
  euros_por_fallo: number | null
}

export interface Extra {
  user_id: string
  fecha: string
  variante: string
  reps: number
  created_at: string
}

export interface Foto {
  user_id: string
  tipo: 'antes' | 'despues'
  path: string
  created_at: string
}

export interface Profile {
  id: string
  nombre: string
  avatar_url: string | null
  peso_inicial: number | null
  estilo: Estilo
  created_at: string
}

export interface Test {
  id: number
  user_id: string
  fecha: string
  /** Día de la partida que estás viendo (se calcula; el primer test de cada uno cuenta como día 0 o antes) */
  dia: number
  max_reps: number
  created_at: string
}

export interface Castigo {
  id: number
  reto_id: string
  user_id: string
  dia: number
  elegido_por: string
  descripcion: string
  cumplido: boolean
  created_at: string
}

export interface DailySet {
  user_id: string
  fecha: string
  /** Día de la partida que estás viendo (se calcula a partir de la fecha) */
  dia: number
  numero_serie: number
  reps_objetivo: number
  reps_hechas: number
  completada: boolean
  es_castigo: boolean
  /** Serie que viene de repartir un turno de noche */
  es_deuda: boolean
  /** Variante de flexión de esta serie (null = normal) */
  variante: string | null
  updated_at: string
}

/** Una partida: un reto en una de tus 3 ranuras */
export interface Partida {
  user_id: string
  reto_id: string
  ranura: number
  desde: string | null
}

/** Chill pass (descanso semanal) o pase nocturno (turno de noche con foto del cuadrante) */
export interface Pase {
  user_id: string
  fecha: string
  tipo: 'chill' | 'nocturno'
  /** Nocturno: 'ampliado' = hasta las 14:00 del día siguiente; 'repartir' = en los 2 días siguientes */
  modo: 'ampliado' | 'repartir' | null
  /** Ruta de la foto del cuadrante en el bucket 'cuadrantes' */
  foto: string | null
  created_at: string
}
