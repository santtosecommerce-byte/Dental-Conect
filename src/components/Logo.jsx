// Logos extraídos do arquivo oficial da clínica (fundo transparente).
// full: logo completo com o nome (login). Sem full: só o lótus (menu).
export default function Logo({ size = 56, full = false, title = 'Dra. Ananda Faria' }) {
  if (full) {
    return <img src="/logo-completo.png" width={size} alt={title} className="logo-full" draggable="false" style={{ height: 'auto', display: 'block', margin: '0 auto' }} />
  }
  return <img src="/logo-placa.png" width={size} height={Math.round(size * 0.63)} alt={title} draggable="false" style={{ objectFit: 'contain', display: 'block' }} />
}
