import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMcpJsonRpc, MCP_TOOLS } from '../worker/mcp-protocol.js';

test('initialize negotiates a supported MCP protocol version', async () => {
  const result = await handleMcpJsonRpc({
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } }
  });
  assert.equal(result.result.protocolVersion, '2025-03-26');
  assert.equal(result.result.serverInfo.name, 'redlighte');
  assert.ok(result.result.capabilities.tools);
});

test('notifications return no JSON-RPC response', async () => {
  const result = await handleMcpJsonRpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(result, null);
});

test('tools list declares OAuth scopes for each account-specific tool', async () => {
  const result = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const tools = result.result.tools;
  assert.ok(tools.length >= 5);
  for (const tool of tools) {
    assert.ok(tool._meta.securitySchemes.some(scheme => scheme.type === 'oauth2'));
  }
  assert.ok(tools.find(tool => tool.name === 'redlighte_chat')._meta.securitySchemes[0].scopes.includes('chats:write'));
});

test('tool calls dispatch only registered tools and return structured content', async () => {
  const result = await handleMcpJsonRpc({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'get_profile', arguments: {} }
  }, { get_profile: async () => ({ id: 'u1', name: 'User' }) });
  assert.equal(result.result.isError, false);
  assert.deepEqual(result.result.structuredContent, { id: 'u1', name: 'User' });
});

test('unknown tools return a safe tool error', async () => {
  const result = await handleMcpJsonRpc({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'delete_everything', arguments: {} }
  }, {});
  assert.equal(result.result.isError, true);
});

test('unknown JSON-RPC methods return method-not-found', async () => {
  const result = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 5, method: 'admin/root' });
  assert.equal(result.error.code, -32601);
});

test('malformed JSON-RPC messages are rejected', async () => {
  const result = await handleMcpJsonRpc({ id: 6, method: 'tools/list' });
  assert.equal(result.error.code, -32600);
});

test('tool catalogue contains no account deletion or bulk memory deletion', () => {
  const names = MCP_TOOLS.map(tool => tool.name);
  assert.ok(!names.includes('delete_account'));
  assert.ok(!names.includes('clear_memory'));
});
