/*
 * Login Dashboard tNPS — dicek di server Vercel sebelum dashboard dikirim ke browser.
 *
 * Atur akun di Vercel → Project → Settings → Environment Variables:
 *   AUTH_USER_1, AUTH_PASS_1   (akun pertama)
 *   AUTH_USER_2, AUTH_PASS_2   (akun kedua)
 *   AUTH_SECRET                (opsional, teks acak panjang untuk menandatangani sesi)
 * Bisa ditambah sampai AUTH_USER_5 / AUTH_PASS_5. Setelah mengubah nilainya, lakukan Redeploy.
 * Mengganti password otomatis mengeluarkan semua orang yang sedang login.
 * Sesi berakhir saat browser ditutup, atau paling lama HOURS jam.
 */
import { next } from '@vercel/functions';

const COOKIE = 'tnps_session';
const NAME_COOKIE = 'tnps_user';
const HOURS = 8;   // batas maksimal satu sesi login (jam)
const enc = new TextEncoder();

function accounts() {
  const list = [];
  for (let i = 1; i <= 5; i++) {
    const u = (process.env[`AUTH_USER_${i}`] || '').trim();
    const p = process.env[`AUTH_PASS_${i}`] || '';
    if (u && p) list.push({ u, p });
  }
  return list;
}
function secret(list) {
  return process.env.AUTH_SECRET || ('tnps|' + list.map(a => a.u + ':' + a.p).join('|'));
}
const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
async function same(a, b, key) {           // perbandingan waktu-konstan
  const [x, y] = await Promise.all([hmac(key, 'cmp|' + a), hmac(key, 'cmp|' + b)]);
  return x === y;
}
async function makeToken(user, key) {
  const body = b64u(enc.encode(JSON.stringify({ u: user, e: Date.now() + HOURS * 36e5 })));
  return body + '.' + await hmac(key, body);
}
async function readToken(tok, key, list) {
  if (!tok || tok.indexOf('.') < 0) return null;
  const [body, sig] = tok.split('.');
  if (!(await same(sig, await hmac(key, body), key))) return null;
  try {
    const d = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (!d.e || d.e < Date.now()) return null;
    if (!list.some(a => a.u === d.u)) return null;   // akun sudah dihapus
    return d.u;
  } catch (e) { return null; }
}
function cookies(req) {
  const out = {};
  (req.headers.get('cookie') || '').split(';').forEach(c => {
    const i = c.indexOf('=');
    if (i > 0) out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim());
  });
  return out;
}
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function safeNext(v) { return typeof v === 'string' && /^\/(?!\/)/.test(v) && !v.startsWith('/login') && !v.startsWith('/logout') ? v : '/'; }

const ICON = 'data:image/png;base64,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';

