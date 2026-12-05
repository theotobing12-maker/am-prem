const axios = require('axios');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';
const RIZKY_API_KEY = 'rohanac2ee24514419dcd'; 
const BASE_URL = 'https://rizkyrohan.ai.id'; // URL dari dokumentasi lo

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(200).end();

    // Cek Login
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    try { jwt.verify(token, JWT_SECRET); } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

    const { action, email, link: magicLink } = req.body;

    // 1. ENDPOINT KIRIM EMAIL
    if (action === 'send') {
        try {
            const url = `${BASE_URL}/api/am-send2?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}`;
            const { data } = await axios.get(url);
            
            // API Rizkyrohan balikin "status: true" kalau sukses
            if (data && data.status === true) {
                res.json({ ok: true, message: 'Link terkirim' });
            } else {
                res.status(400).json({ error: data?.result?.message || "Gagal kirim link" });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    } 
    // 2. ENDPOINT AKTIVASI PREMIUM
    else if (action === 'activate') {
        try {
            const url = `${BASE_URL}/api/am-verif2?key=${RIZKY_API_KEY}&email=${encodeURIComponent(email)}&link=${encodeURIComponent(magicLink)}`;
            const { data } = await axios.get(url);
            
            if (data && data.status === true) {
                res.json({ ok: true, message: 'Premium Berhasil Diaktifkan!', userData: data.result });
            } else {
                res.status(400).json({ error: data?.result?.message || "Gagal verifikasi link" });
            }
        } catch (e) {
            res.status(500).json({ error: 'Koneksi ke server API gagal' });
        }
    }
};
