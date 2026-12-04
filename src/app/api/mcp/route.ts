import { mcpPost } from '@/lib/mcp/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// POST only (stateless): GET and DELETE respond 405.
export const POST = mcpPost('full');
