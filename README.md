# Childcare Licensing and Inspection Intelligence MCP Server

Childcare licensing + inspection data, NY + DE. WRF: status_change, violation_increase, expiry_30d.

Live at **https://childcare-mcp.jzeichner.workers.dev/mcp** (MCP Streamable HTTP). Free read-only tools; a free API key raises limits. Privacy: https://classactionhero.app/privacy/ Support: press@classactionhero.app

Tools: add_to_roster, check_roster, coverage, inspection_history, market_benchmark, provider_detail, search_providers

```json
{
  "mcpServers": {
    "childcare": {
      "url": "https://childcare-mcp.jzeichner.workers.dev/mcp",
      "type": "streamable-http"
    }
  }
}
```

Registry: `app.classactionhero/childcare-intel` v1.0.0, Official MCP Registry status active, read back 2026-12-28 (registry-readback.json in the payer-first program folder).
