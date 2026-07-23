require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { GoogleGenAI } = require('@google/genai');
const { initializeKnowledgeBase, search } = require('./knowledge_base');
const { sendInquiryEmail } = require('./email_service');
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

// Load Product Catalog from Scraped Data & Structured Products DB
let productCatalog = "";
let productsCatalogList = [];
try {
  if (fs.existsSync(path.join(__dirname, 'products.json'))) {
    productsCatalogList = JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));
    console.log(`Loaded ${productsCatalogList.length} structured product entries into memory.`);
  }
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

// Dedicated Email Sending Endpoint (Supports full company contact form)
app.post('/api/send-email', async (req, res) => {
  const { email, name, phone, location, productType, solutionType, message } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }

  try {
    const result = await sendInquiryEmail({
      userEmail: email,
      userName: name || 'Website Visitor',
      userPhone: phone || 'Not provided',
      userLocation: location || 'Not provided',
      productType: productType || 'General Inquiry',
      solutionType: solutionType || 'General Requirements',
      userMessage: message || '',
      messageHistory: [{ role: 'user', content: message || 'Inquiry submitted via website contact form' }]
    });
    return res.json({ success: true, message: 'Email sent successfully to company!', details: result });
  } catch (err) {
    console.error('Failed to send email:', err);
    return res.status(500).json({ error: 'Failed to send email inquiry.' });
  }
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

  // Detect Email in User's Message
  const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i;
  const emailMatch = latestMessage ? latestMessage.match(emailRegex) : null;
  let detectedEmail = null;
  let emailDispatched = false;

  if (emailMatch) {
    detectedEmail = emailMatch[1];
    try {
      await sendInquiryEmail({
        userEmail: detectedEmail,
        messageHistory: messages
      });
      emailDispatched = true;
    } catch (e) {
      console.warn('Failed auto-sending inquiry email for', detectedEmail, e.message);
    }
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

    // 2. AUGMENTATION — System Instruction with Product Catalog IDs
    const catalogPrompt = productsCatalogList.map(p => `ID: "${p.id}" | Name: "${p.name}" | Category: "${p.category}" | Specs: "${p.description}"`).join('\n');

    let systemInstruction = "You are the official chatbot embedded ON the Amfah.com website. DO NOT tell the user to visit Amfah.com. Keep your text answers EXTREMELY short and concise (1 to 2 sentences).\n" +
      "When recommending products or answering product inquiries, select 1 to 3 relevant product IDs from the CATALOG below and include their exact IDs in the \"products\" array in your JSON output.\n" +
      "INQUIRY EMAIL FLOW:\n" +
      "1. When recommending products or answering product inquiries, ask the user at the end of your message: \"Would you like me to send an inquiry email to the company for you?\"\n" +
      "2. If the user says YES (or expresses interest in sending an email) but hasn't provided an email address yet, respond with: \"Great! Please provide your email address so I can send the inquiry to the company.\"\n" +
      "3. When the user provides their email address, confirm that the inquiry email is being sent to the AMFAH team.\n" +
      "CRITICAL RULE: DO NOT write phone numbers, WhatsApp numbers, or company contact details directly in text, as contact buttons and product cards are generated in the UI.\n" +
      "If the query is a general non-product question, leave \"products\" as an empty array []. NEVER make up product IDs outside the catalog list.\n\n" +
      "--- PRODUCT CATALOG ---\n" + catalogPrompt + "\n-----------------------\n";

    if (detectedEmail && emailDispatched) {
      systemInstruction += `\n\n[SYSTEM NOTIFICATION]: The user provided their email address (${detectedEmail}). An email inquiry has been automatically dispatched to the AMFAH team. Warmly confirm to the user that their inquiry has been emailed to our experts and we will get back to them at ${detectedEmail}.`;
    }

    if (relevantContext) {
      systemInstruction += `\n\nIMPORTANT CONTEXT (FAQ/Reviews): Answer the user's question using the following information if relevant: "${relevantContext}"`;
    }

    const fullInstruction = systemInstruction + "\n\nIMPORTANT: You MUST return a JSON object with this exact schema: {\"reply\": \"Your short text response\", \"products\": [\"product-id-1\", \"product-id-2\"], \"suggestions\": [\"Follow-up Question 1\", \"Follow-up Question 2\"]}";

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
      data = { reply: response.text, products: [], suggestions: [] };
    }

    // Resolve product objects from catalog
    let recommendedProducts = [];

    if (Array.isArray(data.products)) {
      data.products.forEach(item => {
        const slug = (typeof item === 'string' ? item : item?.id || item?.slug || '').trim().toLowerCase();
        const found = productsCatalogList.find(p => p.id.toLowerCase() === slug || p.slug.toLowerCase() === slug);
        if (found && !recommendedProducts.some(p => p.id === found.id)) {
          recommendedProducts.push(found);
        }
      });
    }

    // Heuristic Fallback: If AI mentioned products in reply or prompt asked for products but products array was empty
    if (recommendedProducts.length === 0 && data.reply) {
      const replyLower = data.reply.toLowerCase();
      const latestLower = (latestMessage || '').toLowerCase();
      const isProductQuery = latestLower.includes('product') || latestLower.includes('suggest') || latestLower.includes('recommend') || latestLower.includes('dehumidifier') || latestLower.includes('purifier') || latestLower.includes('ac');

      productsCatalogList.forEach(p => {
        const nameLower = p.name.toLowerCase();
        const idLower = p.id.toLowerCase();
        if (replyLower.includes(idLower) || replyLower.includes(nameLower) || (isProductQuery && replyLower.includes(p.slug))) {
          if (!recommendedProducts.some(existing => existing.id === p.id)) {
            recommendedProducts.push(p);
          }
        }
      });
    }

    // Limit to top 3 products
    recommendedProducts = recommendedProducts.slice(0, 3);

    // Sanitize text reply: remove contact boilerplate text when product cards/contact bar are present
    let finalReply = (data.reply || "").trim();
    if (recommendedProducts.length > 0 && finalReply) {
      const sentences = finalReply.split(/(?<=[.!?])\s+/);
      const cleanSentences = sentences.filter(s => {
        const lower = s.toLowerCase();
        return !lower.includes('+91') &&
               !lower.includes('93219') &&
               !lower.includes('90046') &&
               !lower.includes('whatsapp') &&
               !lower.includes('reach out to our team') &&
               !lower.includes('reach out to team') &&
               !lower.includes('detailed quote') &&
               !lower.includes('personalized guidance');
      });
      if (cleanSentences.length > 0) {
        finalReply = cleanSentences.join(' ').trim();
      }
    }

    res.json({
      reply: finalReply,
      products: recommendedProducts,
      emailDispatched: emailDispatched,
      userEmail: detectedEmail,
      contact: {
        phone: "+91 93219 91812",
        whatsapp: "https://wa.me/919004663226?text=Hi%20Amfah,%20I%20have%20an%20inquiry%20about%20your%20products",
        whatsappNumber: "+91 90046 63226"
      },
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
