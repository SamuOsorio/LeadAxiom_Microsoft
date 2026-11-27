/* Iconos dibujados para el oficio: báscula, sacos en bodega, mezcla, etiqueta, finca de ladera. */
import type { SVGProps } from 'react'

const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export const Grano = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 32" width={30} height={30} {...p}>
    <g transform="rotate(-28 16 16)">
      <ellipse cx="16" cy="16" rx="8.5" ry="12" fill="#a8321e" />
      <path d="M16 4.5c-3.6 4 3.6 7.6 0 11.5s3.6 7.6 0 11.5" fill="none" stroke="#2b1d14" strokeWidth="2" strokeLinecap="round" />
    </g>
  </svg>
)

export const Bascula = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M4 20h16M6 20l1.5-9h9L18 20" /><path d="M12 11V7" /><path d="M7 7h10" /><circle cx="12" cy="15.5" r="2" /></svg>
)
export const Sacos = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M5 20c-1-3-1-6 0-9l1-2h5l1 2c1 3 1 6 0 9z" /><path d="M12.5 20c-.6-2.6-.6-5.4.3-8l.8-1.6h4.3l.8 1.6c1 2.6 1 5.4.3 8z" /><path d="M6 9l-.5-2h6L11 9M14 10.4l-.3-1.6h4.6l-.3 1.6" /></svg>
)
export const Mezcla = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M4 5h5l3 6 3-6h5" /><path d="M12 11v9" /><path d="M9 20h6" /><circle cx="6" cy="5" r=".6" fill="currentColor" /><circle cx="18" cy="5" r=".6" fill="currentColor" /></svg>
)
export const Etiqueta = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 11.5h5" /><path d="M8 15h3v2.5H8zM13 15h3v2.5h-3z" /></svg>
)
export const Ladera = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M3 19l6-9 4 5 3-3 5 7z" /><path d="M7 19c1-2 3-3 5-3s4 1 6 3" /><circle cx="17" cy="6" r="2" /></svg>
)
export const Nube = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M7 18h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 18z" /><path d="M12 15v-4m0 0-2 2m2-2 2 2" /></svg>
)
export const Expediente = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}><path d="M4 7h6l2 2h8v10H4z" /><path d="M4 7V5h5l2 2" /><path d="M9 14l2 2 4-4" /></svg>
)
export const Alerta = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} width={18} height={18} {...p}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17v.2" /></svg>
)
export const Check = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} width={18} height={18} {...p}><path d="M5 12.5l4.2 4L19 7" /></svg>
)
export const Info = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} width={18} height={18} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.2" /></svg>
)
export const Pin = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} width={18} height={18} {...p}><path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z" /><circle cx="12" cy="10" r="2.2" /></svg>
)
