require('dotenv').config();
const express = require('express');
const cors = require('cors');
// Initialize scraper data integration for RAG system
const { GoogleGenAI } = require('@google/genai');
const { initializeKnowledgeBase, search } = require('./knowledge_base');

const app = express();
const port = process.env.PORT || 3001;

// Initialize Gemini client
const ai = new GoogleGenAI({});

// Initialize our RAG Knowledge Base
initializeKnowledgeBase();

const fs = require('fs');
const path = require('path');
let productCatalog = "";
try {
  const scrapedData = JSON.parse(fs.readFileSync(path.join(__dirname, 'scraped_data.json'), 'utf8'));
  const products = scrapedData.filter(item => typeof item === 'string' && item.startsWith('Amfah Product:'));
  productCatalog = products.join('\n\n');
  console.log(`Loaded ${products.length} product entries into catalog context.`);
} catch (e) {
  console.error("Failed to load catalog into context");
}

// Middleware
app.use(cors());
app.use(express.json());

// Basic endpoint
app.get('/', (req, res) => {
  res.send('Chatbot backend with Gemini RAG is running!');
});

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'An array of messages is required' });
  }

  try {
    // 1. Get the latest user message to search for relevant knowledge
    const latestMessage = messages[messages.length - 1]?.content;
    let relevantContext = null;
    
    if (latestMessage) {
      // 2. RETRIEVAL (The "R" in RAG)
      relevantContext = await search(latestMessage);
    }

    // Convert OpenAI-style message format to Gemini format
    const geminiContents = messages.map(msg => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    }));

    // 3. AUGMENTATION    // Prepare system instruction
    let systemInstruction = "You are the official chatbot embedded ON the Amfah.com website. DO NOT tell the user to visit Amfah.com. Keep your answers EXTREMELY short and to the point (1-2 sentences). When recommending a product, you MUST ONLY recommend products from the PRODUCT CATALOG below. NEVER make up or hallucinate product names. If no products in the catalog fit the user's needs, ask for more details.\n\n--- PRODUCT CATALOG ---\n" + productCatalog + "\n-----------------------\n";
    if (relevantContext) {
      systemInstruction += `\n\nIMPORTANT CONTEXT (FAQ/Reviews): Answer the user's question using the following information if relevant: "${relevantContext}"`;
    }

    // 4. GENERATION (The "G" in RAG)
    const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: geminiContents,
        config: {
            systemInstruction: systemInstruction + "\n\nIMPORTANT: You MUST return a JSON object with this exact schema: {\"reply\": \"Your short text response\", \"suggestions\": [\"Follow-up Question 1\", \"Follow-up Question 2\"]}",
            responseMimeType: "application/json",
        }
    });

    let data;
    try {
      data = JSON.parse(response.text);
    } catch (e) {
      data = { reply: response.text, suggestions: [] };
    }

    res.json({
      reply: data.reply,
      suggestions: data.suggestions || [],
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Gemini API Error:', error);
    res.status(500).json({ error: 'Failed to communicate with AI service' });
  }
});

// Start server
app.listen(port, () => {
  console.log(`Chatbot backend is listening at http://localhost:${port}`);
});
