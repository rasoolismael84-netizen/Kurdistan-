/* Shared presence + page-view tracking for Kurdistan patente. */
(function () {
  'use strict';
  var cfg = window.KP_SUPABASE_CONFIG;
  if (!window.supabase || !cfg || !cfg.url || !cfg.publishableKey) return;
  var client = window.kpSupabaseClient || (window.kpSupabaseClient = window.supabase.createClient(cfg.url, cfg.publishableKey));
  var page = (location.pathname.split('/').pop() || 'index.html').split('?')[0];
  if (!/^page[2-5]\.html$/.test(page) && page !== 'index.html') page = 'index.html';
  var started = false;
  window.kpEnsureAuthSession = window.kpEnsureAuthSession || function(){
    if (!window.__kpAuthPromise) window.__kpAuthPromise = (async function(){var s=await client.auth.getSession();if(!s.data.session){var a=await client.auth.signInAnonymously();if(a.error)throw a.error;}return true;})();
    return window.__kpAuthPromise;
  };
  async function start() {
    if (started) return; started = true;
    try {
      await window.kpEnsureAuthSession();
      await client.rpc('kp_track_page_view', { p_page: page });
      window.setInterval(function () { client.rpc('kp_heartbeat', { p_page: page }).then(function () {}).catch(function () {}); }, 30000);
    } catch (e) {
      console.warn('Kurdistan patente analytics is not active yet:', e && e.message ? e.message : e);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
