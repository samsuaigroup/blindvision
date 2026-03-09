const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const cors = require('cors');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Ma'lumotlar faylining yo'li
const DATA_FILE = path.join(__dirname, 'data', 'submissions.json');

// Fayl mavjudligini tekshirish va yaratish
async function ensureDataFile() {
    const dir = path.dirname(DATA_FILE);
    try {
        await fs.access(dir);
    } catch {
        await fs.mkdir(dir, { recursive: true });
    }
    
    try {
        await fs.access(DATA_FILE);
    } catch {
        await fs.writeFile(DATA_FILE, JSON.stringify([]));
    }
}

// So'rovnoma ma'lumotlarini saqlash
app.post('/api/submit', async (req, res) => {
    try {
        await ensureDataFile();
        
        const newSubmission = {
            id: Date.now(),
            timestamp: new Date().toISOString(),
            ...req.body
        };
        
        // Mavjud ma'lumotlarni o'qish
        const data = await fs.readFile(DATA_FILE, 'utf8');
        const submissions = JSON.parse(data);
        
        // Yangi ma'lumotni qo'shish
        submissions.push(newSubmission);
        
        // Faylga yozish
        await fs.writeFile(DATA_FILE, JSON.stringify(submissions, null, 2));
        
        res.status(200).json({ 
            success: true, 
            message: 'Ma\'lumotlar saqlandi',
            id: newSubmission.id
        });
    } catch (error) {
        console.error('Xatolik:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Xatolik yuz berdi' 
        });
    }
});

// Barcha ma'lumotlarni o'qish (admin uchun)
app.get('/api/submissions', async (req, res) => {
    try {
        await ensureDataFile();
        const data = await fs.readFile(DATA_FILE, 'utf8');
        const submissions = JSON.parse(data);
        res.status(200).json(submissions);
    } catch (error) {
        res.status(500).json({ error: 'Ma\'lumotlarni o\'qib bo\'lmadi' });
    }
});

