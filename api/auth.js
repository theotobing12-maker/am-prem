const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(200).end();

    if (req.method === 'GET' && req.query.action === 'me') {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) return res.status(401).json({ error: 'No token' });
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            const { data: user } = await supabase.from('users').select('*').eq('id', decoded.id).single();
            return res.json(user);
        } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }
    }

    if (req.method === 'POST') {
        const { action, username, password } = req.body;

        if (action === 'register') {
            const hash = await bcrypt.hash(password, 10);
            // Kita tangkap data dan error dari Supabase
            const { data, error } = await supabase.from('users').insert([{ username, password: hash }]).select();
            
            if (error) {
                // Kirim pesan error asli dari database biar kita tau penyebabnya
                return res.status(400).json({ error: "DB Error: " + error.message });
            }
            
            return res.json({ ok: true, message: 'Berhasil daftar' });
        }

        if (action === 'login') {
            const { data: user, error } = await supabase.from('users').select('*').eq('username', username).single();
            
            if (error || !user) return res.status(401).json({ error: 'User tidak ditemukan' });
            
            const isMatch = (password === user.password) || (await bcrypt.compare(password, user.password));
            if (!isMatch) return res.status(401).json({ error: 'Password salah' });
            
            const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
            return res.json({ ok: true, token, user: { id: user.id, username: user.username, role: user.role, quota: user.quota } });
        }
    }
};
