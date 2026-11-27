export function kg(g: number, decimales = 1) {
  return (g / 1000).toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: decimales })
}

export function fecha(iso?: string | null, conHora = true) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('es-CO', {
    day: '2-digit', month: 'short', ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export function haceCuanto(iso?: string | null) {
  if (!iso) return 'nunca'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 45) return 'hace un momento'
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`
  return `hace ${Math.round(s / 86400)} d`
}

export function diasDesde(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
}

/** Área geodésica aproximada (misma fórmula que el backend). */
export function areaHa(g: GeoJSON.Polygon | GeoJSON.MultiPolygon): number {
  const R = 6378137
  const anillo = (a: number[][]) => {
    let t = 0
    for (let i = 0; i < a.length - 1; i++) {
      const [lon1, lat1] = a[i]
      const [lon2, lat2] = a[i + 1]
      t += ((lon2 - lon1) * Math.PI / 180) * (2 + Math.sin(lat1 * Math.PI / 180) + Math.sin(lat2 * Math.PI / 180))
    }
    return Math.abs(t * R * R / 2)
  }
  const pols = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  let m2 = 0
  for (const [ext, ...huecos] of pols) m2 += anillo(ext) - huecos.reduce((s, h) => s + anillo(h), 0)
  return Math.round(m2 / 10) / 1000
}

export const ROL: Record<string, string> = {
  operador: 'Jefe de acopio',
  tecnico: 'Técnico de campo',
  revisor: 'Cumplimiento · exportadora',
}

/** Número con coma decimal (es-CO). */
export function num(x: number | null | undefined, decimales = 2) {
  if (x == null) return '—'
  return x.toLocaleString('es-CO', { maximumFractionDigits: decimales })
}
