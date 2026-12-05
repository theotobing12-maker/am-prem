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

    // 1. Ambil Daftar User
    if (req.method === 'GET') {
        const { data: users } = await supabase.from('users').select('id, username, role, quota');
        return res.json(users);
    }

    // 2. Update Role User
    if (req.method === 'POST') {
        const { targetUsername, newRole } = req.body;

        if (!targetUsername || !newRole) {
            return res.status(400).json({ error: 'Data tidak lengkap' });
        }

        // Cek target user di database
        const { data: targetUser, error: findError } = await supabase
            .from('users')
            .select('role')
            .eq('username', targetUsername)
            .single();

        if (findError || !targetUser) {
            return res.status(404).json({ error: 'User tidak ditemukan' });
        }

        // Aturan: Tidak bisa ubah Owner
        if (targetUser.role === 'OWNER') {
            return res.status(400).json({ error: 'Tidak bisa mengubah Owner' });
        }

        // Aturan: Admin tidak bisa mengangkat Admin baru
        if (requester.role === 'ADMIN' && newRole === 'ADMIN') {
            return res.status(403).json({ error: 'Admin tidak bisa mengangkat Admin' });
        }

        // Proses update di database
        const { error: updateError } = await supabase
            .from('users')
            .update({ role: newRole })
            .eq('username', targetUsername);

        if (updateError) {
            return res.status(500).json({ error: updateError.message });
        }

        return res.json({ ok: true });
    }
};
