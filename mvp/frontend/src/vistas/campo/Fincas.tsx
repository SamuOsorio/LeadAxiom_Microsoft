import { num } from '../../lib/formato'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Cabecera } from '../../componentes/Marco'
import { SelloEstado, Semaforo } from '../../componentes/Sellos'
import { useFincas, type FincaLocal } from '../../lib/consultas'

const PREDIAL: Record<string, string> = {
  pendiente: 'Catastro pendiente',
  encontrado: 'Predio encontrado',
  sin_coincidencia: 'Sin coincidencia',
  ambiguo: 'Ambiguo',
  error: 'Error de formato',
  no_aplica: 'Sin número predial',
}

export function Pasos({ f }: { f: FincaLocal }) {
  const ref = f.referencia?.estado_busqueda ?? 'no_aplica'
  const pasos = [
    { t: 'Predio', ok: ref === 'encontrado' || ref === 'no_aplica' || !!f.parcela, txt: PREDIAL[ref] },
    { t: 'Parcela', ok: !!f.parcela, txt: f.parcela ? `${num(f.parcela.area_ha)} ha` : f.lindero ? 'Por confirmar' : 'Falta' },
    { t: 'Satélite', ok: !!f.evaluacion && !f.evaluacion.simulacion, txt: f.evaluacion ? (f.evaluacion.simulacion ? 'Simulado' : 'Evaluada') : 'Pendiente' },
  ]
  return (
    <div className="fila" style={{ gap: 6 }}>
      {pasos.map((p) => (
        <span key={p.t} className={`chip ${p.ok ? 'verde' : 'amarillo'}`} title={p.t}>
          {p.ok ? '✓' : '·'} {p.t}: {p.txt}
        </span>
      ))}
    </div>
  )
}

export function Fincas() {
  const fincas = useFincas()
  const [filtro, setFiltro] = useState<'todas' | 'pendientes'>('todas')
  const lista = (fincas ?? []).filter((f) => filtro === 'todas' || f.pendientes.length > 0)
  const completas = (fincas ?? []).filter((f) => f.semaforo === 'verde').length
  return (
    <div>
      <Cabecera rotulo="Registro de origen" titulo="Fincas"
        acciones={<Link to="/fincas/nueva" className="btn btn-primario">Registrar finca</Link>}>
        Del número predial al lindero catastral, y de ahí al área donde de verdad se cultiva el café.
      </Cabecera>
      <div className="fila entre" style={{ marginBottom: 14 }}>
        <div className="segmentado" role="group" aria-label="Filtro">
          <button aria-pressed={filtro === 'todas'} onClick={() => setFiltro('todas')}>Todas ({fincas?.length ?? 0})</button>
          <button aria-pressed={filtro === 'pendientes'} onClick={() => setFiltro('pendientes')}>
            Con pendientes ({(fincas ?? []).filter((f) => f.pendientes.length).length})
          </button>
        </div>
        <span className="tenue" style={{ fontSize: 14 }}>{completas} de {fincas?.length ?? 0} con evidencia completa</span>
      </div>
      {lista.map((f) => (
        <Link key={f.finca.id} to={`/fincas/${f.finca.id}`} className={`ficha clic borde-${f.semaforo}`}>
          <div className="cuerpo">
            <div className="fila entre">
              <b>{f.finca.nombre}</b>
              <Semaforo valor={f.semaforo} />
            </div>
            <small>{f.productor} · {f.finca.vereda ? `${f.finca.vereda}, ` : ''}{f.finca.municipio} ({f.finca.departamento})
              {f.finca.hectareas_declaradas ? ` · ${num(f.finca.hectareas_declaradas)} ha declaradas` : ''}</small>
            <div style={{ marginTop: 8 }}><Pasos f={f} /></div>
          </div>
          {f.estadoRegistro !== 'confirmado' && <SelloEstado estado={f.estadoRegistro} />}
        </Link>
      ))}
      {fincas && lista.length === 0 && <div className="vacio">Nada pendiente.</div>}
    </div>
  )
}
