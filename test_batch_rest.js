require('dotenv').config();
const axios = require('axios');

async function test() {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:batchEmbedContents?key=${process.env.GEMINI_API_KEY}`;
  
  try {
    const res = await axios.post(url, {
      requests: [
        { model: 'models/gemini-embedding-2', content: { parts: [{ text: 'Hello world' }] } },
        { model: 'models/gemini-embedding-2', content: { parts: [{ text: 'Goodbye world' }] } }
      ]
    });
    console.log(`Received ${res.data.embeddings.length} embeddings`);
  } catch (e) {
    console.error(e.response ? e.response.data : e.message);
  }
}
test();
