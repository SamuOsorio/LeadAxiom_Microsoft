import { kg } from '../lib/formato'
import { TONOS } from './Sellos'

export function BarraMezcla({ segmentos }: { segmentos: { etiqueta: string; g: number }[] }) {
  const total = segmentos.reduce((s, x) => s + x.g, 0)
  if (!total) return <div className="mezcla" aria-label="Lote vacío" />
  return (
    <div>
      <div className="mezcla" role="img" aria-label={segmentos.map((s) => `${s.etiqueta} ${kg(s.g)} kg`).join(', ')}>
        {segmentos.map((s, i) => (
          <span key={s.etiqueta} style={{ width: `${(s.g / total) * 100}%`, background: TONOS[i % TONOS.length] }}
            title={`${s.etiqueta}: ${kg(s.g)} kg`} />
        ))}
      </div>
      <div className="leyenda">
        {segmentos.map((s, i) => (
          <span key={s.etiqueta}>
            <i style={{ background: TONOS[i % TONOS.length] }} />
            {s.etiqueta} · <b>{kg(s.g)} kg</b> <span className="tenue">({Math.round((s.g / total) * 100)} %)</span>
          </span>
        ))}
      </div>
    </div>
  )
}
