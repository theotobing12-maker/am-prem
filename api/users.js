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

    // GET: Ambil daftar user & request approval
    if (req.method === 'GET') {
        const { data: users } = await supabase.from('users').select('id, username, role, quota');
        const { data: requests } = await supabase.from('vip_requests').select('*').eq('status', 'PENDING');
        return res.json({ users, requests: requests || [] });
    }

    // POST: Update Role
    if (req.method === 'POST') {
        const { action, targetUsername, newRole, requestId } = req.body;

        // 1. APPROVE / REJECT DARI OWNER
        if (action === 'approve' || action === 'reject') {
            if (requester.role !== 'OWNER') return res.status(403).json({ error: 'Hanya Owner yang bisa approve' });
            
            const { data: reqData } = await supabase.from('vip_requests').select('*').eq('id', requestId).single();
            if (!reqData) return res.status(404).json({ error: 'Request tidak ada' });

            if (action === 'approve') {
                await supabase.from('users').update({ role: 'VIP', quota: 9999 }).eq('username', reqData.target_username);
            }
            await supabase.from('vip_requests').update({ status: action === 'approve' ? 'APPROVED' : 'REJECTED' }).eq('id', requestId);
            return res.json({ ok: true });
        }

        // 2. UPDATE ROLE MANUAL
        if (!targetUsername || !newRole) return res.status(400).json({ error: 'Data tidak lengkap' });

        const { data: targetUser } = await supabase.from('users').select('role').eq('username', targetUsername).single();
        if (!targetUser) return res.status(404).json({ error: 'User tidak ditemukan' });
        if (targetUser.role === 'OWNER') return res.status(400).json({ error: 'Tidak bisa mengubah Owner' });

        // Kalau ADMIN mau ngangkat VIP, masukin ke antrean (nggak langsung berubah)
        if (requester.role === 'ADMIN' && newRole === 'VIP') {
            await supabase.from('vip_requests').insert([{ admin_username: requester.username, target_username: targetUsername }]);
            return res.json({ ok: true, message: 'Request VIP terkirim ke Owner untuk disetujui.' });
        }

        if (requester.role === 'ADMIN' && newRole === 'ADMIN') {
            return res.status(403).json({ error: 'Admin tidak bisa mengangkat Admin' });
        }

        const { error } = await supabase.from('users').update({ role: newRole, quota: newRole === 'USER' ? 5 : 9999 }).eq('username', targetUsername);
        if (error) return res.status(500).json({ error: error.message });
        
        return res.json({ ok: true, message: 'User berhasil diupdate' });
    }
};
