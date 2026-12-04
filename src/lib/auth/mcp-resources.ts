// Identifiers (RFC 8707/9728) of the two MCP servers and the app scopes. No server imports.
export const mcpResources = (baseUrl: string): { main: string; prospecting: string } => {
  const base = baseUrl.replace(/\/$/, '');

  return { main: `${base}/api/mcp`, prospecting: `${base}/api/mcp/prospecting` };
};

/**
 * PAT and OAuth scopes: the same ones, so the same `hasScope` works for both.
 */
export const SCOPES = ['read', 'write', 'prospecting'] as const;
export type Scope = (typeof SCOPES)[number];
