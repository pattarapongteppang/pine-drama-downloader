
const express = require('express');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function isPrivate(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    return p[0] === 10 ||
      p[0] === 127 ||
      p[0] === 0 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      p[0] >= 224;
  }
  return ip === '::1' ||
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe80:');
}

async function safeUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('URL ไม่ถูกต้อง');
  }

  if (!['http:', 'https:'].includes(u.protocol)) {
    throw new Error('รองรับเฉพาะ HTTP และ HTTPS');
  }

  if (u.username || u.password) {
    throw new Error('ไม่รองรับ URL ที่ฝังข้อมูลล็อกอิน');
  }

  const host = u.hostname.toLowerCase();

  if (host === 'localhost' || host.endsWith('.local')) {
    throw new Error('ไม่อนุญาตให้เรียก URL ภายในเครื่อง');
  }

  const ips = await dns.lookup(host, { all: true }).catch(() => []);

  if (!ips.length || ips.some(x => isPrivate(x.address))) {
    throw new Error('ไม่สามารถตรวจสอบปลายทางได้อย่างปลอดภัย');
  }

  return u;
}

async function fetchUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 PineDramaInspector/2.0'
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

// ตรวจสอบลิงก์
app.post('/api/inspect', async (req, res) => {
  try {
    const raw = String(req.body.url || '').trim();

    if (!raw) {
      return res.status(400).json({
        error: 'กรุณาวางลิงก์ก่อน'
      });
    }

    const url = await safeUrl(raw);
    const response = await fetchUrl(url.toString());

    const finalUrl = response.url || url.toString();
    const type = (
      response.headers.get('content-type') || ''
    ).toLowerCase();

    const isTikTok = /(^|\.)tiktok\.com$/i.test(url.hostname);

    const result = {
      ok: response.ok,
      status: response.status,
      contentType: type,
      finalUrl,
      isTikTok,
      kind: 'page',
      title: null,
      author: null,
      thumbnail: null,
      downloadable: false,
      episodes: [],
      message: ''
    };

    if (
      type.startsWith('video/') ||
      /application\/(octet-stream|mp4)/.test(type)
    ) {
      result.kind = 'video';
      result.downloadable = true;
      result.message = 'พบไฟล์วิดีโอโดยตรง';
    } else if (type.includes('text/html')) {

      if (isTikTok) {
        try {
          const api =
            'https://www.tiktok.com/oembed?url=' +
            encodeURIComponent(finalUrl);

          const meta = await fetchUrl(api);

          if (meta.ok) {
            const data = await meta.json();

            result.title = data.title || null;
            result.author = data.author_name || null;
            result.thumbnail = data.thumbnail_url || null;
          }
        } catch (e) {
          // ข้อมูลสาธารณะอาจไม่สามารถเข้าถึงได้
        }

        result.message = result.title
          ? 'พบข้อมูลวิดีโอสาธารณะบางส่วน แต่ยังไม่มีรายการตอนหรือไฟล์ดาวน์โหลด'
          : 'เข้าถึงหน้า TikTok ได้ แต่ไม่พบข้อมูลตอนหรือไฟล์วิดีโอโดยตรง';

      } else {
        result.message = 'พบหน้าเว็บไซต์ แต่ไม่ใช่ไฟล์วิดีโอ';
      }

    } else {
      result.message = 'ชนิดข้อมูลนี้ไม่ใช่วิดีโอที่ดาวน์โหลดได้';
    }

    if (!response.ok) {
      result.message = 'HTTP ' + response.status;
    }

    res.json(result);

  } catch (error) {
    res.status(400).json({
      error: error.message || 'ตรวจสอบลิงก์ไม่สำเร็จ'
    });
  }
});

// ดาวน์โหลดไฟล์วิดีโอโดยตรงที่ได้รับอนุญาต
app.post('/api/download', async (req, res) => {
  try {
    const url = await safeUrl(
      String(req.body.url || '').trim()
    );

    const response = await fetchUrl(url.toString());

    const type = (
      response.headers.get('content-type') || ''
    ).toLowerCase();

    if (
      !response.ok ||
      !(
        type.startsWith('video/') ||
        /application\/(octet-stream|mp4)/.test(type)
      )
    ) {
      return res.status(400).json({
        error: 'ไม่พบไฟล์วิดีโอโดยตรงที่ดาวน์โหลดได้'
      });
    }

    res.setHeader('Content-Type', type);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="video-download.mp4"'
    );

    if (response.body) {
      require('stream')
        .Readable
        .fromWeb(response.body)
        .pipe(res);
    } else {
      res.status(502).end();
    }

  } catch (error) {
    res.status(400).json({
      error: error.message || 'ดาวน์โหลดไม่สำเร็จ'
    });
  }
});

const port = process.env.PORT || 3000;

app.listen(port, '0.0.0.0', () => {
  console.log('Pine Drama server running on ' + port);
});
