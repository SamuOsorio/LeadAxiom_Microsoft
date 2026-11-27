import { useEffect, useState } from 'react'
import { api, ErrorApi, SinConexion } from '../../lib/api'
import type { Evaluacion, Semaforo } from '../../lib/db'
import { guardarMeta, leerMeta } from '../../lib/db'

export interface PendienteApi {
  codigo: string
  mensaje: string
  nivel: 'pendiente' | 'revision'
  finca_id: string
  finca: string
  entrega_id?: string
}

export interface GeomApi {
  id: string
  version: number
  area_ha: number
  geojson: GeoJSON.Polygon | GeoJSON.MultiPolygon
  procedencia: string | null
  estado_revision: string
  fuente: string
}

export interface FincaApi {
  finca: {
    id: string; nombre: string; municipio: string; departamento: string; vereda: string | null
    hectareas_declaradas: number | null; productor: string; punto: { lat: number; lon: number } | null
  }
  referencia: { estado_busqueda: string; codigo: string | null; oculto?: boolean; tipo_identificador: string; gestor: string | null } | null
  lindero: GeomApi | null
  parcela: GeomApi | null
  evaluacion: Evaluacion | null
  evaluaciones_historicas: { id: string; resultado: string; geometria_version: number; creado_en: string; simulacion: number }[]
  pendientes: { codigo: string; mensaje: string; nivel: string }[]
  semaforo: Semaforo
  asignado_g?: number
  entregas?: { id: string; peso_g: number; humedad: number | null; recibido_en: string }[]
}

export interface LoteApi {
  id: string
  codigo: string
  estado: string
  creado_en: string
  despachado_en: string | null
  destino: string | null
  acopio: { nombre: string; municipio: string; ultima_sincronizacion: string | null }
  total_g: number
  componentes: {
    entrega: { id: string; peso_g: number; humedad: number | null; recibido_en: string; parcela_id: string | null }
    asignado_g: number
    finca_id: string
    pendientes: { codigo: string; mensaje: string }[]
  }[]
  fincas: FincaApi[]
  semaforo: Semaforo
  pendientes: PendienteApi[]
}

export interface ResumenLote {
  id: string
  codigo: string
  estado: string
  creado_en: string
  despachado_en: string | null
  total_g: number
  fincas: number
  entregas: number
  semaforo: Semaforo
  pendientes: number
  acopio: { nombre: string; municipio: string; ultima_sincronizacion: string | null }
  composicion: { finca: string; asignado_g: number; semaforo: Semaforo }[]
}

/** Consulta con copia guardada: si no hay señal se muestra la última copia descargada. */
export function useConsulta<T>(ruta: string) {
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState<string>('')
  const [copia, setCopia] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setError('')
    api<T>(ruta)
      .then(async (d) => {
        if (!vivo) return
        setDatos(d)
        setCopia(null)
        await guardarMeta(`portal:${ruta}`, { d, t: new Date().toISOString() })
      })
      .catch(async (e) => {
        if (!vivo) return
        if (e instanceof SinConexion) {
          const c = await leerMeta<{ d: T; t: string }>(`portal:${ruta}`)
          if (c) {
            setDatos(c.d)
            setCopia(c.t)
            return
          }
        }
        setError(e instanceof ErrorApi && e.estado === 404 ? 'No existe o no tienes acceso a este registro.' : e.message)
      })
    return () => {
      vivo = false
    }
  }, [ruta])
  return { datos, error, copia }
}

export const GRUPOS: { titulo: string; codigos: string[] }[] = [
  { titulo: 'Catastro', codigos: ['predial_sin_numero', 'catastro_pendiente', 'catastro_sin_coincidencia', 'catastro_ambiguo', 'catastro_error'] },
  { titulo: 'Parcela de producción', codigos: ['lindero_por_confirmar', 'parcela_sin_confirmar', 'parcela_revision', 'entrega_sin_parcela'] },
  { titulo: 'Evaluación satelital', codigos: ['evaluacion_pendiente', 'evaluacion_procesando', 'evaluacion_error', 'evaluacion_simulada', 'evidencia_insuficiente', 'evaluacion_revision'] },
]
