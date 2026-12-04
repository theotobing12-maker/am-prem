const express = require('express');
const cors = require('cors');
const bypassHandler = require('./api/bypass');

const app = express();
app.use(cors());
app.use(express.json());

// Jembatan biar Render bisa nembak file bypass.js lo
app.post('/api/bypass', (req, res) => bypassHandler(req, res));

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log(`Server jalan di port ${PORT}`));
