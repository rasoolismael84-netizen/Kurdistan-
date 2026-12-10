/* Secure shared admin tools for Kurdistan patente. Requires 002_analytics_and_admin.sql. */
(function () {
  'use strict';
  var cfg = window.KP_SUPABASE_CONFIG;
  if (!window.supabase || !cfg || !cfg.url || !cfg.publishableKey) return;
  var db = window.kpSupabaseClient || (window.kpSupabaseClient = window.supabase.createClient(cfg.url, cfg.publishableKey));
  var status;
  function say(id, msg, bad) { var el = document.getElementById(id); if (el) { el.textContent = msg; el.style.color = bad ? '#fca5a5' : '#86efac'; } }
  function panel() { return document.getElementById('adminPanel'); }
  function install() {
    var login = document.getElementById('adminLogin');
    if (login && !document.getElementById('kpAdminEmail')) {
      var box = document.createElement('div');
      box.innerHTML = '<div class="admin-card" style="border-color:#d6b85c"><h3>🔐 چوونەژوورەوەی پارێزراوی بەڕێوەبەر</h3><input id="kpAdminEmail" type="email" autocomplete="username" placeholder="ئیمەیڵی بەڕێوەبەر"/><input id="kpAdminPassword" type="password" autocomplete="current-password" placeholder="وشەی نهێنی Supabase"/><button class="btn" type="button" id="kpSecureAdminLogin">چوونەژوورەوەی پارێزراو</button><p id="kpSecureAdminMsg" role="status">پێویستە هەژماری بەڕێوەبەر لە Supabase دروست و لە kp_admin_users تۆمار کرابێت.</p></div>';
      login.appendChild(box);
      var old = login.querySelector('input#secretInput,button[onclick="unlockAdmin()"]');
      if (old) { old.style.display = 'none'; }
      var oldP = login.querySelector('p'); if (oldP) oldP.style.display = 'none';
      document.getElementById('kpSecureAdminLogin').addEventListener('click', secureLogin);
    }
    var p = panel();
    if (p && !document.getElementById('kpAdminDashboard')) {
      var html = '<div class="admin-card" id="kpPage1MediaAdmin" style="border:1px solid #d6b85c"><h3>🖼️ بەڕێوەبردنی پەڕەی ١ — وێنە و ڕێکلام</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">' + [1,2,3,4,5].map(function(n){return '<label class="admin-card">وێنەی ڕێکلام '+n+'<input type="file" accept="image/*" data-kp-ad="'+n+'"></label>';}).join('') + '</div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"><label class="admin-card">گالێری ١ <input type="file" accept="image/*" data-kp-gallery="1"></label><label class="admin-card">گالێری ٢ <input type="file" accept="image/*" data-kp-gallery="2"></label></div><label>لینکی ڤیدیۆی ڕێکلام</label><input id="kpAdVideoUrl" type="url" placeholder="https://... (MP4 / HLS)"><button class="btn" type="button" id="kpSaveAdVideo">پاشەکەوتکردنی لینکی ڤیدیۆ</button><p id="kpMediaMsg"></p></div>' + '<div class="admin-card" id="kpAdminDashboard" style="border:1px solid #d6b85c"><h3>📊 داشبۆردی گشتی — پێنج پەڕە</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px"><div class="admin-card"><b>کۆی سەردان</b><div id="kpTotalVisits">—</div></div><div class="admin-card"><b>سەردانی ئەمڕۆ</b><div id="kpTodayVisits">—</div></div><div class="admin-card"><b>ئۆنلاین</b><div id="kpOnline">—</div></div><div class="admin-card"><b>VIP ئۆنلاین</b><div id="kpVipOnline">—</div></div><div class="admin-card"><b>Free ئۆنلاین</b><div id="kpFreeOnline">—</div></div><div class="admin-card"><b>VIP چالاک</b><div id="kpVipActive">—</div></div></div><button class="btn" type="button" id="kpRefreshStats">نوێکردنەوەی ئامار</button><p id="kpStatsMsg"></p></div>' +
      '<div class="admin-card" id="kpVipAdmin" style="border:1px solid #d6b85c"><h3>🎟️ بەڕێوەبردنی کۆد و کاتی VIP</h3><label for="kpVipDays">ماوەی کۆد (ڕۆژ)</label><input id="kpVipDays" type="number" min="1" max="3650" value="30"/><button class="btn" type="button" id="kpCreateVipCode">دروستکردنی کۆدی نوێ</button><p id="kpNewVipCode" dir="ltr" style="font-weight:900;letter-spacing:1px"></p><p id="kpVipCodeMsg"></p><h4>کۆدە دروستکراوەکان</h4><button class="btn" type="button" id="kpLoadVipCodes">بینینی کۆدەکان</button><div id="kpVipCodes" style="overflow-x:auto"></div><p id="kpVipCodesMsg"></p><h4>ئەندامانی VIP</h4><button class="btn" type="button" id="kpLoadVipMembers">بینینی لیستی VIP</button><div id="kpVipMembers" style="overflow-x:auto"></div><p id="kpVipMembersMsg"></p></div>';
      p.insertAdjacentHTML('afterbegin', html);
      document.getElementById('kpRefreshStats').addEventListener('click', loadStats);
      document.querySelectorAll('[data-kp-ad]').forEach(function(input){input.addEventListener('change',function(){uploadPage1Media('ad-'+input.dataset.kpAd,input.files&&input.files[0]);});});
      document.querySelectorAll('[data-kp-gallery]').forEach(function(input){input.addEventListener('change',function(){uploadPage1Gallery(Number(input.dataset.kpGallery),input.files&&input.files[0]);});});
      document.getElementById('kpSaveAdVideo').addEventListener('click',saveAdVideo);
      var videoInput=document.getElementById('kpAdVideoUrl');if(videoInput)videoInput.value=localStorage.getItem('kp_ad_stream_url_v1')||'';
      document.getElementById('kpCreateVipCode').addEventListener('click', createCode);
      document.getElementById('kpLoadVipMembers').addEventListener('click', loadMembers);
      document.getElementById('kpLoadVipCodes').addEventListener('click', loadCodes);
    }
  }
  function mediaDb() { return new Promise(function(resolve,reject){var req=indexedDB.open('kurdistan-patente-media',1);req.onupgradeneeded=function(){if(!req.result.objectStoreNames.contains('images'))req.result.createObjectStore('images',{keyPath:'id'});};req.onsuccess=function(){resolve(req.result);};req.onerror=function(){reject(req.error);};}); }
  function mediaPut(id,data){return mediaDb().then(function(db){return new Promise(function(resolve,reject){var tx=db.transaction('images','readwrite');tx.objectStore('images').put({id:id,data:data,updatedAt:Date.now()});tx.oncomplete=function(){resolve();};tx.onerror=function(){reject(tx.error);};});});}
  function mediaReadAll(){return mediaDb().then(function(db){return new Promise(function(resolve,reject){var q=db.transaction('images','readonly').objectStore('images').getAll();q.onsuccess=function(){resolve(q.result||[]);};q.onerror=function(){reject(q.error);};});});}
  function fileToData(file){return new Promise(function(resolve,reject){if(!file||!/^image\//.test(file.type)){reject(new Error('تەنها فایلێکی وێنە هەڵبژێرە.'));return;}if(file.size>8*1024*1024){reject(new Error('قەبارەی وێنەکە دەبێت کەمتر لە ٨ مێگابایت بێت.'));return;}var r=new FileReader();r.onload=function(){resolve(r.result);};r.onerror=function(){reject(new Error('خوێندنەوەی وێنەکە سەرکەوتوو نەبوو.'));};r.readAsDataURL(file);});}
  async function uploadPage1Media(id,file){if(!file)return;try{var data=await fileToData(file);await mediaPut(id,data);say('kpMediaMsg','وێنەکە لە هەمان شوێنی پاشەکەوتی پەڕەی ١ پاشەکەوت کرا. تکایە پەڕەی ١ نوێ بکەرەوە.',false);}catch(e){say('kpMediaMsg',e.message||String(e),true);}}
  async function uploadPage1Gallery(n,file){if(!file)return;try{var all=await mediaReadAll();var count=all.filter(function(x){return String(x.id).indexOf('gallery-'+n+'-')===0;}).length;if(count>=50)throw new Error('گالێری '+n+' گەیشتووەتە ٥٠ وێنە.');var data=await fileToData(file);await mediaPut('gallery-'+n+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),data);say('kpMediaMsg','وێنە بۆ گالێری '+n+' پاشەکەوت کرا. پەڕەی ١ نوێ بکەرەوە.',false);}catch(e){say('kpMediaMsg',e.message||String(e),true);}}
  function saveAdVideo(){var input=document.getElementById('kpAdVideoUrl');var url=(input&&input.value||'').trim();if(url&&!/^https:\/\//i.test(url)){say('kpMediaMsg','لینکی https:// بنووسە.',true);return;}localStorage.setItem('kp_ad_stream_url_v1',url);say('kpMediaMsg','لینکی ڤیدیۆی ڕێکلام پاشەکەوت کرا. پەڕەی ١ نوێ بکەرەوە.',false);}
  async function secureLogin() {
    var email = (document.getElementById('kpAdminEmail') || {}).value || '';
    var password = (document.getElementById('kpAdminPassword') || {}).value || '';
    say('kpSecureAdminMsg', 'چاوەڕێ بکە...', false);
    var r = await db.auth.signInWithPassword({ email: email.trim(), password: password });
    if (r.error) { say('kpSecureAdminMsg', 'چوونەژوورەوە سەرکەوتوو نەبوو: ' + r.error.message, true); return; }
    var check = await db.rpc('kp_is_admin');
    if (check.error || check.data !== true) { await db.auth.signOut(); say('kpSecureAdminMsg', 'ئەم هەژمارە دەسەڵاتی بەڕێوەبەری نییە.', true); return; }
    var login = document.getElementById('adminLogin'); if (login) login.style.display = 'none';
    var p = panel(); if (p) p.style.display = 'block';
    say('kpSecureAdminMsg', 'چوونەژوورەوە سەرکەوتوو بوو.', false);
    loadStats(); loadMembers();
  }
  async function adminReady() {
    var s = await db.auth.getSession();
    if (!s.data.session) throw new Error('سەرەتا بە هەژماری بەڕێوەبەر بچۆ ژوورەوە.');
    var a = await db.rpc('kp_is_admin');
    if (a.error || a.data !== true) throw new Error('دەسەڵاتی بەڕێوەبەر پشتڕاست نەکرایەوە.');
  }
  async function loadStats() {
    try { await adminReady(); var r = await db.rpc('kp_admin_get_analytics'); if (r.error) throw r.error; var d = r.data || {};
      [['kpTotalVisits','total_visits'],['kpTodayVisits','today_visits'],['kpOnline','online'],['kpVipOnline','vip_online'],['kpFreeOnline','free_online'],['kpVipActive','vip_active']].forEach(function(x){var e=document.getElementById(x[0]);if(e)e.textContent=Number(d[x[1]]||0).toLocaleString();});
      say('kpStatsMsg','ئامارەکان نوێ کرانەوە.',false);
    } catch(e) { say('kpStatsMsg',e.message||String(e),true); }
  }
  async function createCode() {
    try { await adminReady(); var days = Number(document.getElementById('kpVipDays').value); if (!Number.isInteger(days)||days<1||days>3650) throw new Error('ماوە دەبێت لە ١ تا ٣٦٥٠ ڕۆژ بێت.');
      var r = await db.rpc('kp_admin_create_vip_code',{p_days:days}); if(r.error) throw r.error;
      document.getElementById('kpNewVipCode').textContent = r.data || ''; say('kpVipCodeMsg','کۆد دروست کرا — '+days+' ڕۆژ.',false);
    } catch(e) { say('kpVipCodeMsg',e.message||String(e),true); }
  }
  async function loadCodes() {
    try { await adminReady(); var r=await db.rpc('kp_admin_list_vip_codes'); if(r.error) throw r.error; var rows=r.data||[]; var box=document.getElementById('kpVipCodes');
      box.innerHTML=rows.length?'<table style="width:100%;border-collapse:collapse"><thead><tr><th>کۆد</th><th>ڕۆژ</th><th>دۆخ</th><th>دروستکراوە</th></tr></thead><tbody>'+rows.map(function(x){return '<tr><td dir="ltr">'+String(x.code).replace(/[^A-Z0-9-]/g,'')+'</td><td>'+x.days+'</td><td>'+(x.used?'بەکارهاتوو':'ئامادە')+'</td><td>'+new Date(x.created_at).toLocaleDateString('it-IT')+'</td></tr>';}).join('')+'</tbody></table>':'هیچ کۆدێک نییە.'; say('kpVipCodesMsg','کۆی کۆدەکان: '+rows.length,false);
    } catch(e) { say('kpVipCodesMsg',e.message||String(e),true); }
  }
  async function loadMembers() {
    try { await adminReady(); var r=await db.rpc('kp_admin_list_vip_members'); if(r.error) throw r.error;
      var rows=r.data||[]; var html='<table style="width:100%;border-collapse:collapse"><thead><tr><th>ئیمەیڵ</th><th>دەستپێک</th><th>کۆتایی</th><th>ڕۆژ</th><th>کردار</th></tr></thead><tbody>';
      rows.forEach(function(x){var id=String(x.user_id);var esc=id.replace(/[^a-f0-9-]/gi,'');html+='<tr><td>'+String(x.email||'هەژماری بێ ئیمەیڵ').replace(/[&<>"']/g,'')+'</td><td>'+new Date(x.started_at).toLocaleDateString('it-IT')+'</td><td>'+new Date(x.expires_at).toLocaleDateString('it-IT')+'</td><td>'+x.days_left+'</td><td><button class="btn" type="button" data-kp-extend="'+esc+'">+30 ڕۆژ</button> <button class="btn" type="button" data-kp-revoke="'+esc+'">هەڵوەشاندنەوە</button></td></tr>';});
      html+='</tbody></table>'; var box=document.getElementById('kpVipMembers');box.innerHTML=rows.length?html:'هیچ ئەندامێکی VIPی تۆمارکراو نییە.';
      box.querySelectorAll('[data-kp-extend]').forEach(function(b){b.addEventListener('click',async function(){var q=await db.rpc('kp_admin_extend_vip',{p_user_id:b.dataset.kpExtend,p_days:30});if(q.error)say('kpVipMembersMsg',q.error.message,true);else{say('kpVipMembersMsg','٣٠ ڕۆژ زیاد کرا.',false);loadMembers();}});});
      box.querySelectorAll('[data-kp-revoke]').forEach(function(b){b.addEventListener('click',async function(){if(!confirm('دڵنیایت لە هەڵوەشاندنەوەی VIP؟'))return;var q=await db.rpc('kp_admin_revoke_vip',{p_user_id:b.dataset.kpRevoke});if(q.error)say('kpVipMembersMsg',q.error.message,true);else{say('kpVipMembersMsg','VIP هەڵوەشێندرایەوە.',false);loadMembers();loadStats();}});});
      say('kpVipMembersMsg','ژمارەی ئەندامان: '+rows.length,false);
    } catch(e) { say('kpVipMembersMsg',e.message||String(e),true); }
  }
  window.addEventListener('DOMContentLoaded', install);
  if (document.readyState !== 'loading') install();
  window.unlockAdmin = secureLogin;
  window.lockAdmin = async function(){ await db.auth.signOut(); var l=document.getElementById('adminLogin');if(l)l.style.display='block';var p=panel();if(p)p.style.display='none'; };
  window.kpSecureAdminLogout = window.lockAdmin;
})();
