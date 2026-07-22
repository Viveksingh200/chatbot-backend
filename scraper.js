const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');

const OUTPUT_FILE = path.join(__dirname, 'scraped_data.json');
const CACHE_FILE = path.join(__dirname, 'vector_cache.json');

// Delay between requests to be respectful
const DELAY_MS = 500;

// All URLs from the Amfah sitemap
const SITEMAP_URLS = [
  // Main pages
  'https://amfah.com',
  'https://amfah.com/about',
  'https://amfah.com/products',
  'https://amfah.com/contact',

  // Category pages
  'https://amfah.com/industrial-dehumidifiers',
  'https://amfah.com/home-dehumidifiers',
  'https://amfah.com/humidifiers',
  'https://amfah.com/air-purifiers',
  'https://amfah.com/air-to-water',
  'https://amfah.com/portable-ac',

  // Individual product pages
  'https://amfah.com/products/fral-fdnp-44',
  'https://amfah.com/products/fral-fdnp-62',
  'https://amfah.com/products/fral-fdnp-96',
  'https://amfah.com/products/aquaria-slim-10p',
  'https://amfah.com/products/aquaria-s1-12p',
  'https://amfah.com/products/aquaria-s1-14p',
  'https://amfah.com/products/aquaria-s1-16p',
  'https://amfah.com/products/aquaria-s1-20p',
  'https://amfah.com/products/aquaria-s1-24p',
  'https://amfah.com/products/seccoprof-30p',
  'https://amfah.com/products/seccoprof-40p',
  'https://amfah.com/products/amf-18dm',
  'https://amfah.com/products/amf-30dm',
  'https://amfah.com/products/amf-aqua-50',
  'https://amfah.com/products/amf-20pd',
  'https://amfah.com/products/amf-25pd',
  'https://amfah.com/products/amf-45dm',
  'https://amfah.com/products/amf-35d-a',
  'https://amfah.com/products/amf-50d-a',
  'https://amfah.com/products/amf-jydh-30',
  'https://amfah.com/products/amf-120dm',
  'https://amfah.com/products/amf-cd-180l',
  'https://amfah.com/products/amf-60dmp',
  'https://amfah.com/products/amf-138dmp',
  'https://amfah.com/products/amf-ss-120l',
  'https://amfah.com/products/amf-ss-180l',
  'https://amfah.com/products/amf-jydh-60',
  'https://amfah.com/products/amf-ndf-100l-e',
  'https://amfah.com/products/amf-gdhd-26l',
  'https://amfah.com/products/amf-gdhd-36l',
  'https://amfah.com/products/amf-gdhd-56l',
  'https://amfah.com/products/amf-250-ap',
  'https://amfah.com/products/amf-350-ap',
  'https://amfah.com/products/aquaria-s1-20p-ap',
  'https://amfah.com/products/aquaria-s1-24p-ap',
  'https://amfah.com/products/amf-35d-a-ap',
  'https://amfah.com/products/amf-50d-a-ap',
  'https://amfah.com/products/amfah-a-10',
  'https://amfah.com/products/amf-08hm',
  'https://amfah.com/products/amf-13hm',
  'https://amfah.com/products/amf-24hm',
  'https://amfah.com/products/amf-pdac18',
  'https://amfah.com/products/amf-50-dmc',
  'https://amfah.com/products/amf-50-dmc-ss',

  // Industry pages
  'https://amfah.com/industries',
  'https://amfah.com/industries/pharmaceutical-industry',
  'https://amfah.com/industries/warehouses',
  'https://amfah.com/industries/hospitals',
  'https://amfah.com/industries/hotels',
  'https://amfah.com/industries/cold-storage',
  'https://amfah.com/industries/data-centers',
  'https://amfah.com/industries/manufacturing-plants',

  // Blog pages
  'https://amfah.com/blogs',
  'https://amfah.com/blogs/what-does-monsoon-humidity-actually-do-to-wooden-furniture',
  'https://amfah.com/blogs/why-industrial-dehumidifiers-are-essential-during-indias-monsoon',
  'https://amfah.com/blogs/amfah-india-patented-humidity-air-quality-solutions',
  'https://amfah.com/blogs/importance-of-humidity-control-in-pharma',
  'https://amfah.com/blogs/how-dehumidifiers-prevent-warehouse-packaging-collapse',
  'https://amfah.com/blogs/choosing-home-dehumidifier-guide',
  'https://amfah.com/blogs/atmospheric-water-generation-science',
  'https://amfah.com/blogs/best-dehumidifier-for-home-india-buying-guide',
  'https://amfah.com/blogs/why-every-gym-and-spa-needs-commercial-dehumidifier',
  'https://amfah.com/blogs/why-humidity-control-is-essential-in-the-leather-industry',

  // News pages
  'https://amfah.com/news',
  'https://amfah.com/news/amfah-india-patented-humidity-air-quality-solutions',
  'https://amfah.com/news/amfah-india-dehumidifiers-covid-19-hospitals-bmc',
  'https://amfah.com/news/control-humidity-dental-clinic-covid-19-spread',
];

