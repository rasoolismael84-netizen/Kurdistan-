/* Server-validated VIP activation and expiry for Kurdistan patente. */
(function () {
  'use strict';
  var cfg = window.KP_SUPABASE_CONFIG;
  if (!window.supabase || !cfg || !cfg.url || !cfg.publishableKey) return;
  var db = window.kpSupabaseClient || (window.kpSupabaseClient = window.supabase.createClient(cfg.url, cfg.publishableKey));
  async function ensureSession() { if (window.kpEnsureAuthSession) return window.kpEnsureAuthSession(); var s=await db.auth.getSession(); if(!s.data.session){var a=await db.auth.signInAnonymously();if(a.error)throw a.error;} }
  function offerForDays(days) {
    var offers = window.VIP_OFFERS || [];
    var exact = offers.find(function (o) { return Number(o.days) === Number(days); });
    return exact || offers.find(function (o) { return Number(o.days) > 0 && Number(o.days) >= Number(days); }) || offers[0];
  }
  window.vipUnlock = async function () {
    var inp = document.getElementById('vipCodeInput');
    var msg = document.getElementById('vipCodeMsg');
    var code = (inp ? inp.value : '').trim().toUpperCase();
    if (!/^KP[0-9A-F]{8}$/.test(code)) { if (msg) { msg.style.color = '#f87171'; msg.textContent = 'کۆدی دروست بنووسە (نموونە: KP1A2B3C4D).'; } return; }
    try {
      if (msg) { msg.style.color = '#facc15'; msg.textContent = 'کۆدەکە پشتڕاست دەکرێتەوە...'; }
      await ensureSession();
      var r = await db.rpc('kp_redeem_vip_code', { p_code: code });
      if (r.error) throw r.error;
      var days = Number(r.data && r.data.days || 30);
      var off = offerForDays(days);
      var expiry = r.data && r.data.expires_at ? new Date(r.data.expires_at).getTime() : Date.now() + days * 86400000;
      var act = { code: code, offerId: off ? off.id : '1M', name: 'VIP', startedAt: Date.now(), expiresAt: expiry };
      localStorage.setItem('kpatente_vip_active', JSON.stringify(act));
      if (msg) { msg.style.color = '#22c55e'; msg.textContent = 'کۆد چالاک کرا و VIP کرایەوە ✅'; }
      if (typeof window.vipShowActive === 'function') window.vipShowActive(act);
    } catch (e) {
      if (msg) { msg.style.color = '#f87171'; msg.textContent = (e && e.message) || 'چالاککردنی VIP سەرکەوتوو نەبوو.'; }
    }
  };
  async function refresh() {
    try {
      await ensureSession();
      var r = await db.rpc('kp_get_vip_status');
      if (r.error) throw r.error;
      var d = r.data || {};
      if (d.active && d.expires_at) {
        var exp = new Date(d.expires_at).getTime();
        var left = Math.max(1, Math.ceil((exp - Date.now()) / 86400000));
        var off = offerForDays(left);
        var act = { code: 'SUPABASE', offerId: off ? off.id : '1M', name: 'VIP', startedAt: Date.now(), expiresAt: exp };
        localStorage.setItem('kpatente_vip_active', JSON.stringify(act));
        if (typeof window.vipShowActive === 'function') window.vipShowActive(act);
      } else {
        localStorage.removeItem('kpatente_vip_active');
        if (typeof window.vipShowGate === 'function') window.vipShowGate();
      }
    } catch (e) {
      console.warn('VIP server validation is not ready:', e && e.message ? e.message : e);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh, { once: true }); else refresh();
})();
