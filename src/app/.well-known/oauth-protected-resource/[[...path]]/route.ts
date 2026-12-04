import { getAuth } from '@/lib/auth/auth';

export const dynamic = 'force-dynamic';

// RFC 9728 (`/api/mcp` and `/api/mcp/prospecting`): the mcp() plugin builds the document, via onRequest.
export const GET = (req: Request): Promise<Response> => getAuth().handler(req);
