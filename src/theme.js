// Tema claro/escuro. Preferência salva no aparelho; padrão: claro.
const KEY = 'dc-theme'
export function getTheme() {
  try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}
export function applyTheme(t) {
  document.documentElement.dataset.theme = t
  try { localStorage.setItem(KEY, t) } catch {}
}