function page({ error = '', user = '', nextUrl = '/', notice = '', disabled = false }, status = 200) {
  const html = `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Masuk · Dashboard tNPS</title>
<link rel="icon" type="image/png" href="${ICON}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<script>(function(){var t='light';try{t=localStorage.getItem('tnps_theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');}catch(e){}document.documentElement.setAttribute('data-theme',t);})();</script>
<style>
  :root { --red:#e4002b; --red-d:#b8001f; --navy:#13265c; --ink:#172038; --muted:#6a7389; --line:#e3e6ee; --page:#f3f4f8; --card:#fff; --field:#fff; color-scheme: light; }
  html[data-theme="dark"] { --ink:#e7eaf3; --muted:#98a2bb; --line:#2a3350; --page:#0e1322; --card:#161c2e; --field:#11172a; color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { font-family: 'Poppins', 'Segoe UI', Arial, sans-serif; background: var(--page); color: var(--ink); display: grid; grid-template-columns: 1.05fr 1fr; -webkit-font-smoothing: antialiased; }
  .hero { position: relative; overflow: hidden; color: #fff; padding: 48px; display: flex; flex-direction: column; justify-content: space-between;
    background: radial-gradient(120% 90% at 0% 0%, #ff3355 0%, var(--red) 38%, var(--red-d) 72%, #7a0016 100%); }
  .hero::before, .hero::after { content: ""; position: absolute; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.18); }
  .hero::before { width: 620px; height: 620px; right: -260px; bottom: -260px; }
  .hero::after { width: 380px; height: 380px; right: -140px; bottom: -140px; border-color: rgba(255,255,255,.24); }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 17px; position: relative; z-index: 1; }
  .brand img { width: 40px; height: 40px; background: #fff; border-radius: 12px; padding: 4px; }
  .brand small { display: block; font-weight: 500; font-size: 12.5px; opacity: .8; }
  .hero h1 { font-size: clamp(30px, 3.4vw, 44px); line-height: 1.12; letter-spacing: -.02em; margin: 0 0 14px; font-weight: 800; position: relative; z-index: 1; max-width: 460px; }
  .hero p { margin: 0; font-size: 15px; line-height: 1.6; opacity: .88; max-width: 420px; position: relative; z-index: 1; }
  .hero .foot { font-size: 12.5px; opacity: .7; position: relative; z-index: 1; }
  .side { display: grid; place-items: center; padding: 40px 24px; }
  .card { width: 100%; max-width: 380px; }
  .card h2 { margin: 0 0 6px; font-size: 24px; font-weight: 700; letter-spacing: -.01em; }
  .card .sub { margin: 0 0 28px; color: var(--muted); font-size: 14px; }
  label { display: block; font-size: 13px; font-weight: 600; margin: 0 0 6px; }
  .field { position: relative; margin-bottom: 16px; }
  input { width: 100%; font: inherit; font-size: 15px; color: var(--ink); background: var(--field); border: 1.5px solid var(--line); border-radius: 12px; padding: 12px 14px; outline: none; transition: border-color .15s, box-shadow .15s; }
  input:focus { border-color: var(--red); box-shadow: 0 0 0 4px rgba(228,0,43,.12); }
  .pw-wrap { position: relative; }
  .pw input { padding-right: 48px; }
  .eye { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 36px; height: 36px; border: 0; border-radius: 9px; background: transparent; color: var(--muted); cursor: pointer; display: grid; place-items: center; }
  .eye:hover { color: var(--ink); }
  .eye svg { width: 19px; height: 19px; }
  .btn { width: 100%; margin-top: 8px; padding: 13px; border: 0; border-radius: 12px; background: var(--red); color: #fff; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; transition: background .15s, transform .1s; }
  .btn:hover { background: var(--red-d); }
  .btn:active { transform: translateY(1px); }
  .btn:disabled { opacity: .6; cursor: wait; }
  .btn:focus-visible, .eye:focus-visible { outline: 2px solid var(--navy); outline-offset: 2px; }
  .alert { display: flex; gap: 10px; align-items: flex-start; padding: 11px 13px; border-radius: 12px; font-size: 13.5px; margin-bottom: 18px; line-height: 1.45; }
  .alert.err { background: rgba(228,0,43,.08); color: #b0001f; border: 1px solid rgba(228,0,43,.25); }
  .alert.ok { background: rgba(31,157,85,.08); color: #14703c; border: 1px solid rgba(31,157,85,.25); }
  html[data-theme="dark"] .alert.err { color: #ff8da0; }
  html[data-theme="dark"] .alert.ok { color: #6fdca0; }
  .note { margin-top: 22px; font-size: 12.5px; color: var(--muted); text-align: center; }
  @media (max-width: 860px) {
    body { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
    .hero { padding: 24px 20px 28px; min-height: 0; }
    .hero h1 { font-size: 24px; margin-top: 22px; }
    .hero p, .hero .foot { display: none; }
    .side { align-items: start; padding: 28px 20px; }
  }
</style></head>
<body>
  <section class="hero">
    <div class="brand"><img src="${ICON}" alt=""><span>Dashboard tNPS<small>Customer Care SQM</small></span></div>
    <div>
      <h1>Pantau suara pelanggan IndiHome &amp; Mobile.</h1>
      <p>tNPS per kanal, lokasi, journey, dan region, langsung dari raw data terbaru.</p>
    </div>
    <div class="foot">Customer Care Service Quality Management · Telkomsel</div>
  </section>
  <main class="side">
    <form class="card" method="post" action="/login" autocomplete="off" onsubmit="this.querySelector('.btn').disabled=true;this.querySelector('.btn').textContent='Memeriksa…'">
      <h2>Masuk</h2>
      <p class="sub">Gunakan akun yang diberikan admin dashboard.</p>
      ${notice ? `<div class="alert ok" role="status">${esc(notice)}</div>` : ''}
      ${error ? `<div class="alert err" role="alert">${esc(error)}</div>` : ''}
      <input type="hidden" name="next" value="${esc(nextUrl)}">
      <div class="field">
        <label for="u">Username</label>
        <input id="u" name="username" autocomplete="off" required autofocus value="${esc(user)}" ${disabled ? 'disabled' : ''}>
      </div>
      <div class="field pw">
        <label for="p">Password</label>
        <div class="pw-wrap">
        <input id="p" name="password" type="password" autocomplete="new-password" required ${disabled ? 'disabled' : ''}>
        <button type="button" class="eye" aria-label="Tampilkan password" onclick="var i=document.getElementById('p');var s=i.type==='password';i.type=s?'text':'password';this.setAttribute('aria-label',s?'Sembunyikan password':'Tampilkan password')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        </div>
      </div>
      <button class="btn" type="submit" ${disabled ? 'disabled' : ''}>Masuk</button>
      <p class="note">Demi keamanan, kamu perlu login lagi setiap membuka browser atau setelah ${HOURS} jam.</p>
    </form>
  </main>
</body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

const redirect = (to, setCookies = []) => {
  const h = new Headers({ Location: to, 'cache-control': 'no-store' });
  setCookies.forEach(c => h.append('Set-Cookie', c));
  return new Response(null, { status: 303, headers: h });
};

export default async function middleware(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  const list = accounts();
  const key = secret(list);
  const secure = url.protocol === 'https:' ? '; Secure' : '';

  if (path === '/logout') {
    return redirect('/login?out=1', [
      `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`,
      `${NAME_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`,
    ]);
  }

  if (!list.length) {
    return page({ error: 'Login belum diatur. Admin perlu mengisi AUTH_USER_1 dan AUTH_PASS_1 di Environment Variables Vercel, lalu Redeploy.', disabled: true }, 503);
  }

  if (path === '/login') {
    if (request.method === 'POST') {
      let form;
      try { form = await request.formData(); } catch (e) { form = new FormData(); }
      const u = String(form.get('username') || '').trim();
      const p = String(form.get('password') || '');
      const nx = safeNext(String(form.get('next') || '/'));
      let ok = null;
      for (const a of list) {
        // semua akun selalu dicek supaya waktu respons tidak membocorkan username
        const uOk = await same(u.toLowerCase(), a.u.toLowerCase(), key);
        const pOk = await same(p, a.p, key);
        if (uOk && pOk && !ok) ok = a.u;
      }
      if (!ok) {
        await new Promise(r => setTimeout(r, 700));   // perlambat tebak-tebakan password
        return page({ error: 'Username atau password salah.', user: u, nextUrl: nx }, 401);
      }
      // cookie sesi (tanpa Max-Age): terhapus saat browser ditutup; token sendiri kedaluwarsa setelah HOURS jam
      return redirect(nx, [
        `${COOKIE}=${await makeToken(ok, key)}; Path=/; HttpOnly; SameSite=Lax${secure}`,
        `${NAME_COOKIE}=${encodeURIComponent(ok)}; Path=/; SameSite=Lax${secure}`,
      ]);
    }
    const who = await readToken(cookies(request)[COOKIE], key, list);
    if (who) return redirect(safeNext(url.searchParams.get('next') || '/'));
    return page({ nextUrl: safeNext(url.searchParams.get('next') || '/'), notice: url.searchParams.get('out') ? 'Kamu sudah keluar.' : '' });
  }

  const who = await readToken(cookies(request)[COOKIE], key, list);
  if (!who) return redirect('/login' + (path !== '/' ? '?next=' + encodeURIComponent(path + url.search) : ''));
  return next({ headers: { 'cache-control': 'private, no-store' } });
}
