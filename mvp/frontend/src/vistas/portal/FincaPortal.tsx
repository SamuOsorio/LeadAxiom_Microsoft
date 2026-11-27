import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Evidencia } from '../../componentes/Evidencia'
import { Alerta } from '../../componentes/Iconos'
import { Cabecera } from '../../componentes/Marco'
import { Mapa, type CapaMapa } from '../../componentes/Mapa'
import { COLOR_SEM, Semaforo } from '../../componentes/Sellos'
import { fecha, kg, num } from '../../lib/formato'
import { useConsulta, type FincaApi } from './tipos'

export function FincaPortal() {
  const { id } = useParams()
  const { datos: f, error } = useConsulta<FincaApi>(`/api/fincas/${id}`)
  const capas = useMemo<CapaMapa[]>(() => {
    if (!f) return []
    const c: CapaMapa[] = []
    if (f.lindero) c.push({ geojson: f.lindero.geojson, tipo: 'lindero', etiqueta: `Lindero · ${num(f.lindero.area_ha)} ha` })
    if (f.parcela) c.push({ geojson: f.parcela.geojson, tipo: 'parcela', color: COLOR_SEM[f.semaforo], etiqueta: `Café · ${num(f.parcela.area_ha)} ha` })
    return c
  }, [f])
  if (error) return <div className="aviso error"><Alerta /> {error}</div>
  if (!f) return <div className="vacio">Cargando finca…</div>
  return (
    <div>
      <button className="btn btn-plano btn-chico" onClick={() => history.back()}>← Volver</button>
      <Cabecera rotulo={`${f.finca.vereda ? `Vereda ${f.finca.vereda} · ` : ''}${f.finca.municipio}, ${f.finca.departamento}`}
        titulo={f.finca.nombre} acciones={<Semaforo valor={f.semaforo} />}>
        {f.finca.productor}{f.finca.hectareas_declaradas ? ` · ${num(f.finca.hectareas_declaradas)} ha declaradas` : ''}.
        {f.referencia?.oculto ? ' Número predial registrado (omitido según el alcance compartido).' : ''}
      </Cabecera>
      <div className="dos-col">
        <section>
          <Mapa capas={capas} punto={f.finca.punto} alto />
          {f.parcela?.procedencia && <p className="tenue" style={{ fontSize: 13, marginTop: 8 }}>Parcela v{f.parcela.version}: {f.parcela.procedencia}</p>}
        </section>
        <aside className="col" style={{ gap: 14 }}>
          <div className="hoja hoja-pad">
            <span className="rotulo">Pendientes</span>
            {f.pendientes.length === 0 ? <p style={{ marginTop: 8 }}>Ninguno.</p> : f.pendientes.map((p) => (
              <div key={p.codigo} className="fila" style={{ marginTop: 8, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <Alerta style={{ color: p.nivel === 'revision' ? 'var(--cereza)' : 'var(--ambar)', flex: 'none' }} />
                <span style={{ fontSize: 14 }}>{p.mensaje}</span>
              </div>
            ))}
          </div>
          <Evidencia evaluacion={f.evaluacion} historicas={f.evaluaciones_historicas} parcela={f.parcela} />
          <div className="hoja hoja-pad">
            <span className="rotulo">Entregas en lotes compartidos</span>
            {f.entregas?.map((e) => (
              <div key={e.id} className="fila entre" style={{ marginTop: 8, fontSize: 14 }}>
                <span>{fecha(e.recibido_en)}</span><b>{kg(e.peso_g)} kg</b>
              </div>
            ))}
          </div>
          <Link to="/portal" className="btn btn-plano btn-chico">Ir a expedientes</Link>
        </aside>
      </div>
    </div>
  )
}