/**
 * Determine the page type and prefix tag based on URL path.
 */
function getPageTag(url) {
  const urlObj = new URL(url);
  const pathname = urlObj.pathname;

  if (pathname.startsWith('/products/') && pathname !== '/products') {
    const slug = pathname.replace('/products/', '').toUpperCase();
    return `Amfah Product: ${slug} —`;
  }
  if (pathname === '/products' || pathname === '/industrial-dehumidifiers' ||
      pathname === '/home-dehumidifiers' || pathname === '/humidifiers' ||
      pathname === '/air-purifiers' || pathname === '/air-to-water' ||
      pathname === '/portable-ac') {
    return 'Amfah Category:';
  }
  if (pathname.startsWith('/blogs/')) {
    return 'Amfah Blog:';
  }
  if (pathname.startsWith('/news/')) {
    return 'Amfah News:';
  }
  if (pathname.startsWith('/industries/')) {
    return 'Amfah Industry:';
  }
  return 'Amfah Info:';
}

/**
 * Extract JSON-LD structured data (product schema) from the page.
 * Next.js embeds rich product info here even when the body is client-rendered.
 */
function extractJsonLd($) {
  const results = [];
  $('script[type="application/ld+json"]').each(function () {
    try {
      const data = JSON.parse($(this).html());
      if (data['@type'] === 'Product') {
        let text = `Product Name: ${data.name || 'N/A'}`;
        if (data.description) text += `. Description: ${data.description}`;
        if (data.category) text += `. Category: ${data.category}`;
        if (data.brand && data.brand.name) text += `. Brand: ${data.brand.name}`;
        if (data.model) text += `. Model: ${data.model}`;
        results.push(text);
      }
    } catch (e) {
      // ignore parse errors
    }
  });
  return results;
}

/**
 * Extract text from Next.js React SSR hidden streaming containers.
 * Next.js uses <div hidden id="S:0"> etc. to stream React components,
 * which contain the actual page content but are invisible to naive parsers.
 */
function extractHiddenSsrContent($) {
  let text = '';
  // Next.js SSR streaming puts content in <div hidden id="S:...">
  $('div[hidden]').each(function () {
    const clone = $(this).clone();
    // Remove scripts, styles, SVGs from the clone
    clone.find('script, style, svg, noscript, link, meta').remove();
    // Remove navigation elements within
    clone.find('nav, header, footer').remove();
    const t = clone.text().replace(/\s+/g, ' ').trim();
    if (t.length > 30) {
      text += ' ' + t;
    }
  });
  return text.trim();
}

/**
 * Extract <meta> description and <title> for additional context.
 */
function extractMetaInfo($) {
  const parts = [];
  const title = $('title').text().trim();
  if (title) parts.push(`Page Title: ${title}`);
  const desc = $('meta[name="description"]').attr('content');
  if (desc) parts.push(`Description: ${desc}`);
  const ogDesc = $('meta[property="og:description"]').attr('content');
  if (ogDesc && ogDesc !== desc) parts.push(`Summary: ${ogDesc}`);
  return parts.join('. ');
}

/**
 * Extract clean text from visible body content (non-hidden elements).
 */
function extractVisibleBodyText($) {
  const clone = $('body').clone();
  // Remove noise
  clone.find('script, style, noscript, nav, footer, header, svg, iframe, link, meta').remove();
  clone.find('[style*="display:none"], [style*="display: none"]').remove();
  // Remove the hidden SSR containers (handled separately)
  clone.find('div[hidden]').remove();
  const text = clone.text().replace(/\s+/g, ' ').trim();
  return text;
}

