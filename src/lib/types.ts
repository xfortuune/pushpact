import type { Dificultad, Duracion, Estilo, Modo } from '../config/planConfig'

export interface Reto {
  id: string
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
  dia: number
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
  reto_id: string | null
  estilo: Estilo
  created_at: string
}

export interface Test {
  id: number
  user_id: string
  dia: number
  max_reps: number
  created_at: string
}

export interface Castigo {
  id: number
  user_id: string
  dia: number
  elegido_por: string
  descripcion: string
  cumplido: boolean
  created_at: string
}

export interface DailySet {
  user_id: string
  dia: number
  numero_serie: number
  reps_objetivo: number
  reps_hechas: number
  completada: boolean
  es_castigo: boolean
  updated_at: string
}
