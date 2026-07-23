const fs = require('fs');
const path = require('path');

const scrapedData = JSON.parse(fs.readFileSync(path.join(__dirname, 'scraped_data.json'), 'utf8'));

const productsMap = {};

// SITEMAP URL Slugs for products:
const productSlugs = [
  'fral-fdnp-44', 'fral-fdnp-62', 'fral-fdnp-96', 'aquaria-slim-10p',
  'aquaria-s1-12p', 'aquaria-s1-14p', 'aquaria-s1-16p', 'aquaria-s1-20p',
  'aquaria-s1-24p', 'seccoprof-30p', 'seccoprof-40p', 'amf-18dm',
  'amf-30dm', 'amf-aqua-50', 'amf-20pd', 'amf-25pd', 'amf-45dm',
  'amf-35d-a', 'amf-50d-a', 'amf-jydh-30', 'amf-120dm', 'amf-cd-180l',
  'amf-60dmp', 'amf-138dmp', 'amf-ss-120l', 'amf-ss-180l', 'amf-jydh-60',
  'amf-ndf-100l-e', 'amf-gdhd-26l', 'amf-gdhd-36l', 'amf-gdhd-56l',
  'amf-250-ap', 'amf-350-ap', 'aquaria-s1-20p-ap', 'aquaria-s1-24p-ap',
  'amf-35d-a-ap', 'amf-50d-a-ap', 'amfah-a-10', 'amf-08hm', 'amf-13hm',
  'amf-24hm', 'amf-pdac18', 'amf-50-dmc', 'amf-50-dmc-ss'
];

scrapedData.forEach(item => {
  if (typeof item === 'string' && item.startsWith('Amfah Product:')) {
    // Extract title, category, description etc.
    const matchName = item.match(/Product Name:\s*([^.]+)/i);
    const matchCat = item.match(/Category:\s*([^.]+)/i);
    const matchDesc = item.match(/Description:\s*([^.]+)/i);
    const matchModel = item.match(/Model:\s*([^.]+)/i);

    // Try finding matching slug
    let matchedSlug = null;
    if (matchModel) {
      const modelClean = matchModel[1].trim().toLowerCase();
      if (productSlugs.includes(modelClean)) {
        matchedSlug = modelClean;
      }
    }

    if (!matchedSlug) {
      for (const slug of productSlugs) {
        if (item.toLowerCase().includes(slug)) {
          matchedSlug = slug;
          break;
        }
      }
    }

    if (matchedSlug) {
      if (!productsMap[matchedSlug]) {
        const name = matchName ? matchName[1].trim() : matchedSlug.toUpperCase();
        const category = matchCat ? matchCat[1].trim() : 'Dehumidifiers & Air Quality';
        const description = matchDesc ? matchDesc[1].trim() : '';

        productsMap[matchedSlug] = {
          id: matchedSlug,
          name: name,
          slug: matchedSlug,
          category: category,
          description: description,
          image: `https://amfah.com/products/${matchedSlug}.png`,
          link: `https://amfah.com/products/${matchedSlug}`
        };
      }
    }
  }
});

console.log('Extracted products count:', Object.keys(productsMap).length);
console.log('Sample product:', Object.values(productsMap)[0]);

fs.writeFileSync(path.join(__dirname, 'products.json'), JSON.stringify(Object.values(productsMap), null, 2));
console.log('Saved products.json successfully.');
