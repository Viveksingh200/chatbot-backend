const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');

const URL = 'https://amfah.com';
const OUTPUT_FILE = path.join(__dirname, 'scraped_data.json');

async function scrapeWebsite() {
  console.log(`Fetching data from ${URL}...`);
  try {
    const { data } = await axios.get(URL);
    const $ = cheerio.load(data);
    
    let textChunks = new Set(); // Use a Set to avoid duplicates

    // Extract all text and group into larger chunks
    let allText = $('body').text().replace(/\s+/g, ' ');
    
    // Simple sentence-based chunking
    const sentences = allText.split(/(?<=[.!?])\s+/);
    let currentChunk = "Amfah.com Information: ";
    
    for (const sentence of sentences) {
      if (currentChunk.length + sentence.length > 400) {
        textChunks.add(currentChunk.trim());
        currentChunk = "Amfah.com Information: " + sentence + " ";
      } else {
        currentChunk += sentence + " ";
      }
    }
    
    if (currentChunk.length > 30) {
      textChunks.add(currentChunk.trim());
    }

    const uniqueChunks = Array.from(textChunks);

    console.log(`Successfully scraped ${uniqueChunks.length} unique text chunks.`);

    // Save to JSON
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(uniqueChunks, null, 2));
    console.log(`Saved scraped data to ${OUTPUT_FILE}`);
    console.log('Restart the backend server for it to ingest the new data!');

  } catch (error) {
    console.error('Error scraping website:', error.message);
  }
}

scrapeWebsite();
