const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2025-06-18', '2025-11-25'];

const tool = (name, title, description, scopes, properties = {}, required = []) => ({
  name,
  title,
  description,
  inputSchema: {
    type: 'object',
    properties,
    required,
    additionalProperties: false
  },
  outputSchema: { type: 'object', additionalProperties: true },
  annotations: {
    readOnlyHint: !scopes.some(scope => scope.endsWith(':write')),
    destructiveHint: name === 'delete_memory',
    openWorldHint: false
  },
  _meta: { securitySchemes: [{ type: 'oauth2', scopes }] }
});

export const MCP_TOOLS = Object.freeze([
  tool('get_profile', 'Get Redlighte profile', 'Read the connected Redlighte account profile.', ['profile']),
  tool('get_settings', 'Get Redlighte settings', 'Read supported appearance and preference settings.', ['settings:read']),
  tool('update_settings', 'Update Redlighte settings', 'Update allowlisted account appearance settings.', ['settings:write'], {
    theme: { type: 'string', enum: ['dark', 'light'] },
    accent: { type: 'string', maxLength: 32 },
    accentPreset: { type: 'string', maxLength: 40 }
  }),
  tool('list_chats', 'List saved chats', 'List saved Redlighte conversation metadata for the connected account.', ['chats:read']),
  tool('get_chat', 'Get a saved chat', 'Read a saved conversation continuity record by its conversation ID.', ['chats:read'], {
    conversation_id: { type: 'string', minLength: 1, maxLength: 128 }
  }, ['conversation_id']),
  tool('redlighte_chat', 'Chat with Redlighte AI', 'Send a message to Redlighte AI and optionally continue a saved conversation.', ['chats:write'], {
    message: { type: 'string', minLength: 1, maxLength: 12000 },
    conversation_id: { type: 'string', minLength: 1, maxLength: 128 }
  }, ['message']),
  tool('list_memory', 'List Redlighte Memory', 'Read active Memory entries saved in the connected Redlighte account.', ['memory:read']),
  tool('add_memory', 'Add a Memory entry', 'Save a user-requested durable fact to Redlighte Memory.', ['memory:write'], {
    content: { type: 'string', minLength: 1, maxLength: 500 },
    type: { type: 'string', enum: ['profile', 'preference', 'skill', 'goal', 'project', 'communication', 'fact'] },
    category: { type: 'string', maxLength: 100 }
  }, ['content']),
  tool('delete_memory', 'Delete a Memory entry', 'Delete one specific Memory entry after the user explicitly requests it.', ['memory:write'], {
    memory_id: { type: 'string', minLength: 1, maxLength: 128 }
  }, ['memory_id'])
]);

const toolMap = new Map(MCP_TOOLS.map(item => [item.name, item]));

export async function handleMcpJsonRpc(message, handlers = {}) {
  if (!message || typeof message !== 'object' || Array.isArray(message) ||
      message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(message?.id ?? null, -32600, 'Invalid Request');
  }

  const hasId = Object.prototype.hasOwnProperty.call(message, 'id');
  const id = hasId ? message.id : null;
  if (!hasId) {
    if (message.method.startsWith('notifications/')) return null;
    return rpcError(null, -32600, 'Request ID is required.');
  }

  if (message.method === 'initialize') {
    const requested = message.params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
      ? requested
      : SUPPORTED_PROTOCOL_VERSIONS[SUPPORTED_PROTOCOL_VERSIONS.length - 1];
    return rpcResult(id, {
      protocolVersion,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'redlighte', version: '0.1.0' },
      instructions: 'Use Redlighte tools only for actions the connected user requests. Never expose private account data outside the current request.'
    });
  }

  if (message.method === 'ping') return rpcResult(id, {});
  if (message.method === 'tools/list') return rpcResult(id, { tools: MCP_TOOLS });
  if (message.method !== 'tools/call') return rpcError(id, -32601, 'Method not found');

  const name = message.params?.name;
  const args = message.params?.arguments ?? {};
  const definition = toolMap.get(name);
  if (!definition) {
    return rpcResult(id, {
      content: [{ type: 'text', text: 'Unknown Redlighte tool.' }],
      structuredContent: { error: 'Unknown tool.' },
      isError: true
    });
  }

  const handler = handlers[name];
  if (typeof handler !== 'function') {
    return rpcResult(id, {
      content: [{ type: 'text', text: 'This Redlighte tool is not available yet.' }],
      structuredContent: { error: 'Tool unavailable.' },
      isError: true
    });
  }

  try {
    const value = await handler(args);
    const structuredContent = value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : { value };
    return rpcResult(id, {
      content: [{ type: 'text', text: JSON.stringify(structuredContent) }],
      structuredContent,
      isError: false
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Tool request failed.';
    return rpcResult(id, {
      content: [{ type: 'text', text: message.slice(0, 500) }],
      structuredContent: { error: message.slice(0, 500) },
      isError: true
    });
  }
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}
