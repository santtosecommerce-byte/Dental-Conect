// Service worker mínimo: só permite a instalação no celular.
// Não guarda cache de nada, para que o sistema e os dados do Supabase sejam sempre os atuais.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
