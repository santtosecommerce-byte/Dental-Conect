// Reconstrução vetorial inspirada na placa da clínica (referência, não o arquivo oficial).
let uid = 0
export default function Logo({ size = 56, title = 'Dra. Ananda Faria' }) {
  const id = `lotusGold${++uid}`
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 400 300" role="img" aria-label={title}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0dca6" />
          <stop offset=".5" stopColor="#c5a36b" />
          <stop offset="1" stopColor="#8f6d35" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${id})`} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M200 46 C226 96 232 150 200 196 C168 150 174 96 200 46 Z" />
        <path d="M184 118 C158 124 144 150 150 178 C168 186 180 168 184 146 Z" />
        <path d="M216 118 C242 124 256 150 250 178 C232 186 220 168 216 146 Z" />
        <path d="M86 204 C128 196 156 222 200 224 C244 222 272 196 314 204" />
      </g>
    </svg>
  )
}
