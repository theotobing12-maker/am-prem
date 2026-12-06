const axios = require('axios');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';
const BASE_URL = 'https://am.noxxyrorr.biz.id';
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// Generate Device Fingerprint (Sesuai aslinya)
const fp = () => crypto.randomBytes(16).toString('hex');

// Helper Request ke server noxxyrorr (Header & Origin disamain persis)
function client(deviceFP) {
    return axios.create({
        baseURL: BASE_URL,
        timeout: 30000,
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json, text/plain, */*",
            "Origin": BASE_URL,
            "Referer": `${BASE_URL}/`,
            "X-Device-FP": deviceFP,
        }
    });
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(200).end();

    // Cek Login User NEXORA
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    
    let decoded;
    try { decoded = jwt.verify(token, JWT_SECRET); } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

    const { action, email, link: magicLink, cookie, fp: deviceFP } = req.body;

    // 1. KIRIM EMAIL
    if (action === 'send') {
        try {
            const deviceFp = fp();
            // Sesuai aslinya: POST /api/send-link
            const { data } = await client(deviceFp).post("/api/send-link", { email });
            
            if (!data?.ok) return res.status(400).json({ error: data?.message || "Gagal kirim link" });

            // Simpan cookie & FP untuk dipakai di tahap verifikasi
            res.json({ ok: true, message: 'Link terkirim', cookie: data.cookie, fp: deviceFp });
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    } 
    
    // 2. AKTIVASI PREMIUM
    else if (action === 'activate') {
        try {
            const { data: user } = await supabase.from('users').select('id, role, quota').eq('id', decoded.id).single();
            if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });

            if (user.role === 'USER' && user.quota <= 0) {
                return res.status(403).json({ error: 'Kuota habis! Silakan tunggu besok atau upgrade VIP.' });
            }

            // Sesuai aslinya: POST /api/verify-link
            const { data } = await client(deviceFP).post("/api/verify-link", { 
                email, 
                magicLink, 
                cookie 
            });
            
            if (!data?.ok) return res.status(400).json({ error: data?.message || "Verifikasi gagal" });

            if (user.role === 'USER') {
                await supabase.from('users').update({ quota: user.quota - 1 }).eq('id', user.id);
            }

            res.json({ ok: true, message: 'Premium Berhasil Diaktifkan!', userData: data.userData });
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    }
};
