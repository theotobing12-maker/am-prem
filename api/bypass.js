const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';
const BASE_URL = 'https://am-premiumms.ai.studio';
const TIMEOUT = 30000;
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

const BROWSER_HEADERS = {
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'Origin': BASE_URL,
  'Referer': `${BASE_URL}/`,
  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
};

let cachedPayloadKeys = null;

function cleanUrl(url = '') {
  return String(url || '').replace(/&amp;/gi, '&').replace(/\\\//g, '/').replace(/[.,;)'"<>\\\s]+$/, '').trim();
}

function parseLinkTokens(cleanedLink) {
  let oobCode = '', apiKey = '', innerLink = '';
  try {
    const outer = new URL(cleanedLink);
    oobCode = outer.searchParams.get('oobCode') || '';
    apiKey = outer.searchParams.get('apiKey') || '';
    const nested = outer.searchParams.get('link');
    if (nested && nested.startsWith('http')) {
      innerLink = nested;
      const inner = new URL(nested);
      if (!oobCode) oobCode = inner.searchParams.get('oobCode') || '';
      if (!apiKey) apiKey = inner.searchParams.get('apiKey') || '';
    }
  } catch (_) {}
  return { oobCode, apiKey, innerLink };
}

async function fetchJson(endpoint, { method = 'GET', body = null } = {}) {
  const headers = { ...BROWSER_HEADERS };
  const options = { method, headers, signal: AbortSignal.timeout(TIMEOUT) };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, options);
  const rawText = await res.text();
  let data = null;
  try { data = JSON.parse(rawText); } catch (_) {}
  return { ok: res.ok, status: res.status, data, rawText };
}

function extractKeysNearRoute(sourceCode, routePath) {
  const idx = sourceCode.indexOf(routePath);
  if (idx === -1) return [];
  const snippet = sourceCode.slice(idx, idx + 700);
  const bodyMatch = snippet.match(/JSON\.stringify\(\s*\{([\s\S]*?)\}\s*\)/);
  if (!bodyMatch?.[1]) return [];

  const keys = [];
  for (const part of bodyMatch[1].split(',')) {
    const keyMatch = part.trim().match(/^["']?([a-zA-Z0-9_$]+)["']?(?:\s*:|$)/);
    if (keyMatch?.[1]) keys.push(keyMatch[1]);
  }
  return keys;
}

async function scanNextJsPayloadKeys(force = false) {
  if (cachedPayloadKeys && !force) return cachedPayloadKeys;
  const result = { sendKeys: [], verifyKeys: [], scannedChunks: 0 };
  try {
    const res = await fetch(`${BASE_URL}/`, { headers: { ...BROWSER_HEADERS, Accept: 'text/html' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return result;
    const html = await res.text();

    result.sendKeys = extractKeysNearRoute(html, '/api/send-link');
    result.verifyKeys = extractKeysNearRoute(html, '/api/verify-link');

    if (result.sendKeys.length === 0 || result.verifyKeys.length === 0) {
      const chunkSet = new Set();
      const chunkRgx = /\/_next\/static\/chunks\/[^"'\s<>)]+\.js/g;
      let m;
      while ((m = chunkRgx.exec(html)) !== null) chunkSet.add(`${BASE_URL}${m[0]}`);
      const chunks = Array.from(chunkSet).sort((a, b) => (/app\/page|pages\/index|page-/i.test(a) ? 0 : 1) - (/app\/page|pages\/index|page-/i.test(b) ? 0 : 1)).slice(0, 12);
      for (const chunkUrl of chunks) {
        try {
          const cRes = await fetch(chunkUrl, { headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] }, signal: AbortSignal.timeout(10000) });
          if (!cRes.ok) continue;
          const code = await cRes.text();
          result.scannedChunks++;
          if (result.sendKeys.length === 0) result.sendKeys = extractKeysNearRoute(code, '/api/send-link');
          if (result.verifyKeys.length === 0) result.verifyKeys = extractKeysNearRoute(code, '/api/verify-link');
          if (result.sendKeys.length > 0 && result.verifyKeys.length > 0) break;
        } catch (_) {}
      }
    }
  } catch (_) {}
  cachedPayloadKeys = result;
  return result;
}

function buildVerifyPayload(targetLink, cleanEmail, detectedKeys = []) {
  const { oobCode, apiKey } = parseLinkTokens(targetLink);
  const payload = { email: cleanEmail, gmail: cleanEmail, link: targetLink, url: targetLink, emailLink: targetLink, verifyLink: targetLink, verificationLink: targetLink, magicLink: targetLink, signInLink: targetLink, authLink: targetLink, firebaseLink: targetLink, email_link: targetLink, verify_link: targetLink, ...(oobCode ? { oobCode, code: oobCode } : {}), ...(apiKey ? { apiKey } : {}) };
  for (const key of detectedKeys) {
    if (/oob/i.test(key) && oobCode) payload[key] = oobCode;
    else if (/apikey/i.test(key) && apiKey) payload[key] = apiKey;
    else if (/link|url|href|verif|magic|auth|sign|action/i.test(key)) payload[key] = targetLink;
    else if (/mail|gmail|user|akun|account/i.test(key)) payload[key] = cleanEmail;
  }
  return payload;
}

async function sendAmLink(email) {
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Email tidak valid!');
  const { sendKeys } = await scanNextJsPayloadKeys();
  const body = { email: cleanEmail };
  for (const k of sendKeys) { if (/mail|gmail|user|akun|account/i.test(k)) body[k] = cleanEmail; }
  const r = await fetchJson('/api/send-link', { method: 'POST', body });
  if (!r.ok || r.data?.success === false) throw new Error(r.data?.message || r.data?.error || "Gagal kirim link");
  return r.data ?? r.rawText;
}

async function verifyAmLink(link, email) {
  const cleanedLink = cleanUrl(link);
  const cleanEmail = String(email || '').trim();
  if (!cleanedLink || !cleanedLink.startsWith('http')) throw new Error('URL verifikasi tidak valid!');
  const { verifyKeys } = await scanNextJsPayloadKeys();
  const { innerLink } = parseLinkTokens(cleanedLink);
  const candidates = innerLink ? [cleanedLink, innerLink] : [cleanedLink];
  let lastErr = '';
  for (const candidateUrl of candidates) {
    const r = await fetchJson('/api/verify-link', { method: 'POST', body: buildVerifyPayload(candidateUrl, cleanEmail, verifyKeys) });
    if (r.ok && r.data?.success !== false) return { ...(typeof r.data === 'object' ? r.data : { result: r.rawText }), confirmedEmail: cleanEmail };
    lastErr = r.data?.message || r.data?.error || "Gagal verifikasi";
  }
  throw new Error(lastErr || 'Gagal memverifikasi tautan.');
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  
  let decoded;
  try { decoded = jwt.verify(token, JWT_SECRET); } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

  const { action, email, link: magicLink } = req.body;

  if (action === 'send') {
    try {
      await sendAmLink(email);
      res.json({ ok: true, message: 'Link terkirim' });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  } 
  
  else if (action === 'activate') {
    try {
      const { data: user } = await supabase.from('users').select('id, role, quota').eq('id', decoded.id).single();
      if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });
      if (user.role === 'USER' && user.quota <= 0) return res.status(403).json({ error: 'Kuota habis!' });

      const result = await verifyAmLink(magicLink, email);

      if (user.role === 'USER') {
        await supabase.from('users').update({ quota: user.quota - 1 }).eq('id', user.id);
      }
      res.json({ ok: true, message: 'Premium Berhasil Diaktifkan!', userData: result });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  }
};
