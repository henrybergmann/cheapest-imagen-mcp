import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, TOOLS } from './index.mjs';

test('initialize and tools/list expose all 3 MCP tools', async () => {
  const handle = createHandler({ apiKey: 'sk-cheap-test' });
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } });
  assert.equal(init.result.serverInfo.name, 'cheapest-imagen-mcp');

  const list = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(list.result.tools.length, TOOLS.length);
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    ['generate_image', 'edit_image', 'list_models'],
  );
});

test('generate_image calls /images/generations with Bearer auth and returns URL', async () => {
  let seen;
  const handle = createHandler({
    apiKey: 'sk-cheap-test',
    baseUrl: 'https://api.example.com/v1',
    fetchImpl: async (url, init) => {
      seen = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ data: [{ url: 'https://img.example.com/1.png' }] }), { status: 200 });
    },
  });

  const res = await handle({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'generate_image', arguments: { prompt: 'a red fox', model: 'gpt-image-2', size: '1536x1024' } },
  });

  assert.equal(seen.url, 'https://api.example.com/v1/images/generations');
  assert.equal(seen.init.headers.Authorization, 'Bearer sk-cheap-test');
  assert.equal(seen.body.model, 'gpt-image-2');
  assert.equal(seen.body.response_format, 'url');
  assert.match(res.result.content[0].text, /https:\/\/img\.example\.com\/1\.png/);
});

test('missing API key returns readable tool error', async () => {
  const handle = createHandler({ apiKey: '' });
  const res = await handle({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'list_models', arguments: {} },
  });
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /CHEAPEST_IMAGEN_API_KEY/);
});
