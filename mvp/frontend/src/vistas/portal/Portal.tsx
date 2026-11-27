import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarraMezcla } from '../../componentes/BarraMezcla'
import { Cabecera } from '../../componentes/Marco'
import { Semaforo } from '../../componentes/Sellos'
import { fecha, haceCuanto, kg } from '../../lib/formato'
import { useSesion } from '../../lib/sesion'
import { useConsulta, type ResumenLote } from './tipos'

export function Portal() {
  const { usuario } = useSesion()
  const navegar = useNavigate()
  const { datos, error, copia } = useConsulta<ResumenLote[]>('/api/lotes')
  const [codigo, setCodigo] = useState('')

  const abrir = (e: React.FormEvent) => {
    e.preventDefault()
    const m = codigo.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
    const porCodigo = datos?.find((l) => l.codigo.toLowerCase() === codigo.trim().toLowerCase())
    if (porCodigo) navegar(`/portal/lotes/${porCodigo.id}`)
    else if (m) navegar(`/portal/lotes/${m[0]}`)
  }

  const listos = (datos ?? []).filter((l) => l.semaforo === 'verde').length
  const kgTotal = (datos ?? []).reduce((s, l) => s + l.total_g, 0)

  return (
    <div>
      <Cabecera rotulo={`Debida diligencia · ${usuario?.organizacion.nombre}`} titulo="Expedientes por lote">
        Lo que el acopio autorizó compartir: composición del lote, parcela de cada finca, evidencia satelital y lo que falta.
      </Cabecera>
      {copia && <div className="aviso" style={{ marginBottom: 14 }}>Sin conexión: copia guardada {haceCuanto(copia)}.</div>}
      {error && <div className="aviso error">{error}</div>}

      <div className="hoja hoja-pad rejilla r3">
        <div className="cifra"><b>{datos?.length ?? '—'}</b><small>Lotes compartidos</small></div>
        <div className="cifra"><b style={{ color: 'var(--hoja)' }}>{listos}</b><small>Con evidencia completa</small></div>
        <div className="cifra"><b>{kg(kgTotal, 0)} kg</b><small>Pergamino seco trazado</small></div>
      </div>

      <form className="fila seccion" onSubmit={abrir}>
        <input className="entrada mono" style={{ flex: 1, minWidth: 220 }} placeholder="Código del lote o enlace del QR"
          value={codigo} onChange={(e) => setCodigo(e.target.value)} aria-label="Código del lote o enlace del QR" />
        <button className="btn">Abrir</button>
      </form>

      <section className="seccion">
        <div className="hoja tabla-scroll">
          <table className="planilla">
            <thead>
              <tr><th>Lote</th><th>Composición</th><th className="num">Kilos</th><th>Evidencia</th><th className="num">Pendientes</th><th>Acopio</th></tr>
            </thead>
            <tbody>
              {datos?.map((l) => (
                <tr key={l.id} className="clic" onClick={() => navegar(`/portal/lotes/${l.id}`)}>
                  <td>
                    <span className="esten" style={{ fontSize: 26, whiteSpace: 'nowrap' }}>{l.codigo}</span>
                    <div className="tenue" style={{ fontSize: 12.5 }}>{fecha(l.creado_en, false)}{l.estado === 'despachado' ? ' · despachado' : ''}</div>
                  </td>
                  <td style={{ minWidth: 240 }}>
                    <BarraMezcla segmentos={l.composicion.map((c) => ({ etiqueta: c.finca, g: c.asignado_g }))} />
                  </td>
                  <td className="num"><b>{kg(l.total_g)}</b></td>
                  <td><Semaforo valor={l.semaforo} /></td>
                  <td className="num">{l.pendientes ? <span className="chip amarillo">{l.pendientes}</span> : <span className="chip verde">0</span>}</td>
                  <td style={{ fontSize: 13 }}>{l.acopio.nombre}<div className="tenue">sincronizó {haceCuanto(l.acopio.ultima_sincronizacion)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {datos?.length === 0 && <div className="vacio" style={{ margin: 14 }}>Ningún acopio ha compartido lotes con tu organización.</div>}
        </div>
      </section>
    </div>
  )
}
