#!/usr/bin/env node
/**
 * cheapest-imagen-mcp — Zero-dependency Model Context Protocol (MCP) server over stdio.
 * Calls Cheapest Imagen's OpenAI-compatible Image API (https://api.cheapestimagen.com/v1).
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const DEFAULT_BASE_URL = 'https://api.cheapestimagen.com/v1';
const SERVER_INFO = { name: 'cheapest-imagen-mcp', version: '0.1.0' };
const PROTOCOL_VERSION = '2024-11-05';

export const TOOLS = [
  {
    name: 'generate_image',
    description:
      'Generate one or more AI images using GPT Image 2 / 2.5 / 2.6 or Nano Banana 2 / 2.1 / Pro via Cheapest Imagen (from $0.008/image). Returns direct image URL(s) valid for 72 hours, and optionally saves the image to a local file.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Detailed text description of the image to generate (up to 32,000 characters).',
        },
        model: {
          type: 'string',
          description:
            'Model ID. Free-trial eligible (1K, 8 credits): gpt-image-2, gpt-image-2.5, gpt-image-2.6. High-res 1K-4K: nano-banana-2 (12), nano-banana-2.1 (12), nano-banana-pro (20), gpt-image-2-adobe (20), gpt-image-2.6-flare (20), gpt-image-2.6-sunburst (25).',
          default: 'gpt-image-2.6',
        },
        size: {
          type: 'string',
          description: 'Image dimensions, e.g. "1024x1024", "1536x1024", "1024x1536", "2048x2048", or "auto".',
          default: '1024x1024',
        },
        quality: {
          type: 'string',
          enum: ['auto', 'low', 'medium', 'high', 'xhigh', 'max'],
          description: 'Quality level (honoured on -adobe, -flare and -sunburst variants; same price at every quality).',
        },
        output_format: {
          type: 'string',
          enum: ['png', 'jpeg', 'webp', 'gif', 'svg'],
          description: 'Output file format. png/jpeg/webp work on all models; gif on gpt-image-2.6*; svg on gpt-image-2.6.',
          default: 'png',
        },
        n: {
          type: 'integer',
          minimum: 1,
          maximum: 4,
          description: 'Number of images to generate (free trial allows 1 per request).',
          default: 1,
        },
        save_path: {
          type: 'string',
          description: 'Optional local file path to download and save the first generated image (e.g. "./hero.png").',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'edit_image',
    description:
      'Edit or transform one or more existing images with a text prompt using Cheapest Imagen (/v1/images/edits). Accepts HTTPS image URLs or local file paths.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Describe the changes to apply to the reference image(s).',
        },
        images: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          description: 'One or more reference images, each as an https:// URL, data: URL, or local file path.',
        },
        model: {
          type: 'string',
          description: 'Model ID to use for editing (default: nano-banana-2.1).',
          default: 'nano-banana-2.1',
        },
        size: {
          type: 'string',
          description: 'Output dimensions, e.g. "1024x1024", "1536x1024", or "auto".',
          default: 'auto',
        },
        output_format: {
          type: 'string',
          enum: ['png', 'jpeg', 'webp'],
          default: 'png',
        },
        save_path: {
          type: 'string',
          description: 'Optional local file path to save the edited image.',
        },
      },
      required: ['prompt', 'images'],
    },
  },
  {
    name: 'list_models',
    description: 'List all available image generation models on Cheapest Imagen (GET /v1/models).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function mimeFromExt(filePath) {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/png';
}

async function toImageRef(src) {
  if (/^https?:\/\//i.test(src) || /^data:/i.test(src)) {
    return { image_url: src };
  }
  const abs = resolve(src);
  const bytes = await readFile(abs);
  const mime = mimeFromExt(abs);
  return { image_url: `data:${mime};base64,${bytes.toString('base64')}` };
}

async function saveOutputImage(item, savePath, fetchImpl) {
  const abs = resolve(savePath);
  await mkdir(dirname(abs), { recursive: true });
  if (item.b64_json) {
    await writeFile(abs, Buffer.from(item.b64_json, 'base64'));
    return abs;
  }
  if (item.url) {
    const res = await fetchImpl(item.url);
    if (!res.ok) throw new Error(`Failed to download image (${res.status}): ${item.url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(abs, buf);
    return abs;
  }
  throw new Error('Response contained neither url nor b64_json.');
}

export function createHandler({
  apiKey = process.env.CHEAPEST_IMAGEN_API_KEY || '',
  baseUrl = (process.env.CHEAPEST_IMAGEN_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, ''),
  fetchImpl = globalThis.fetch,
} = {}) {
  async function apiFetch(path, init = {}) {
    if (!apiKey) {
      throw new Error(
        'Missing CHEAPEST_IMAGEN_API_KEY environment variable. Get a key (5 free images included) at https://cheapestimagen.com/app/api-keys',
      );
    }
    const res = await fetchImpl(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    if (!res.ok) {
      const msg = json?.error?.message || text || `HTTP ${res.status}`;
      const reqId = res.headers?.get?.('x-request-id');
      throw new Error(`API error (${res.status}${reqId ? `, ${reqId}` : ''}): ${msg}`);
    }
    return json;
  }

  async function callTool(name, args = {}) {
    if (name === 'list_models') {
      const data = await apiFetch('/models', { method: 'GET' });
      const items = Array.isArray(data?.data) ? data.data : [];
      const lines = items.map((m) => `- ${m.id}${m.official_model ? ` (${m.official_model})` : ''}`);
      return {
        content: [
          {
            type: 'text',
            text: lines.length
              ? `Available models (${lines.length}):\n${lines.join('\n')}\n\nPricing & sizes: https://cheapestimagen.com/models`
              : JSON.stringify(data, null, 2),
          },
        ],
      };
    }

    if (name === 'generate_image') {
      if (!args.prompt || typeof args.prompt !== 'string') {
        throw new Error('Missing required parameter: prompt');
      }
      const payload = {
        model: args.model || 'gpt-image-2.6',
        prompt: args.prompt,
        size: args.size || '1024x1024',
        output_format: args.output_format || 'png',
        n: args.n ?? 1,
        response_format: 'url',
        ...(args.quality ? { quality: args.quality } : {}),
      };
      const data = await apiFetch('/images/generations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const results = Array.isArray(data?.data) ? data.data : [];
      const lines = results.map((item, i) => `Image ${i + 1}: ${item.url || '(base64)'}`);
      if (args.save_path && results[0]) {
        const saved = await saveOutputImage(results[0], args.save_path, fetchImpl);
        lines.push(`Saved to: ${saved}`);
      }
      lines.push(`Model: ${payload.model} | Size: ${payload.size} | Links expire in 72 hours.`);
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }

    if (name === 'edit_image') {
      if (!args.prompt || typeof args.prompt !== 'string') {
        throw new Error('Missing required parameter: prompt');
      }
      if (!Array.isArray(args.images) || args.images.length === 0) {
        throw new Error('Missing required parameter: images (non-empty array of URLs or local paths)');
      }
      const refs = await Promise.all(args.images.map(toImageRef));
      const payload = {
        model: args.model || 'nano-banana-2.1',
        prompt: args.prompt,
        images: refs,
        size: args.size || 'auto',
        output_format: args.output_format || 'png',
        response_format: 'url',
      };
      const data = await apiFetch('/images/edits', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const results = Array.isArray(data?.data) ? data.data : [];
      const lines = results.map((item, i) => `Edited image ${i + 1}: ${item.url || '(base64)'}`);
      if (args.save_path && results[0]) {
        const saved = await saveOutputImage(results[0], args.save_path, fetchImpl);
        lines.push(`Saved to: ${saved}`);
      }
      lines.push(`Model: ${payload.model} | Links expire in 72 hours.`);
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }

    throw new Error(`Unknown tool: ${name}`);
  }

  return async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const { id, method, params } = msg;

    // Notifications (no id) require no response.
    if (id === undefined || id === null) return null;

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
          },
        };
      }
      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
      }
      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
      }
      if (method === 'tools/call') {
        const result = await callTool(params?.name, params?.arguments);
        return { jsonrpc: '2.0', id, result };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    } catch (err) {
      if (method === 'tools/call') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
      };
    }
  };
}

// Run stdio server only when executed directly.
if (import.meta.url === `file://${process.argv[1]}`) {
  const handle = createHandler();
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`,
      );
      return;
    }
    const response = await handle(msg);
    if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
  });
}