// Bitta ma'lumotni o'qish
app.get('/api/submissions/:id', async (req, res) => {
    try {
        const data = await fs.readFile(DATA_FILE, 'utf8');
        const submissions = JSON.parse(data);
        const submission = submissions.find(s => s.id === parseInt(req.params.id));
        
        if (submission) {
            res.status(200).json(submission);
        } else {
            res.status(404).json({ error: 'Ma\'lumot topilmadi' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Xatolik yuz berdi' });
    }
});

// Ma'lumotlarni statistikasi
app.get('/api/stats', async (req, res) => {
    try {
        const data = await fs.readFile(DATA_FILE, 'utf8');
        const submissions = JSON.parse(data);
        
        const stats = {
            total: submissions.length,
            byVision: {},
            byPrice: {},
            byReady: {},
            byGender: {},
            averageAge: 0
        };
        
        let totalAge = 0;
        
        submissions.forEach(s => {
            // Ko'rish darajasi bo'yicha
            stats.byVision[s.vision] = (stats.byVision[s.vision] || 0) + 1;
            
            // Narx bo'yicha
            stats.byPrice[s.price] = (stats.byPrice[s.price] || 0) + 1;
            
            // Tayyorlik bo'yicha
            stats.byReady[s.ready] = (stats.byReady[s.ready] || 0) + 1;
            
            // Jins bo'yicha
            stats.byGender[s.gender] = (stats.byGender[s.gender] || 0) + 1;
            
            // Yosh
            totalAge += parseInt(s.age) || 0;
        });
        
        stats.averageAge = submissions.length ? (totalAge / submissions.length).toFixed(1) : 0;
        
        res.status(200).json(stats);
    } catch (error) {
        res.status(500).json({ error: 'Statistika hisoblanmadi' });
    }
});

// Admin panel (HTML)
app.get('/admin', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Blind Vision Admin</title>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
                body { font-family: Arial; background: #0a0f1e; color: #fff; padding: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                th, td { padding: 10px; text-align: left; border-bottom: 1px solid #444; }
                th { background: #4a90e2; }
                tr:hover { background: #1a1f2e; }
                .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin: 20px 0; }
                .stat-card { background: #141b2b; padding: 20px; border-radius: 10px; border: 1px solid #4a90e2; }
                .stat-card h3 { margin: 0 0 10px 0; color: #4a90e2; }
                .btn { background: #4a90e2; color: white; padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; }
                .btn:hover { background: #357abd; }
            </style>
        </head>
        <body>
            <h1>Blind Vision Admin Panel</h1>
            
            <div class="stats" id="stats"></div>
            
            <button class="btn" onclick="loadData()">🔄 Yangilash</button>
            <button class="btn" onclick="exportCSV()">📥 CSV yuklab olish</button>
            
            <table id="dataTable">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Sana</th>
                        <th>Ism</th>
                        <th>Yosh</th>
                        <th>Jins</th>
                        <th>Manzil</th>
                        <th>Ko'rish</th>
                        <th>Narx</th>
                        <th>Tayyorlik</th>
                        <th>Izoh</th>
                    </tr>
                </thead>
                <tbody id="tableBody"></tbody>
            </table>

            <script>
                async function loadData() {
                    const res = await fetch('/api/submissions');
                    const data = await res.json();
                    
                    // Table
                    const tbody = document.getElementById('tableBody');
                    tbody.innerHTML = data.map(item => \`
                        <tr>
                            <td>\${item.id}</td>
                            <td>\${new Date(item.timestamp).toLocaleString()}</td>
                            <td>\${item.name}</td>
                            <td>\${item.age}</td>
                            <td>\${item.gender}</td>
                            <td>\${item.location}</td>
                            <td>\${item.vision}</td>
                            <td>\${item.price}</td>
                            <td>\${item.ready}</td>
                            <td>\${item.comment || '-'}</td>
                        </tr>
                    \`).join('');
                    
                    // Stats
                    const statsRes = await fetch('/api/stats');
                    const stats = await statsRes.json();
                    
                    document.getElementById('stats').innerHTML = \`
                        <div class="stat-card">
                            <h3>Jami so'rovnomalar</h3>
                            <p style="font-size: 24px;">\${stats.total}</p>
                        </div>
                        <div class="stat-card">
                            <h3>O'rtacha yosh</h3>
                            <p style="font-size: 24px;">\${stats.averageAge}</p>
                        </div>
                        <div class="stat-card">
                            <h3>Ko'rish darajasi</h3>
                            <p>Butkul: \${stats.byVision.butkul || 0}</p>
                            <p>Qisman: \${stats.byVision.qisman || 0}</p>
                        </div>
                        <div class="stat-card">
                            <h3>Narx bo'yicha</h3>
                            <p>Qulay: \${stats.byPrice.qulay || 0}</p>
                            <p>Qimmat: \${stats.byPrice.qimmat || 0}</p>
                            <p>Boshqa: \${stats.byPrice.boshqa || 0}</p>
                        </div>
                    \`;
                }
                
                function exportCSV() {
                    window.location.href = '/api/submissions?format=csv';
                }
                
                loadData();
                setInterval(loadData, 30000); // 30 sekundda yangilash
            </script>
        </body>
        </html>
    `);
});

// CSV export
app.get('/api/submissions', async (req, res) => {
    if (req.query.format === 'csv') {
        try {
            const data = await fs.readFile(DATA_FILE, 'utf8');
            const submissions = JSON.parse(data);
            
            let csv = 'ID,Sana,Ism,Yosh,Jins,Manzil,Ko\'rish,Narx,Tayyorlik,Izoh\n';
            
            submissions.forEach(s => {
                csv += \`\${s.id},\${s.timestamp},\${s.name},\${s.age},\${s.gender},\${s.location},\${s.vision},\${s.price},\${s.ready},\${s.comment || ''}\n\`;
            });
            
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', 'attachment; filename=blindvision_data.csv');
            res.status(200).send(csv);
        } catch (error) {
            res.status(500).send('Xatolik yuz berdi');
        }
    }
});

// Frontendni serve qilish
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    ensureDataFile();
});
