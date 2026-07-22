require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { GoogleGenAI } = require('@google/genai');
const { initializeKnowledgeBase, search } = require('./knowledge_base');
const fs = require('fs');
const path = require('path');

const app = express();
const port = process.env.PORT || 3001;

// Enable trust proxy for accurate IP rate limiting behind Render/reverse proxies
app.set('trust proxy', 1);

// Initialize Gemini client
const ai = new GoogleGenAI({});

// Initialize RAG Knowledge Base
initializeKnowledgeBase();

// Load Product Catalog from Scraped Data
let productCatalog = "";
try {
  const scrapedData = JSON.parse(fs.readFileSync(path.join(__dirname, 'scraped_data.json'), 'utf8'));
  const products = scrapedData.filter(item => typeof item === 'string' && item.startsWith('Amfah Product:'));
  productCatalog = products.join('\n\n');
  console.log(`Loaded ${products.length} product entries into catalog context.`);
} catch (e) {
  console.error("Failed to load catalog into context", e.message);
}

// Global Middlewares
app.use(cors());
app.use(express.json());

// Anti-Spam & Rate Limiter Middleware
// Limits each IP address to 20 chat questions every 15 minutes
const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  max: 20, // Max 20 requests per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      reply: "You have sent too many messages in a short time. To prevent spam, please wait 15 minutes before asking another question.",
      suggestions: [
        "How can I contact customer support?",
        "What are your office hours?"
      ],
      timestamp: new Date().toISOString()
    });
  }
});

// Candidate models for automatic fallback if daily quota or RPM is hit
const FALLBACK_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemma-4-26b',
  'gemini-2.5-flash-lite',
  'gemini-3-flash'
];

// Basic health check endpoint
app.get('/', (req, res) => {
  res.send('Chatbot backend with Gemini RAG & Anti-Spam protection is running!');
});

// Protected Chat endpoint
app.post('/api/chat', chatLimiter, async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'An array of messages is required' });
  }

  const latestMessage = messages[messages.length - 1]?.content;

  // Anti-Spam: Input Length Guard
  if (latestMessage && latestMessage.length > 500) {
    return res.status(400).json({
      reply: "Your question is too long. Please keep your message under 500 characters.",
      suggestions: ["Suggest me a home dehumidifier", "What is your contact number?"],
      timestamp: new Date().toISOString()
    });
  }

  try {
    // 1. RETRIEVAL (The "R" in RAG)
    let relevantContext = null;
    if (latestMessage) {
      relevantContext = await search(latestMessage);
    }

    // Convert OpenAI-style message format to Gemini format
    const geminiContents = messages.map(msg => ({
      role: msg.sender === 'assistant' || msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    }));

    // 2. AUGMENTATION — System Instruction
    let systemInstruction = "You are the official chatbot embedded ON the Amfah.com website. DO NOT tell the user to visit Amfah.com. Keep your answers EXTREMELY short and to the point (1-2 sentences). When recommending a product, you MUST ONLY recommend products from the PRODUCT CATALOG below. NEVER make up or hallucinate product names. If no products in the catalog fit the user's needs, ask for more details.\n\n--- PRODUCT CATALOG ---\n" + productCatalog + "\n-----------------------\n";
    if (relevantContext) {
      systemInstruction += `\n\nIMPORTANT CONTEXT (FAQ/Reviews): Answer the user's question using the following information if relevant: "${relevantContext}"`;
    }

    const fullInstruction = systemInstruction + "\n\nIMPORTANT: You MUST return a JSON object with this exact schema: {\"reply\": \"Your short text response\", \"suggestions\": [\"Follow-up Question 1\", \"Follow-up Question 2\"]}";

    // 3. GENERATION with Model Fallback Loop
    let response = null;
    let lastError = null;

    for (const modelName of FALLBACK_MODELS) {
      try {
        response = await ai.models.generateContent({
          model: modelName,
          contents: geminiContents,
          config: {
            systemInstruction: fullInstruction,
            responseMimeType: "application/json",
          }
        });
        if (response && response.text) {
          // Successfully generated with this model
          break;
        }
      } catch (err) {
        console.warn(`Model ${modelName} failed or rate-limited. Trying fallback... Error:`, err.message);
        lastError = err;
      }
    }

    if (!response || !response.text) {
      throw lastError || new Error("All AI models in fallback chain failed.");
    }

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
    console.error('Gemini API Error across all fallback models:', error);
    res.status(500).json({ error: 'Failed to communicate with AI service' });
  }
});

// Start server
app.listen(port, () => {
  console.log(`Chatbot backend with Anti-Spam & Model Fallback listening at http://localhost:${port}`);
});
