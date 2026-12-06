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

    // 1. Cek Login User
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    
    let decoded;
    try { decoded = jwt.verify(token, JWT_SECRET); } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

    const { action, email, link: magicLink } = req.body;

    // 2. Endpoint Bikin Email Sementara (Temp Mail)
    if (action === 'create-temp-mail') {
        try {
            const url = `${BASE_URL}/api/tempgmail-create?key=${RIZKY_API_KEY}`;
            const { data } = await axios.get(url);
            res.json(data);
        } catch (e) {
            res.status(500).json({ error: 'Gagal bikin email sementara dari server API' });
        }
    } 
    
    // 3. Endpoint Cek Pesan Email Sementara
    else if (action === 'check-temp-mail') {
        try {
            const url = `${BASE_URL}/api/tempgmail-check?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}&wait=true`;
            const { data } = await axios.get(url);
            res.json(data);
        } catch (e) {
            res.status(500).json({ error: 'Gagal cek email sementara' });
        }
    }

    // 4. Endpoint Kirim Link Manual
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
    
    // 5. Endpoint Aktivasi Premium + Cek Kuota
    else if (action === 'activate') {
        try {
            // Ambil data user terbaru dari Supabase
            const { data: user } = await supabase.from('users').select('id, role, quota').eq('id', decoded.id).single();
            if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });

            // CEK KUOTA: Cuma ngeblokir kalau role-nya 'USER' dan kuotanya habis
            if (user.role === 'USER' && user.quota <= 0) {
                return res.status(403).json({ error: 'Kuota habis! Silakan tunggu besok atau upgrade VIP.' });
            }

            // Proses Aktivasi ke Rizkyrohan
            const url = `${BASE_URL}/api/am-verif2?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}&link=${encodeURIComponent(magicLink)}`;
            const { data } = await axios.get(url);
            
            if (data && data.status === true) {
                // Kalau sukses dan role-nya 'USER', potong kuotanya 1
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
