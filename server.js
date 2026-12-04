const express = require('express');
const path = require('path');
const { URL } = require('url');
const app = express();
app.use(express.json({limit:'1mb'}));
app.use(express.static(path.join(__dirname,'public')));
const allowed = (raw) => {
  const u = new URL(raw);
  if (!['http:','https:'].includes(u.protocol)) throw new Error('รองรับเฉพาะ HTTP/HTTPS');
  if (['localhost','127.0.0.1','0.0.0.0'].includes(u.hostname) || u.hostname.endsWith('.local')) throw new Error('ไม่อนุญาตให้เรียก URL ภายในเครื่อง');
  return u;
};
app.post('/api/inspect', async (req,res) => {
  try {
    const u = allowed(req.body.url);
    // A pasted page URL is not assumed to expose episode metadata.
    // This endpoint validates reachability only; it does not bypass app protections.
    const r = await fetch(u, {method:'GET', redirect:'follow', signal:AbortSignal.timeout(12000),
      headers:{'User-Agent':'PineDownloader/1.0'}});
    const type = r.headers.get('content-type') || '';
    res.json({ok:r.ok, status:r.status, contentType:type, finalUrl:r.url,
      message: type.includes('video') ? 'พบ URL ที่ตอบกลับเป็นไฟล์วิดีโอ สามารถเพิ่มเป็นแหล่งดาวน์โหลดได้' :
      'เข้าถึงหน้าเว็บได้ แต่ไม่พบข้อมูลตอน/ไฟล์วิดีโอโดยตรง ต้องใช้รายการ URL ของไฟล์ที่ได้รับอนุญาตหรือ API ทางการ'});
  } catch(e) { res.status(400).json({error:e.message || 'ตรวจสอบ URL ไม่สำเร็จ'}); }
});
app.post('/api/download', async (req,res) => {
  try {
    const u = allowed(req.body.url);
    const r = await fetch(u, {redirect:'follow', signal:AbortSignal.timeout(30000),
      headers:{'User-Agent':'PineDownloader/1.0'}});
    if (!r.ok) return res.status(502).json({error:`แหล่งไฟล์ตอบกลับ ${r.status}`});
    const type = r.headers.get('content-type') || '';
    if (!(type.startsWith('video/') || type.includes('application/octet-stream'))) {
      return res.status(415).json({error:'URL นี้ไม่ใช่ไฟล์วิดีโอโดยตรง ไม่สามารถดาวน์โหลดเป็นวิดีโอได้'});
    }
    const name = (req.body.name || 'episode').replace(/[^a-zA-Z0-9ก-๙_-]/g,'_').slice(0,80);
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Disposition', `attachment; filename="${name}.mp4"`);
    if (r.body) {
      const {Readable} = require('stream');
      Readable.fromWeb(r.body).pipe(res);
    } else res.status(502).end();
  } catch(e) { if(!res.headersSent) res.status(400).json({error:e.message || 'ดาวน์โหลดไม่สำเร็จ'}); }
});
const port = process.env.PORT || 3000;
app.listen(port, ()=>console.log(`Pine Downloader running on http://localhost:${port}`));
