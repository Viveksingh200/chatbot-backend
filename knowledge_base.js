require('dotenv').config();
const { GoogleGenAI } = require('@google/genai');
const fs = require('fs');
const path = require('path');

const ai = new GoogleGenAI({});

// Dummy knowledge base for fallback
const dummyFacts = [
  "Amfah provides premium dehumidifiers, air purifiers, and humidifiers for homes and commercial spaces.",
  "The Amfah AM-150 dehumidifier comes with a comprehensive 10-year warranty that covers the compressor and all electronic parts.",
  "Amfah offers free shipping on all orders over $500. Standard shipping takes 3-5 business days.",
  "Amfah's customer support can be reached at support@amfah.com or by calling 1-800-555-AMFA.",
  "The PureAir HEPA filter series removes 99.97% of airborne particles, including dust, pollen, and pet dander.",
  "Amfah's return policy allows returns within 30 days of purchase, provided the product is in its original packaging."
];

// In-memory vector database
let vectorDb = [];

// Helper function to calculate Cosine Similarity between two vectors
function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Get embedding for a text string using Gemini
async function getEmbedding(text) {
  const response = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: text,
  });
  return response.embeddings[0].values;
}

// Initialize the knowledge base by embedding all facts
async function initializeKnowledgeBase() {
  const cachePath = path.join(__dirname, 'vector_cache.json');
  if (fs.existsSync(cachePath)) {
    console.log('Found vector_cache.json, loading pre-computed embeddings...');
    try {
      vectorDb = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      console.log(`Knowledge base initialized with ${vectorDb.length} facts from cache.`);
      return;
    } catch (e) {
      console.error('Error reading cache:', e);
    }
  }

  let factsToEmbed = dummyFacts;
  
  const scrapedFilePath = path.join(__dirname, 'scraped_data.json');
  if (fs.existsSync(scrapedFilePath)) {
    console.log('Found scraped_data.json, loading real data...');
    try {
      const scrapedData = JSON.parse(fs.readFileSync(scrapedFilePath, 'utf8'));
      if (Array.isArray(scrapedData) && scrapedData.length > 0) {
        factsToEmbed = scrapedData;
      }
    } catch (e) {
      console.error('Error reading scraped_data.json, falling back to dummy facts', e);
    }
  } else {
    console.log('No scraped_data.json found, using dummy facts...');
  }

  console.log(`Generating ${factsToEmbed.length} embeddings in batch to avoid rate limits...`);
  vectorDb = [];
  
  const axios = require('axios');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:batchEmbedContents?key=${process.env.GEMINI_API_KEY}`;
  
  try {
    const requests = factsToEmbed.map(fact => ({
      model: 'models/gemini-embedding-2',
      content: { parts: [{ text: fact }] }
    }));
    
    const res = await axios.post(url, { requests });
    
    for (let i = 0; i < factsToEmbed.length; i++) {
      if (res.data.embeddings[i]) {
        vectorDb.push({
          text: factsToEmbed[i],
          embedding: res.data.embeddings[i].values
        });
      }
    }
    
    // Save to cache
    fs.writeFileSync(cachePath, JSON.stringify(vectorDb));
    console.log(`Knowledge base initialized with ${vectorDb.length} facts and cached to disk.`);
    
  } catch (e) {
    console.error("Error batch embedding facts:", e.response ? e.response.data : e.message);
  }
}

// Search for the most relevant fact given a user query
async function search(query) {
  if (vectorDb.length === 0) {
    return null; // DB not ready
  }

  try {
    const queryEmbedding = await getEmbedding(query);
    
    // Calculate scores for all items
    const scoredItems = vectorDb.map(item => ({
      text: item.text,
      score: cosineSimilarity(queryEmbedding, item.embedding)
    }));
    
    // Sort by descending score
    scoredItems.sort((a, b) => b.score - a.score);
    
    // Get top 3 results that pass the threshold (lowered to 0.15 for short queries)
    const topResults = scoredItems.filter(item => item.score > 0.15).slice(0, 3);
    
    if (topResults.length > 0) {
      return topResults.map((r, i) => `[Fact ${i+1}]: ${r.text}`).join('\n\n');
    }
    
    return null;
  } catch (e) {
    console.error("Error searching vector DB:", e);
    return null;
  }
}

module.exports = {
  initializeKnowledgeBase,
  search
};