/**
 * Split text into chunks of roughly `maxLen` characters,
 * trying to break at sentence boundaries.
 */
function chunkText(text, tag, maxLen = 500) {
  const chunks = [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  let currentChunk = tag + ' ';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (currentChunk.length + trimmed.length > maxLen) {
      if (currentChunk.length > tag.length + 20) {
        chunks.push(currentChunk.trim());
      }
      currentChunk = tag + ' ' + trimmed + ' ';
    } else {
      currentChunk += trimmed + ' ';
    }
  }

  if (currentChunk.length > tag.length + 20) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

/**
 * Fetch and scrape a single URL with multiple extraction strategies.
 */
async function scrapePage(url) {
  try {
    const { data } = await axios.get(url, {
      timeout: 15000,
      headers: {
        'User-Agent': 'AmfahChatbot/1.0 (internal product scraper)',
      },
    });
    const $ = cheerio.load(data);
    const tag = getPageTag(url);
    const allChunks = [];

    // Strategy 1: Extract JSON-LD structured data (best for product pages)
    const jsonLdTexts = extractJsonLd($);

    // Strategy 2: Extract meta info (title, description)
    const metaInfo = extractMetaInfo($);

    // Strategy 3: Extract hidden SSR content (Next.js streaming containers)
    const ssrText = extractHiddenSsrContent($);

    // Strategy 4: Extract visible body text
    const visibleText = extractVisibleBodyText($);

    // Combine all extracted text, prioritizing structured data
    let combinedText = '';
    if (jsonLdTexts.length > 0) {
      combinedText += jsonLdTexts.join('. ') + '. ';
    }
    if (metaInfo) {
      combinedText += metaInfo + '. ';
    }
    if (ssrText) {
      combinedText += ssrText + ' ';
    }
    if (visibleText && visibleText.length > 30) {
      combinedText += visibleText + ' ';
    }

    // Clean up
    combinedText = combinedText.replace(/\s+/g, ' ').trim();

    if (combinedText.length > 30) {
      const chunks = chunkText(combinedText, tag);
      allChunks.push(...chunks);
    }

    return allChunks;
  } catch (error) {
    console.error(`  ✗ Failed to scrape ${url}: ${error.message}`);
    return [];
  }
}

/**
 * Sleep utility
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Main scraping function — crawls all sitemap URLs.
 */
async function scrapeAllPages() {
  console.log(`\n🔍 Starting Amfah sitemap scraper (v2 — SSR + JSON-LD aware)...`);
  console.log(`   ${SITEMAP_URLS.length} URLs to crawl\n`);

  const allChunks = [];
  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < SITEMAP_URLS.length; i++) {
    const url = SITEMAP_URLS[i];
    const progress = `[${i + 1}/${SITEMAP_URLS.length}]`;
    process.stdout.write(`${progress} Scraping ${url}...`);

    const chunks = await scrapePage(url);

    if (chunks.length > 0) {
      allChunks.push(...chunks);
      console.log(` ✓ ${chunks.length} chunks`);
      successCount++;
    } else {
      console.log(` ✗ no data`);
      failCount++;
    }

    // Rate limit
    if (i < SITEMAP_URLS.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  // Deduplicate
  const uniqueChunks = [...new Set(allChunks)];

  console.log(`\n📊 Scraping complete!`);
  console.log(`   ✓ ${successCount} pages scraped successfully`);
  console.log(`   ✗ ${failCount} pages failed`);
  console.log(`   📝 ${uniqueChunks.length} unique text chunks extracted`);

  const productChunks = uniqueChunks.filter(c => c.startsWith('Amfah Product:'));
  console.log(`   🏷️  ${productChunks.length} product-specific chunks`);

  // Show a sample product chunk
  if (productChunks.length > 0) {
    console.log(`\n📋 Sample product chunk:`);
    console.log(`   ${productChunks[0].substring(0, 250)}...`);
  }

  // Save to JSON
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(uniqueChunks, null, 2));
  console.log(`\n💾 Saved scraped data to ${OUTPUT_FILE}`);

  // Delete stale vector cache
  if (fs.existsSync(CACHE_FILE)) {
    fs.unlinkSync(CACHE_FILE);
    console.log(`🗑️  Deleted old vector_cache.json (will regenerate on server restart)`);
  }

  console.log(`\n✅ Done! Restart the backend server to ingest the new data.\n`);
}

scrapeAllPages();
