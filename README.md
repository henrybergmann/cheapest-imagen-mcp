# cheapest-imagen-mcp

[![Cheapest Imagen MCP MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/henrybergmann/cheapest-imagen-mcp/badges/score.svg)](https://glama.ai/mcp/servers/henrybergmann/cheapest-imagen-mcp)

A zero-dependency Model Context Protocol (MCP) server for **[Cheapest Imagen](https://cheapestimagen.com)** — generate and edit AI images with **GPT Image 2 / 2.5 / 2.6** and **Nano Banana 2 / 2.1 / Pro** directly from Claude Desktop, Cursor, Windsurf, Cline, Cherry Studio, or any MCP client, starting from **$0.008 per image**.

- **Zero dependencies** — pure Node.js (18.17+) over stdio.
- **Fixed price per image** — same credits at 1K, 2K, and 4K, with no charge for failed or timed-out requests.
- **5 free images included** — new accounts get 5 free 1K images (`gpt-image-2`, `gpt-image-2.5`, `gpt-image-2.6`) usable directly via API & MCP.

## Tools

| Tool | Description |
| --- | --- |
| `generate_image` | Text-to-image via `POST /v1/images/generations`, supports 1K–4K, PNG/JPEG/WebP/GIF/SVG, and optional local `save_path`. |
| `edit_image` | Image editing with one or more reference images (`https://` URLs or local files) via `POST /v1/images/edits`. |
| `list_models` | Lists all 17 live models via `GET /v1/models`. |

## Quick start

1. Sign up and create an API key at **[cheapestimagen.com/app/api-keys](https://cheapestimagen.com/app/api-keys)** (starts with `sk-cheap-`).
2. Add the server to your MCP client configuration:

### Claude Desktop / Cursor / Windsurf

```json
{
  "mcpServers": {
    "cheapest-imagen": {
      "command": "npx",
      "args": ["-y", "github:henrybergmann/cheapest-imagen-mcp"],
      "env": {
        "CHEAPEST_IMAGEN_API_KEY": "sk-cheap-YOUR_KEY"
      }
    }
  }
}
```

### Run from source

```bash
node ./index.mjs
```

## Popular Models & Pricing ($100 pack)

| Model ID | Maker | Resolution | Price / image | Free trial |
| --- | --- | --- | --- | --- |
| `gpt-image-2` | OpenAI | 1K | $0.008 | Yes |
| `gpt-image-2.6` | OpenAI | 1K (PNG/GIF/SVG) | $0.008 | Yes |
| `nano-banana-2` | Google | 1K / 2K / 4K | $0.012 | Paid |
| `nano-banana-2.1` | Google | 1K / 2K / 4K | $0.012 | Paid |
| `nano-banana-pro` | Google | 1K / 2K / 4K | $0.020 | Paid |
| `gpt-image-2.6-flare` | OpenAI | 1K / 2K / 4K | $0.020 | Paid |
| `gpt-image-2.6-sunburst` | OpenAI | 1K / 2K / 4K | $0.025 | Paid |

Full model list, sizes, and API docs: **[cheapestimagen.com/docs](https://cheapestimagen.com/docs)** · **[Pricing](https://cheapestimagen.com/pricing)** · **[Models](https://cheapestimagen.com/models)**.

## Acknowledgments

Built with the [Model Context Protocol](https://modelcontextprotocol.io/) specification. Thanks to the open-source developer community and [LINUX DO](https://linux.do/) for feedback and inspiration.

## License

MIT
