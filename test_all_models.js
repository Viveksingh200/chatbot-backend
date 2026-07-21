require('dotenv').config();
const { GoogleGenAI } = require('@google/genai');
const ai = new GoogleGenAI({});

async function testModels() {
  const candidates = [
    'gemini-flash-latest',
    'gemini-2.0-flash',
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemma-4-26b-a4b-it',
    'gemini-3.5-flash' // this will hit 429 but we can verify it exists
  ];

  for (const model of candidates) {
    try {
      console.log(`Testing ${model}...`);
      const response = await ai.models.generateContent({
        model: model,
        contents: "Say 'yes'",
      });
      console.log(`SUCCESS: ${model} -> ${response.text}`);
    } catch (e) {
      console.error(`FAILED: ${model} -> ${e.message}`);
    }
  }
}
testModels();
