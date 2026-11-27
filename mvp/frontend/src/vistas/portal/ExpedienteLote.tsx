import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BarraMezcla } from '../../componentes/BarraMezcla'
import { Evidencia } from '../../componentes/Evidencia'
import { Alerta, Check } from '../../componentes/Iconos'
import { Cabecera } from '../../componentes/Marco'
import { Mapa, type CapaMapa } from '../../componentes/Mapa'
import { QR, urlLote } from '../../componentes/QR'
import { COLOR_SEM, Semaforo } from '../../componentes/Sellos'
import { fecha, haceCuanto, kg, num } from '../../lib/formato'
import { GRUPOS, useConsulta, type LoteApi } from './tipos'

export function ExpedienteLote() {
  const { id } = useParams()
  const { datos: l, error, copia } = useConsulta<LoteApi>(`/api/lotes/${id}`)

  const capas = useMemo<CapaMapa[]>(() => (l?.fincas ?? []).flatMap((f) => {
    const c: CapaMapa[] = []
    if (f.lindero && !f.parcela) c.push({ geojson: f.lindero.geojson, tipo: 'lindero', etiqueta: `${f.finca.nombre} · lindero sin confirmar` })
    if (f.parcela) c.push({ geojson: f.parcela.geojson, tipo: 'parcela', color: COLOR_SEM[f.semaforo], etiqueta: f.finca.nombre })
    return c
  }), [l])

  if (error) return (
    <div className="estrecho" style={{ margin: '40px auto' }}>
      <div className="aviso error"><Alerta /> {error}</div>
      <Link to="/portal" className="btn btn-plano" style={{ marginTop: 12 }}>Volver a expedientes</Link>
    </div>
  )
  if (!l) return <div className="vacio">Cargando expediente…</div>

  const sinParcela = l.fincas.filter((f) => !f.parcela)
  const kgConPendiente = l.fincas.filter((f) => f.semaforo !== 'verde').reduce((s, f) => s + (f.asignado_g ?? 0), 0)

  return (
    <div>
      <Link to="/portal" className="btn btn-plano btn-chico" style={{ marginBottom: 8 }}>← Expedientes</Link>
      {copia && <div className="aviso" style={{ marginBottom: 14 }}>Sin conexión: copia guardada {haceCuanto(copia)}.</div>}
      <Cabecera rotulo={`Expediente · ${l.acopio.nombre}, ${l.acopio.municipio}`} titulo={<span className="esten" style={{ fontSize: 'clamp(48px, 8vw, 76px)' }}>{l.codigo}</span>}
        acciones={<a className="btn btn-primario" href={`/api/lotes/${l.id}/expediente`} target="_blank" rel="noreferrer">Descargar expediente PDF</a>}>
        Consolidado el {fecha(l.creado_en)}{l.despachado_en ? ` · despachado a ${l.destino} el ${fecha(l.despachado_en)}` : ''} ·
        El acopio sincronizó {haceCuanto(l.acopio.ultima_sincronizacion)}.
      </Cabecera>

      <div className="hoja hoja-pad" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 20, alignItems: 'center' }}>
        <div className="rejilla r3">
          <div className="cifra"><b>{kg(l.total_g)} kg</b><small>Pergamino seco</small></div>
          <div className="cifra"><b>{l.fincas.length}</b><small>{l.fincas.length === 1 ? 'Finca' : 'Fincas'} · {l.componentes.length} {l.componentes.length === 1 ? 'entrega' : 'entregas'}</small></div>
          <div className="cifra"><b style={{ color: kgConPendiente ? 'var(--ambar)' : 'var(--hoja)' }}>{kg(kgConPendiente)} kg</b><small>De orígenes con pendientes</small></div>
        </div>
        <div style={{ width: 96 }} title="El QR solo contiene el identificador del lote"><QR valor={urlLote(l.id)} /></div>
      </div>
      <div className="fila" style={{ margin: '12px 0' }}>
        <Semaforo valor={l.semaforo} texto={l.semaforo === 'verde' ? 'Evidencia completa' : l.semaforo === 'incompleto' ? 'Evidencia incompleta' : undefined} />
        {sinParcela.length > 0 && <span className="chip amarillo">{sinParcela.length} finca(s) sin parcela confirmada</span>}
      </div>

      <div className="dos-col seccion">
        <section>
          <div className="rotulo" style={{ marginBottom: 8 }}>Composición</div>
          <div className="hoja hoja-pad">
            <BarraMezcla segmentos={l.fincas.map((f) => ({ etiqueta: f.finca.nombre, g: f.asignado_g ?? 0 }))} />
          </div>
          <div className="hoja tabla-scroll" style={{ marginTop: 12 }}>
            <table className="planilla">
              <thead><tr><th>Finca</th><th>Parcela</th><th>Entrega</th><th className="num">Kilos</th><th>Evaluación</th></tr></thead>
              <tbody>
                {l.componentes.map((c) => {
                  const f = l.fincas.find((x) => x.finca.id === c.finca_id)!
                  return (
                    <tr key={c.entrega.id}>
                      <td><Link to={`/portal/fincas/${f.finca.id}`}><b>{f.finca.nombre}</b></Link>
                        <div className="tenue" style={{ fontSize: 12.5 }}>{f.finca.productor} · {f.finca.municipio}</div></td>
                      <td style={{ fontSize: 13 }}>{f.parcela ? `v${f.parcela.version} · ${num(f.parcela.area_ha)} ha` : <span className="cereza">sin confirmar</span>}</td>
                      <td style={{ fontSize: 13 }}>{fecha(c.entrega.recibido_en)}<div className="tenue">{c.entrega.humedad ? `${num(c.entrega.humedad)} % hum.` : ''}</div></td>
                      <td className="num"><b>{kg(c.asignado_g)}</b></td>
                      <td><Semaforo valor={f.evaluacion?.simulacion ? 'incompleto' : f.semaforo} texto={f.evaluacion?.simulacion ? 'Simulado' : undefined} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="rotulo seccion" style={{ marginBottom: 8 }}>Parcelas</div>
          <Mapa capas={capas} />
        </section>

        <aside className="col" style={{ gap: 14 }}>
          <div className="hoja hoja-pad">
            <span className="rotulo">Faltantes del expediente</span>
            {l.pendientes.length === 0 && <div className="aviso ok" style={{ marginTop: 10 }}><Check /> Sin pendientes.</div>}
            {GRUPOS.map((g) => {
              const ps = l.pendientes.filter((p) => g.codigos.includes(p.codigo))
              if (!ps.length) return null
              return (
                <div key={g.titulo} style={{ marginTop: 12 }}>
                  <b style={{ fontSize: 13.5 }}>{g.titulo}</b>
                  {ps.map((p, i) => (
                    <Link key={i} to={`/portal/fincas/${p.finca_id}`} className="fila" style={{ marginTop: 6, textDecoration: 'none', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                      <Alerta style={{ color: p.nivel === 'revision' ? 'var(--cereza)' : 'var(--ambar)', flex: 'none' }} />
                      <span style={{ fontSize: 13.5 }}><b>{p.finca}</b> — {p.mensaje}</span>
                    </Link>
                  ))}
                </div>
              )
            })}
          </div>
          {l.fincas.map((f) => (
            <div key={f.finca.id}>
              <div className="rotulo" style={{ margin: '4px 0 6px' }}>{f.finca.nombre}</div>
              <Evidencia evaluacion={f.evaluacion} historicas={f.evaluaciones_historicas} parcela={f.parcela} />
            </div>
          ))}
        </aside>
      </div>
    </div>
  )
}
