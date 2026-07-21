const { search, initializeKnowledgeBase } = require('./knowledge_base');

async function run() {
  await initializeKnowledgeBase();
  const query = "I want dehumidifier for home room size is 150 sqft";
  const result = await search(query);
  console.log("SEARCH RESULT FOR:", query);
  console.log(result);
  
  const query2 = "150 sqft";
  const result2 = await search(query2);
  console.log("SEARCH RESULT FOR:", query2);
  console.log(result2);
}

run();
