import test from 'node:test';
import assert from 'node:assert/strict';
import { answerQuestion } from '../src/ai.js';

const originalEnv = {
  url: process.env.LLM_API_URL,
  key: process.env.LLM_API_KEY,
  model: process.env.LLM_MODEL,
  fetch: globalThis.fetch
};

test('Ask Match sends the question and scorecard facts to the configured model', async () => {
  process.env.LLM_API_URL = 'https://llm.example/chat';
  process.env.LLM_API_KEY = 'test-key';
  process.env.LLM_MODEL = 'test-model';
  let request;
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Rohit has 12 runs.' } }] }) };
  };

  try {
    const stats = {
      runs: 12, wickets: 0, overs: '1.2', runRate: '9.00',
      scorecard: [{ name: 'Rohit Sharma', runs: 12, balls: 5, fours: 2, sixes: 0 }]
    };
    assert.equal(await answerQuestion('How is Rohit doing?', stats), 'Rohit has 12 runs.');
    const facts = JSON.parse(request.messages[1].content);
    assert.equal(facts.question, 'How is Rohit doing?');
    assert.deepEqual(facts.match.scorecard, stats.scorecard);
  } finally {
    globalThis.fetch = originalEnv.fetch;
    for (const [key, value] of Object.entries({
      LLM_API_URL: originalEnv.url,
      LLM_API_KEY: originalEnv.key,
      LLM_MODEL: originalEnv.model
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('Ask Match fallback answers player score from stored scorecard facts', async () => {
  delete process.env.LLM_API_URL;
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_MODEL;
  globalThis.fetch = originalEnv.fetch;
  const answer = await answerQuestion('How many runs has Rohit Sharma scored?', {
    scorecard: [{ name: 'Rohit Sharma', runs: 12, balls: 5, fours: 2, sixes: 0, status: 'not out' }]
  });
  assert.match(answer, /Rohit Sharma has scored 12 runs from 5 balls/);
});
