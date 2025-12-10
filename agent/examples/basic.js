require('dotenv').config();
const UATBAgent = require('../src/index');

/**
 * Basic example of using the UATB Agent SDK
 */

async function main() {
  // Initialize the agent
  const agent = new UATBAgent({
    agentId: 'agent-example-01',
    orgId: '550e8400-e29b-41d4-a716-446655440001',
    mode: 'monitor' // 'enforce', 'monitor', or 'disabled'
  });

  console.log('🚀 UATB Agent Example\n');

  try {
    // Example 1: Make a simple GET request
    console.log('Example 1: GET request to JSONPlaceholder API');
    const response1 = await agent.call('https://jsonplaceholder.typicode.com/posts/1');
    const data1 = await response1.json();
    console.log('✅ Response:', data1.title);
    console.log();

    // Example 2: Make a POST request
    console.log('Example 2: POST request to JSONPlaceholder API');
    const response2 = await agent.call('https://jsonplaceholder.typicode.com/posts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: 'Test Post',
        body: 'This is a test post with UATB attestation',
        userId: 1
      })
    });
    const data2 = await response2.json();
    console.log('✅ Created post with ID:', data2.id);
    console.log();

    // Example 3: Multiple requests
    console.log('Example 3: Making multiple requests');
    for (let i = 1; i <= 3; i++) {
      const response = await agent.call(`https://jsonplaceholder.typicode.com/posts/${i}`);
      const data = await response.json();
      console.log(`  ${i}. ${data.title}`);
    }
    console.log();

    // Wait a moment for events to flush
    console.log('⏳ Waiting for events to flush...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Graceful shutdown
    console.log('🛑 Shutting down agent...');
    await agent.shutdown();
    console.log('✅ Agent shutdown complete');

  } catch (error) {
    console.error('❌ Error:', error.message);
    await agent.shutdown();
    process.exit(1);
  }
}

main();
