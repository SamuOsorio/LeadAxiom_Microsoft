import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useEquipoAutorizado } from '../componentes/Equipo'
import { Cabecera } from '../componentes/Marco'
import { SelloEstado } from '../componentes/Sellos'
import { api, red } from '../lib/api'
import { db } from '../lib/db'
import { fecha, haceCuanto } from '../lib/formato'
import { useSesion } from '../lib/sesion'
import { pruebas, sincronizar, useEstadoSync } from '../lib/sync'

const TIPO: Record<string, string> = {
  'finca.crear': 'Finca',
  'geometria.crear': 'Parcela',
  'entrega.crear': 'Recepción',
  'lote.crear': 'Lote',
  'lote.despachar': 'Despacho',
  'lote.compartir': 'Compartir',
}

export function Sincronizacion() {
  const { usuario } = useSesion()
  const e = useEstadoSync()
  const equipo = useEquipoAutorizado()
  const [sinSenal, setSinSenal] = useState(red.simularSinSenal)
  const [perder, setPerder] = useState(pruebas.perderProximaRespuesta)
  const [msg, setMsg] = useState('')
  const ops = useLiveQuery(() => db.ops.orderBy('orden').reverse().toArray(), [])

  useEffect(() => {
    const f = () => setPerder(pruebas.perderProximaRespuesta)
    window.addEventListener('lx:pruebas', f)
    return () => window.removeEventListener('lx:pruebas', f)
  }, [])

  const mias = (ops ?? []).filter((o) => o.actor === usuario?.id)
  const otras = (ops ?? []).filter((o) => o.actor !== usuario?.id && o.estado !== 'confirmado')
  const enCola = mias.filter((o) => o.estado === 'local' || o.estado === 'pendiente').length
  const revisar = mias.filter((o) => o.estado === 'revision').length

  const autorizar = async (revocar = false) => {
    setMsg('')
    try {
      await api(revocar ? '/api/acopio/dispositivo/revocar' : '/api/acopio/dispositivo', { method: 'POST' })
      await sincronizar()
      setMsg(revocar ? 'Autorización revocada.' : 'Este equipo quedó autorizado como báscula del acopio.')
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <Cabecera rotulo="Cola del equipo" titulo="Envíos"
        acciones={<button className="btn btn-primario" onClick={() => void sincronizar()} disabled={e.red === 'sincronizando'}>
          {e.red === 'sincronizando' ? 'Enviando…' : 'Sincronizar ahora'}
        </button>}>
        Cada registro se guarda primero en el equipo. Sale de la cola solo cuando el servidor confirma que lo guardó.
      </Cabecera>

      <div className="hoja hoja-pad rejilla r3">
        <div className="cifra"><b>{enCola}</b><small>Por enviar</small></div>
        <div className="cifra"><b style={{ color: revisar ? 'var(--cereza)' : undefined }}>{revisar}</b><small>Requieren revisión</small></div>
        <div className="cifra"><b style={{ fontSize: 24 }}>{haceCuanto(e.ultimaSync)}</b><small>Última sincronización</small></div>
      </div>
      {e.ultimoError && <div className="aviso" style={{ marginTop: 12 }}>{e.ultimoError}{e.proximoIntento ? ` · se reintenta ${new Date(e.proximoIntento).toLocaleTimeString('es-CO')}` : ''}</div>}

      <div className="rejilla r2 seccion">
        <div className="hoja hoja-pad">
          <span className="rotulo">Equipo</span>
          <p className="mono" style={{ margin: '8px 0' }}>{equipo.yo}</p>
          {equipo.estado === 'este' && <span className="sello confirmado">Báscula autorizada del acopio</span>}
          {equipo.estado === 'otro' && <p>Otro equipo (<span className="mono">{'autorizado' in equipo ? equipo.autorizado : ''}</span>) mueve el inventario. Este solo consulta y registra fincas.</p>}
          {equipo.estado === 'ninguno' && <p>Ningún equipo está autorizado para recibir café.</p>}
          {usuario?.rol === 'operador' && (
            <div className="fila" style={{ marginTop: 12 }}>
              {equipo.estado !== 'este' && <button className="btn btn-tinta" onClick={() => autorizar()}>Autorizar este equipo</button>}
              {equipo.estado !== 'ninguno' && (
                <button className="btn btn-plano" onClick={() => autorizar(true)}>Revocar autorización</button>
              )}
            </div>
          )}
          {equipo.estado === 'este' && <p className="tenue" style={{ fontSize: 12.5, marginTop: 8 }}>Antes de pasar a otro equipo: sincroniza este y revoca su autorización.</p>}
          {msg && <div className="aviso info" style={{ marginTop: 10 }}>{msg}</div>}
        </div>
        <div className="hoja hoja-pad">
          <span className="rotulo">Pruebas de la demostración</span>
          <label className="fila" style={{ marginTop: 10, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <input type="checkbox" checked={sinSenal} onChange={(x) => { red.setSimularSinSenal(x.target.checked); setSinSenal(x.target.checked) }} />
            <span><b>Simular sin señal</b><br /><span className="tenue" style={{ fontSize: 13 }}>El equipo no contacta al servidor. Todo se guarda localmente.</span></span>
          </label>
          <label className="fila" style={{ marginTop: 12, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <input type="checkbox" checked={perder} onChange={(x) => { pruebas.perderProximaRespuesta = x.target.checked; setPerder(x.target.checked) }} />
            <span><b>Perder la próxima respuesta</b><br /><span className="tenue" style={{ fontSize: 13 }}>El servidor guarda, pero la confirmación no llega. El reintento recibe la misma confirmación, sin duplicar kilos.</span></span>
          </label>
        </div>
      </div>

      <section className="seccion">
        <div className="rotulo">Operaciones de {usuario?.nombre}</div>
        {mias.length === 0 && <div className="vacio">Sin operaciones en este equipo.</div>}
        {mias.length > 0 && (
          <div className="hoja tabla-scroll">
            <table className="planilla">
              <thead><tr><th>Tipo</th><th>Registro</th><th>Guardado</th><th>Estado</th><th>Servidor</th></tr></thead>
              <tbody>
                {mias.map((o) => (
                  <tr key={o.id}>
                    <td><b>{TIPO[o.tipo]}</b><div className="mono tenue">{o.id.slice(0, 8)}</div></td>
                    <td>{o.resumen}</td>
                    <td>{fecha(o.creado_en)}{o.intentos > 0 && <div className="tenue" style={{ fontSize: 12.5 }}>{o.intentos} envío(s)</div>}</td>
                    <td><SelloEstado estado={o.estado} /></td>
                    <td style={{ fontSize: 13 }}>{o.estado_servidor ?? '—'}{o.mensaje && <div className={o.estado === 'revision' ? 'cereza' : 'tenue'}>{o.mensaje}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {otras.length > 0 && (
        <div className="aviso info seccion">
          Hay {otras.length} operación(es) de otra persona en este equipo. Se envían cuando esa persona ingrese.
        </div>
      )}
    </div>
  )
}
