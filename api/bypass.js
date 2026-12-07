const axios = require('axios');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';
const BASE_URL = 'https://api.theresav.eu';
// UDAH GW GANTI JADI THERESAV
const THERESAV_API_KEY = process.env.THERESAV_API_KEY || 'th_live_usr_6f978fd9-322'; 
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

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
            const url = `${BASE_URL}/api/premium/alightmotion/send`;
            const { data } = await axios.post(url, { email }, {
                headers: { 'x-apikey': THERESAV_API_KEY }
            });
            
            if (data && data.status === true) {
                res.json({ ok: true, message: 'Link terkirim' });
            } else {
                res.status(400).json({ error: data?.error || data?.message || "Gagal kirim link" });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal', detail: e.response?.data || e.message });
        }
    } 
    
    else if (action === 'activate') {
        try {
            const { data: user } = await supabase.from('users').select('id, role, quota').eq('id', decoded.id).single();
            if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });

            if (user.role === 'USER' && user.quota <= 0) {
                return res.status(403).json({ error: 'Kuota habis! Silakan tunggu besok atau upgrade VIP.' });
            }

            const url = `${BASE_URL}/api/premium/alightmotion/verify`;
            const { data } = await axios.post(url, { 
                email, 
                link: magicLink 
            }, {
                headers: { 'x-apikey': THERESAV_API_KEY }
            });
            
            if (data && data.status === true) {
                if (user.role === 'USER') {
                    await supabase.from('users').update({ quota: user.quota - 1 }).eq('id', user.id);
                }
                res.json({ ok: true, message: 'Premium Berhasil Diaktifkan!', userData: data.result || data });
            } else {
                res.status(400).json({ error: data?.error || data?.message || "Gagal verifikasi link" });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal', detail: e.response?.data || e.message });
        }
    }
};
