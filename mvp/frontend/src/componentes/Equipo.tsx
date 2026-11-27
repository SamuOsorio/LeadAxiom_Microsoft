import { useLiveQuery } from 'dexie-react-hooks'
import { db, dispositivoId, leerMeta } from '../lib/db'

/** ¿Es este equipo el autorizado para mover inventario del acopio? (según la última copia sincronizada) */
export function useEquipoAutorizado() {
  const r = useLiveQuery(async () => {
    await db.meta.get('acopio') // dependencia para refrescar
    const acopio = await leerMeta<{ dispositivo_autorizado: string | null; nombre: string } | null>('acopio')
    const yo = await dispositivoId()
    return { acopio, yo }
  }, [])
  if (!r) return { estado: 'cargando' as const, yo: '' }
  if (!r.acopio) return { estado: 'desconocido' as const, yo: r.yo }
  const acopio = r.acopio.nombre
  if (!r.acopio.dispositivo_autorizado) return { estado: 'ninguno' as const, yo: r.yo, acopio }
  return { estado: r.acopio.dispositivo_autorizado === r.yo ? ('este' as const) : ('otro' as const), yo: r.yo,
    autorizado: r.acopio.dispositivo_autorizado, acopio }
}
