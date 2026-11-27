import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Evidencia } from '../../componentes/Evidencia'
import { Alerta } from '../../componentes/Iconos'
import { Cabecera } from '../../componentes/Marco'
import { Mapa, type CapaMapa } from '../../componentes/Mapa'
import { COLOR_SEM, SelloEstado, Semaforo } from '../../componentes/Sellos'
import { api } from '../../lib/api'
import { useEstadoOps, useFincas } from '../../lib/consultas'
import { db } from '../../lib/db'
import { areaHa, fecha, kg, num } from '../../lib/formato'
import { confirmarParcela } from '../../lib/ops'
import { useSesion } from '../../lib/sesion'
import { sincronizar } from '../../lib/sync'
import { Pasos } from './Fincas'

type Poligono = GeoJSON.Polygon | GeoJSON.MultiPolygon
type Modo = null | 'ajustar' | 'dibujar' | 'caminar'

export function FincaDetalle() {
  const { id } = useParams()
  const { usuario } = useSesion()
  const fincas = useFincas()
  const estadoOp = useEstadoOps()
  const f = fincas?.find((x) => x.finca.id === id)
  const entregas = useLiveQuery(() => db.entregas.where('finca_id').equals(id ?? '').reverse().sortBy('recibido_en'), [id])
  const historicas = useLiveQuery(
    () => db.geometrias.where({ finca_id: id ?? '', tipo: 'parcela_produccion' }).filter((g) => !g.vigente).toArray(), [id])

  const [modo, setModo] = useState<Modo>(null)
  const [borrador, setBorrador] = useState<Poligono | null>(null)
  const [semilla, setSemilla] = useState<Poligono | null>(null)
  const [importado, setImportado] = useState(false)
  const [vertices, setVertices] = useState<[number, number][]>([])
  const [aviso, setAviso] = useState('')

  const capas = useMemo<CapaMapa[]>(() => {
    if (!f) return []
    const c: CapaMapa[] = []
    for (const h of historicas ?? []) c.push({ geojson: h.geojson, tipo: 'historica' })
    if (f.lindero) c.push({ geojson: f.lindero.geojson, tipo: 'lindero', etiqueta: `Lindero catastral · ${num(f.lindero.area_ha)} ha` })
    if (f.parcela && !modo) c.push({ geojson: f.parcela.geojson, tipo: 'parcela', color: COLOR_SEM[f.semaforo], etiqueta: `Café · ${num(f.parcela.area_ha)} ha` })
    return c
  }, [f, historicas, modo])

  if (fincas && !f) return <div className="vacio">Esta finca no está en el equipo.</div>
  if (!f || !usuario) return null

  const punto = f.finca.punto_lat != null && f.finca.punto_lon != null ? { lat: f.finca.punto_lat, lon: f.finca.punto_lon } : null
  const geomCaminata: Poligono | null = vertices.length >= 3
    ? { type: 'Polygon', coordinates: [[...vertices.map(([la, lo]) => [lo, la]), [vertices[0][1], vertices[0][0]]]] }
    : null
  const propuesta = modo === 'caminar' ? geomCaminata : borrador

  const empezar = (m: Modo, base: Poligono | null = null) => {
    setModo(m)
    setSemilla(base)
    setImportado(false)
    setBorrador(null)
    setVertices([])
    setAviso('')
  }

  const guardar = async (geom: Poligono, fuente: string) => {
    await confirmarParcela(usuario, { fincaId: f.finca.id, fincaNombre: f.finca.nombre, geojson: geom, fuente, areaHa: areaHa(geom) })
    setModo(null)
    setBorrador(null)
    setVertices([])
    setAviso('Parcela confirmada y guardada en el equipo. La evaluación satelital se pedirá al sincronizar.')
  }

  const agregarVertice = () => {
    navigator.geolocation.getCurrentPosition(
      (p) => setVertices((v) => [...v, [p.coords.latitude, p.coords.longitude]]),
      () => setAviso('No se obtuvo la posición GPS.'),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const importar = async (archivo: File) => {
    try {
      const gj = JSON.parse(await archivo.text())
      const geom = gj.type === 'FeatureCollection' ? gj.features?.[0]?.geometry : gj.type === 'Feature' ? gj.geometry : gj
      if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) throw new Error('se espera un Polygon o MultiPolygon')
      empezar('ajustar', geom)
      setImportado(true)
      setAviso(`GeoJSON importado (${archivo.name}). Revísalo en el mapa antes de confirmar.`)
    } catch (e) {
      setAviso(`No se pudo leer el archivo: ${e instanceof Error ? e.message : e}`)
    }
  }

  const reintentarCatastro = async () => {
    try {
      await api(`/api/fincas/${f.finca.id}/consulta-predial`, { method: 'POST' })
      setAviso('Consulta catastral en cola.')
      void sincronizar()
    } catch (e) {
      setAviso(`No se pudo pedir la consulta: ${e instanceof Error ? e.message : e}`)
    }
  }

  const ref = f.referencia
  return (
    <div>
      <Cabecera rotulo={`${f.finca.vereda ? `Vereda ${f.finca.vereda} · ` : ''}${f.finca.municipio}, ${f.finca.departamento}`}
        titulo={f.finca.nombre} acciones={<Semaforo valor={f.semaforo} />}>
        {f.productor}{f.finca.hectareas_declaradas ? ` · ${num(f.finca.hectareas_declaradas)} ha declaradas` : ''}
      </Cabecera>
      <div className="fila" style={{ marginBottom: 16 }}>
        <Pasos f={f} />
        {f.estadoRegistro !== 'confirmado' && <SelloEstado estado={f.estadoRegistro} />}
      </div>
      {aviso && <div className="aviso info" style={{ marginBottom: 14 }}>{aviso}</div>}

      <div className="dos-col">
        <section>
          <Mapa capas={capas} punto={punto} alto
            modo={modo === 'ajustar' ? 'editar' : modo === 'dibujar' ? 'dibujar' : modo === 'caminar' ? 'caminar' : 'ver'}
            semilla={modo === 'ajustar' ? semilla : null}
            vertices={vertices} onGeometria={setBorrador} />
          <div className="leyenda">
            <span><i style={{ background: 'transparent', border: '2px dashed #8a7562' }} />Lindero catastral</span>
            <span><i style={{ background: COLOR_SEM[f.semaforo] }} />Área cafetera confirmada</span>
            <span><i style={{ background: '#a8321e' }} />En edición</span>
          </div>

          <div className="hoja hoja-pad seccion">
            <span className="rotulo">Confirmar el área cafetera</span>
            <p className="tenue" style={{ fontSize: 14, margin: '6px 0 12px' }}>
              El predio no es el cafetal: incluye casa, rastrojo o bosque. Se evalúa solo el área donde se cultivó el café.
            </p>
            {!modo && (
              <div className="fila">
                {f.lindero && <button className="btn" onClick={() => guardar(f.lindero!.geojson, 'lindero_completo')}>Todo el lindero es café</button>}
                {f.lindero && <button className="btn" onClick={() => empezar('ajustar', f.lindero!.geojson)}>Ajustar sobre el lindero</button>}
                <button className="btn" onClick={() => empezar('dibujar')}>Dibujar en el mapa</button>
                <button className="btn" onClick={() => empezar('caminar')}>Caminar con GPS</button>
                <label className="btn">
                  Importar GeoJSON
                  <input type="file" accept=".geojson,.json,application/geo+json" hidden
                    onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
                </label>
              </div>
            )}
            {modo === 'dibujar' && !borrador && <div className="aviso info">Toca el mapa para marcar cada esquina; doble toque para cerrar.</div>}
            {modo === 'ajustar' && <div className="aviso info">Arrastra los vértices rojos hasta el borde del cafetal.</div>}
            {modo === 'caminar' && (
              <div className="fila">
                <button className="btn btn-tinta" onClick={agregarVertice}>Marcar vértice aquí ({vertices.length})</button>
                {vertices.length > 0 && <button className="btn btn-plano" onClick={() => setVertices((v) => v.slice(0, -1))}>Deshacer</button>}
              </div>
            )}
            {modo && (
              <div className="fila entre" style={{ marginTop: 14 }}>
                <span>{propuesta ? <>Área: <b>{areaHa(propuesta).toLocaleString('es-CO')} ha</b>
                  {f.lindero && areaHa(propuesta) > f.lindero.area_ha * 1.1 && <span className="chip rojo" style={{ marginLeft: 8 }}>Mayor que el lindero</span>}</>
                  : <span className="tenue">Sin polígono todavía</span>}</span>
                <div className="fila">
                  <button className="btn btn-plano" onClick={() => empezar(null)}>Cancelar</button>
                  <button className="btn btn-primario" disabled={!propuesta}
                    onClick={() => propuesta && guardar(propuesta, modo === 'caminar' ? 'gps' : importado ? 'importado' : 'mapa')}>
                    Confirmar parcela
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="col" style={{ gap: 14 }}>
          <div className="hoja hoja-pad">
            <span className="rotulo">Predio</span>
            {ref?.codigo ? (
              <div className="mono" style={{ fontSize: 15, margin: '8px 0', wordBreak: 'break-all' }}>{ref.codigo}</div>
            ) : <p style={{ margin: '8px 0' }}>Sin número predial</p>}
            <div className="fila" style={{ gap: 8 }}>
              <span className={`chip ${ref?.estado_busqueda === 'encontrado' ? 'verde' : ref?.estado_busqueda === 'pendiente' ? 'amarillo' : ref?.estado_busqueda === 'no_aplica' ? '' : 'rojo'}`}>
                {ref?.estado_busqueda === 'pendiente' && ref._op ? 'Se consultará al sincronizar' : (ref?.estado_busqueda ?? 'sin dato').replace('_', ' ')}
              </span>
              {ref && ['sin_coincidencia', 'error', 'ambiguo'].includes(ref.estado_busqueda) && ref.codigo && (
                <button className="btn btn-chico" onClick={reintentarCatastro}>Reintentar consulta</button>
              )}
            </div>
            {ref?.detalle && <p className="tenue" style={{ fontSize: 13, marginTop: 8 }}>{ref.detalle}</p>}
            {ref?.procedencia && <p className="tenue" style={{ fontSize: 12.5, marginTop: 8 }}>{ref.procedencia}</p>}
          </div>

          <div className="hoja hoja-pad">
            <span className="rotulo">Pendientes</span>
            {f.pendientes.length === 0 ? <p style={{ marginTop: 8 }}>Ninguno.</p> : f.pendientes.map((p) => (
              <div key={p.codigo} className="fila" style={{ marginTop: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                <Alerta style={{ color: p.nivel === 'revision' ? 'var(--cereza)' : 'var(--ambar)', flex: 'none' }} />
                <span style={{ fontSize: 14 }}>{p.mensaje}</span>
              </div>
            ))}
          </div>

          <Evidencia evaluacion={f.evaluacion} historicas={f.historicas} parcela={f.parcela} />

          <div className="hoja hoja-pad">
            <span className="rotulo">Entregas de esta finca</span>
            {entregas?.length ? entregas.map((e) => (
              <div key={e.id} className="fila entre" style={{ marginTop: 8, fontSize: 14 }}>
                <span>{fecha(e.recibido_en)}</span>
                <b>{kg(e.peso_g)} kg</b>
                <SelloEstado estado={estadoOp?.(e._op) ?? 'confirmado'} />
              </div>
            )) : <p className="tenue" style={{ marginTop: 8 }}>Sin entregas.</p>}
            <Link to="/acopio" className="btn btn-plano btn-chico" style={{ marginTop: 8 }}>Ir a recepción</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
