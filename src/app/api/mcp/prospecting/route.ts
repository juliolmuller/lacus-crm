import { mcpPost } from '@/lib/mcp/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Routine connector: only the prospecting tools (least privilege, PLAN D1).
export const POST = mcpPost('prospecting');
