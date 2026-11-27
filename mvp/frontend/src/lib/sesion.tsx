import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'
import { guardarMeta, leerMeta } from './db'
import { configurarSync } from './sync'

export interface Usuario {
  id: string
  usuario: string
  nombre: string
  rol: 'operador' | 'tecnico' | 'revisor'
  organizacion: { id: string; nombre: string; tipo: 'cooperativa' | 'exportadora' }
  acopio_id: string | null
}

interface Contexto {
  usuario: Usuario | null
  cargando: boolean
  ingresar: (usuario: string, pin: string) => Promise<Usuario>
  salir: () => Promise<void>
}

const Ctx = createContext<Contexto | null>(null)

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    void (async () => {
      const guardado = await leerMeta<Usuario>('sesion')
      try {
        const u = await api<Usuario>('/api/sesion', { timeout: 4000 })
        await guardarMeta('sesion', u)
        setUsuario(u)
        configurarSync(u)
      } catch {
        // Sin señal o sesión vencida: se trabaja con la sesión guardada; el servidor valida
        // la sesión al sincronizar y la cola espera hasta que el mismo usuario vuelva a ingresar.
        setUsuario(guardado ?? null)
        configurarSync(guardado ?? null)
      } finally {
        setCargando(false)
      }
    })()
  }, [])

  const ingresar = useCallback(async (u: string, pin: string) => {
    const r = await api<Usuario>('/api/sesion', { method: 'POST', body: JSON.stringify({ usuario: u, pin }) })
    await guardarMeta('sesion', r)
    setUsuario(r)
    configurarSync(r)
    return r
  }, [])

  const salir = useCallback(async () => {
    try {
      await api('/api/sesion', { method: 'DELETE' })
    } catch {
      /* sin señal: se cierra localmente; la cola del actor se conserva */
    }
    await guardarMeta('sesion', null)
    setUsuario(null)
    configurarSync(null)
  }, [])

  return <Ctx.Provider value={{ usuario, cargando, ingresar, salir }}>{children}</Ctx.Provider>
}

export function useSesion() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useSesion fuera del proveedor')
  return c
}

export function inicioPorRol(u: Usuario) {
  return u.rol === 'revisor' ? '/portal' : u.rol === 'tecnico' ? '/fincas' : '/acopio'
}
