import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** QR con solo el identificador del lote (como enlace al mismo dominio). */
export function QR({ valor, oscuro = '#2a1a10' }: { valor: string; oscuro?: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    QRCode.toString(valor, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: oscuro, light: '#0000' } })
      .then(setSvg)
      .catch(() => setSvg(''))
  }, [valor, oscuro])
  return <div className="qr-svg" aria-label="Código QR del lote" dangerouslySetInnerHTML={{ __html: svg }} />
}

export const urlLote = (id: string) => `${window.location.origin}/lote/${id}`
