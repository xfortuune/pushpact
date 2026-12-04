export interface Reto {
  id: number
  fecha_inicio: string
  fecha_viaje: string | null
  destino: string | null
}

export interface Profile {
  id: string
  nombre: string
  avatar_url: string | null
  peso_inicial: number | null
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
