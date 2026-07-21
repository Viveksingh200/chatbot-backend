require('dotenv').config();
const { GoogleGenAI } = require('@google/genai');
const ai = new GoogleGenAI({});

async function test() {
  try {
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: ['Hello world', 'Goodbye world'],
    });
    console.log(res);
  } catch (e) {
    console.error(e.message);
  }
}
test();
