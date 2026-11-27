import type { Evaluacion } from '../lib/db'
import { fecha, num } from '../lib/formato'
import { Semaforo } from './Sellos'

interface Props {
  evaluacion?: Evaluacion | null
  historicas?: { id: string; resultado: string; geometria_version: number; creado_en: string; simulacion?: number | boolean }[]
  parcela?: { version: number; area_ha: number; procedencia?: string | null } | null
}

/** Tarjeta de evidencia satelital: resultado, fuentes, periodo, procedencia y vigencia. */
export function Evidencia({ evaluacion: e, historicas, parcela }: Props) {
  return (
    <div className="hoja hoja-pad">
      <div className="fila entre">
        <span className="rotulo">Evidencia satelital</span>
        {e && <Semaforo valor={e.simulacion ? 'incompleto' : e.resultado} texto={e.simulacion ? 'Simulado' : undefined} />}
      </div>
      {!e && <p style={{ marginTop: 8 }} className="tenue">{parcela ? 'Evaluación pendiente para la parcela vigente.' : 'Se evalúa cuando haya parcela confirmada; nunca con el lindero solo.'}</p>}
      {e && (
        <>
          {!!e.simulacion && (
            <div style={{ margin: '10px 0' }}><span className="sello revision doble">Simulación · no es evidencia</span></div>
          )}
          <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 13.5, margin: '10px 0' }}>
            <dt className="tenue">Parcela</dt><dd style={{ margin: 0 }}>versión {e.geometria_version}{parcela ? ` · ${num(parcela.area_ha)} ha` : ''}</dd>
            <dt className="tenue">Periodo</dt><dd style={{ margin: 0 }}>{e.periodo_inicio} → {e.periodo_fin}</dd>
            <dt className="tenue">Método</dt><dd style={{ margin: 0 }} className="mono">{e.metodo}</dd>
            <dt className="tenue">Fuentes</dt><dd style={{ margin: 0 }}>{e.fuentes.length ? e.fuentes.join(' · ') : '—'}</dd>
          </dl>
          <ul style={{ margin: '6px 0', paddingLeft: 18, fontSize: 13.5 }}>
            {e.razones.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <p className="tenue" style={{ fontSize: 12.5 }}>{e.procedencia}</p>
        </>
      )}
      {!!historicas?.length && (
        <div style={{ marginTop: 10, fontSize: 13 }}>
          <span className="rotulo">Históricas</span>
          {historicas.map((h) => (
            <div key={h.id} className="tenue">v{h.geometria_version} · {h.resultado}{h.simulacion ? ' (simulada)' : ''} · {fecha(h.creado_en, false)} — ya no vigente</div>
          ))}
        </div>
      )}
      <p className="tenue" style={{ fontSize: 12, marginTop: 10 }}>Evidencia de apoyo, no certificación. Umbrales experimentales.</p>
    </div>
  )
}
