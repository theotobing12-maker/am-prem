const axios = require('axios');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';
const RIZKY_API_KEY = 'rohanac2ee24514419dcd'; 
const BASE_URL = 'https://rizkyrohan.ai.id'; 
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(200).end();

    // Cek Login
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    
    let decoded;
    try { decoded = jwt.verify(token, JWT_SECRET); } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

    const { action, email, link: magicLink } = req.body;

    // 1. ENDPOINT BIKIN EMAIL SEMENTARA (FIXED)
    if (action === 'create-temp-mail') {
        try {
            const url = `${BASE_URL}/api/tempemail?key=${RIZKY_API_KEY}`;
            const { data } = await axios.get(url);
            
            // Perhatiin: Email ada di dalam data.result.email
            if (data && data.status === true && data.result && data.result.email) {
                res.json({ ok: true, email: data.result.email });
            } else {
                res.status(400).json({ error: 'API Rizkyrohan gagal bikin email' });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    } 
    
    // 2. ENDPOINT CEK EMAIL SEMENTARA
    else if (action === 'check-temp-mail') {
        try {
            const url = `${BASE_URL}/api/tempgmail-check?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}&wait=true`;
            const { data } = await axios.get(url);
            res.json(data);
        } catch (e) {
            res.status(500).json({ error: 'Gagal cek email' });
        }
    }

    // 3. ENDPOINT KIRIM EMAIL
    else if (action === 'send') {
        try {
            const url = `${BASE_URL}/api/am-send2?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}`;
            const { data } = await axios.get(url);
            
            if (data && data.status === true) {
                res.json({ ok: true, message: 'Link terkirim' });
            } else {
                res.status(400).json({ error: data?.result?.message || "Gagal kirim link" });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    } 
    
    // 4. ENDPOINT AKTIVASI PREMIUM + CEK KUOTA
    else if (action === 'activate') {
        try {
            const { data: user } = await supabase.from('users').select('id, role, quota').eq('id', decoded.id).single();
            if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });

            if (user.role === 'USER' && user.quota <= 0) {
                return res.status(403).json({ error: 'Kuota habis! Silakan tunggu besok atau upgrade VIP.' });
            }

            const url = `${BASE_URL}/api/am-verif2?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}&link=${encodeURIComponent(magicLink)}`;
            const { data } = await axios.get(url);
            
            if (data && data.status === true) {
                if (user.role === 'USER') {
                    await supabase.from('users').update({ quota: user.quota - 1 }).eq('id', user.id);
                }

                res.json({ ok: true, message: 'Premium Berhasil Diaktifkan!', userData: data.result });
            } else {
                res.status(400).json({ error: data?.result?.message || "Gagal verifikasi link" });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    }
};
