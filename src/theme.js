// Tema claro/escuro. Preferência salva no aparelho; padrão: escuro.
const KEY = 'dc-theme'
export function getTheme() {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}
export function applyTheme(t) {
  document.documentElement.dataset.theme = t
  try { localStorage.setItem(KEY, t) } catch {}
}
