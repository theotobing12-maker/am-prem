const axios = require('axios');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';
const BASE_URL = "https://am.noxxyrorr.biz.id";

const fp = () => crypto.randomBytes(16).toString('hex');

function client(deviceFP, vipKey = null) {
    const headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/plain, */*",
        "Origin": BASE_URL,
        "Referer": `${BASE_URL}/`,
        "X-Device-FP": deviceFP,
    };
    if (vipKey) headers["X-VIP-Key"] = vipKey;

    return axios.create({
        baseURL: BASE_URL,
        timeout: 30000,
        headers,
        validateStatus: () => true,
    });
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(200).end();

    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    try { jwt.verify(token, JWT_SECRET); } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

    const { action, email, link: magicLink } = req.body;

    if (action === 'send') {
        try {
            const deviceFP = fp();
            const { data } = await client(deviceFP).post("/api/send-link", { email });
            
            if (!data?.ok) return res.status(400).json({ error: data?.message || "Gagal kirim link" });
            
            // Kita kirim cookie dan FP ke frontend biar bisa dipake pas verifikasi
            res.json({ ok: true, cookie: data.cookie, fp: deviceFP });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    } 
    else if (action === 'activate') {
        // Frontend harus ngirim cookie dan fp juga (kita akalin nanti di HTML)
        const { cookie, fp } = req.body; 
        
        try {
            const { data } = await client(fp).post("/api/verify-link", { 
                email, 
                magicLink, 
                cookie 
            });
            
            if (!data?.ok) return res.status(400).json({ error: data?.message || "Verifikasi gagal" });
            
            res.json({ ok: true, userData: data.userData });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    }
};
