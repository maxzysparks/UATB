const UATBAgent = require('../src/index');

describe('UATBAgent', () => {
  let agent;

  afterEach(() => {
    if (agent && agent.flushTimer) {
      clearInterval(agent.flushTimer);
    }
  });

  it('should construct with defaults', () => {
    agent = new UATBAgent({ mode: 'disabled' });
    expect(agent.agentId).toBeDefined();
    expect(agent.mode).toBe('disabled');
  });

  it('should accept config overrides', () => {
    agent = new UATBAgent({ agentId: 'test-agent', mode: 'monitor' });
    expect(agent.agentId).toBe('test-agent');
    expect(agent.mode).toBe('monitor');
    // Clean up timer
    if (agent.flushTimer) clearInterval(agent.flushTimer);
  });
});
