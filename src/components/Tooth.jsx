// Dente anatômico em SVG (notação FDI). viewBox 40x56. Desenho base: coroa embaixo, raiz em cima (dente superior).
// Dentes inferiores (lower) são espelhados: raiz embaixo.
// 1-2 incisivo · 3 canino · 4-5 pré-molar · 6-8 molar
const SHAPES = {
  incisor: {
    crown: 'M9 6 C9 3 13 2 20 2 C27 2 31 3 31 6 L30 22 C29.5 26 27 28 24 28.5 L16 28.5 C13 28 10.5 26 10 22 Z',
    root: 'M13 27 C13.5 38 15 48 17.5 54 C18.5 55.5 21.5 55.5 22.5 54 C25 48 26.5 38 27 27 Z',
    detail: 'M20 5 L20 14',
  },
  canine: {
    crown: 'M20 1 C24 4 28 8 30 14 C31 18 30.5 22 29 26 C27 29 23.5 29 20 28.5 C16.5 29 13 29 11 26 C9.5 22 9 18 10 14 C12 8 16 4 20 1 Z',
    root: 'M13 27 C14 38 17 48 19.5 55 C20 56 20.5 56 21 55 C23 48 26 38 27 27 Z',
    detail: 'M20 4 L20 12',
  },
  premolar: {
    crown: 'M8 9 C8 4 12 3 15 4 C17 4.5 18.5 6 20 6 C21.5 6 23 4.5 25 4 C28 3 32 4 32 9 L31.5 20 C31 25 28 28 24 28.5 L16 28.5 C12 28 9 25 8.5 20 Z',
    root: 'M13 27 C13.5 36 14.5 46 15.5 52 C16 55 17.5 55 18 52 C19 46 19.5 38 20 32 C20.5 38 21 46 22 52 C22.5 55 24 55 24.5 52 C25.5 46 26.5 36 27 27 Z',
    detail: 'M20 9 L20 21',
  },
  molar: {
    crown: 'M5 10 C5 5 9 2 14 3 C16 3.5 18 4.5 20 4.5 C22 4.5 24 3.5 26 3 C31 2 35 5 35 10 L34.5 20 C34 26 30.5 29 27 29 L13 29 C9.5 29 6 26 5.5 20 Z',
    root: 'M7.5 27 C7.5 36 8 44 9 52 C9.3 55 11.5 55 12 52 C12.5 46 13.5 38 14 30 Z M16 28 C16.5 38 17 46 18.2 53 C18.8 55.5 20.8 55.5 21.2 53 C22.5 46 23 38 23.5 28 Z M26 27 C26.5 38 27 44 28 52 C28.3 55 30.5 55 31 52 C32 44 32.5 36 32.5 27 Z',
    detail: 'M13 12 L20 17 L27 12 M20 17 L20 24',
  },
}

export function toothKind(n) {
  const d = n % 10
  if (d <= 2) return 'incisor'
  if (d === 3) return 'canine'
  if (d <= 5) return 'premolar'
  return 'molar'
}

export default function Tooth({ number, condition = 'higido', lower = false, label }) {
  const s = SHAPES[toothKind(number)]
  const ghost = condition === 'ausente'
  const gone = condition === 'extraido'
  return (
    <svg viewBox="0 0 40 56" role="img" aria-label={label || `Dente ${number}`} className={`tooth tooth-${condition}`}>
      <g transform={lower ? undefined : 'translate(0 56) scale(1 -1)'}>
        {ghost && <path d={s.crown} className="t-ghost" />}
        {gone && <path d={s.crown} className="t-gone" />}
        {!ghost && !gone && (
          <>
            <path d={s.root} className="t-root" />
            <path d={s.crown} className="t-crown" />
            <path d={s.detail} className="t-detail" />
          </>
        )}
      </g>
      {gone && <path d="M9 9 L31 47 M31 9 L9 47" className="t-x" />}
    </svg>
  )
}
