const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');

const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));

async function verifyAndFixImages() {
  console.log(`Verifying image URLs for ${products.length} products...`);
  
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    try {
      // Check head of direct image
      const res = await axios.head(p.image, { timeout: 5000 });
      if (res.status === 200 && res.headers['content-type'] && res.headers['content-type'].includes('image')) {
        console.log(`[OK] ${p.slug}: ${p.image}`);
        continue;
      }
    } catch (e) {
      console.log(`[FAIL Direct] ${p.slug}: ${p.image} - ${e.message}`);
    }

    // Direct image failed, scrape page for product image src
    try {
      const pageRes = await axios.get(p.link, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        timeout: 10000
      });
      const $ = cheerio.load(pageRes.data);
      
      let foundImg = null;
      $('img').each((_, el) => {
        const src = $(el).attr('src');
        if (src && (src.includes('/products/') || src.includes(p.slug)) && !src.includes('logo') && !src.includes('patent')) {
          foundImg = src;
        }
      });

      if (foundImg) {
        if (!foundImg.startsWith('http')) {
          foundImg = 'https://amfah.com' + (foundImg.startsWith('/') ? '' : '/') + foundImg;
        }
        p.image = foundImg;
        console.log(`[FIXED Page Scrape] ${p.slug}: ${p.image}`);
      } else {
        // Fallback default image if not found
        p.image = 'https://amfah.com/images/amfah-logo.png';
        console.log(`[FALLBACK Logo] ${p.slug}`);
      }
    } catch (err) {
      console.error(`[ERR Page Scrape] ${p.slug}: ${err.message}`);
      p.image = 'https://amfah.com/images/amfah-logo.png';
    }
  }

  fs.writeFileSync(path.join(__dirname, 'products.json'), JSON.stringify(products, null, 2));
  console.log('Finished updating products.json with verified image URLs.');
}

verifyAndFixImages();
