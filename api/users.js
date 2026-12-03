const { createClient } = require('@supabase/supabase-js');
const jwt = require('jsonwebtoken');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-negara';

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(200).end();

    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    
    let requester;
    try { requester = jwt.verify(token, JWT_SECRET); } 
    catch (e) { return res.status(401).json({ error: 'Invalid token' }); }

    if (requester.role !== 'OWNER' && requester.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Akses ditolak' });
    }

    if (req.method === 'GET') {
        const { data: users } = await supabase.from('users').select('id, username, role, quota');
        return res.json(users);
    }

    if (req.method === 'POST') {
        const { targetId, newRole } = req.body;
        if (requester.role === 'ADMIN' && newRole === 'ADMIN') {
            return res.status(403).json({ error: 'Admin tidak bisa mengangkat Admin' });
        }
        const { error } = await supabase.from('users').update({ role: newRole }).eq('id', targetId);
        if (error) return res.status(500).json({ error: 'Gagal update' });
        return res.json({ ok: true });
    }
};
