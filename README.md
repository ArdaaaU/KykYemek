# KYK Yemek Menüsü — GSB Manisa Kula

KYK yurdunda kalan öğrenciler için geliştirilmiş mobil uyumlu, PWA destekli günlük yemek ve kahvaltı menüsü rehberi.

## Özellikler

- **Bugünün Menüsü Kartı:** Açılışta günün ana yemeği, çorba/alternatif detayları ve kalori bilgisini gösterir.
- **Akıllı Saat Geçişi:** `12:30` öncesi Kahvaltı, `12:30` sonrası Akşam Yemeği sekmesini otomatik açar.
- **Aylık Takvim & Detay Penceresi:** Ayın tüm günlerini takvim üzerinde listeler; güne dokunulunca detayları açar.
- **Açık / Koyu Tema:** Sağ üstteki tema anahtarıyla aydınlık ve karanlık mod arasında geçiş yapılabilir.
- **Arka Plan Web Push Bildirimleri:** Cloudflare Workers + KV üzerinden her gün **09:00** ve **16:00**'da (TR saati) güncel menüyü site kapalıyken bile gönderir.
- **PWA & Çevrimdışı Destek:** `manifest.json` ve `sw.js` ile ana ekrana eklenebilir ve önbellekten çalışabilir.

## Klasör Yapısı

```text
kykyemek/
├── index.html
├── manifest.json
├── sw.js
├── menu.json
├── robots.txt
├── sitemap.xml
├── assets/
│   ├── css/styles.css
│   ├── js/app.js
│   └── icons/
└── push-worker/
    ├── src/index.js
    ├── wrangler.toml
    └── package.json
```
