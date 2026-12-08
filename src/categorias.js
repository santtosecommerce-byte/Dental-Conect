// Categorias de procedimento: nomenclatura e ordem oficiais. Usar sempre esta lista.
export const CATEGORIAS_PROCEDIMENTO = [
  'AVALIAÇÃO',
  'RESTAURAÇÃO',
  'LIMPEZA',
  'MANUTENÇÃO ORTO.',
  'CANAL',
  'CLAREAMENTO',
  'EXTRAÇÃO',
  'IMPLANTE UNT.',
  'PRÓTESE PPR',
  'PRÓTESE PT',
  'IMPLANTE TIPO PROTOCOLO',
]

// Ordena procedimentos na ordem oficial das categorias; os demais vão por nome, no fim.
export function ordenar(procs) {
  const pos = p => { const i = CATEGORIAS_PROCEDIMENTO.indexOf(p.categoria_proc || p.name); return i < 0 ? 999 : i }
  return [...procs].sort((a, b) => pos(a) - pos(b) || a.name.localeCompare(b.name, 'pt-BR'))
}
