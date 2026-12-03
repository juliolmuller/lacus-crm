import { jobAuthorized } from '@/lib/api/job-auth';
import { getDb } from '@/lib/db';
import { runResumeDealsJob } from '@/lib/services/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Daily resume of postponed deals (06:00 UTC, Vercel Cron by GET). POST is
 * accepted for a manual run. Idempotent by `X-Run-Id`; without an id every call
 * runs (the job is safe to repeat).
 */
async function handle(req: Request): Promise<Response> {
  if (!(await jobAuthorized(req))) return new Response('Não autorizado', { status: 401 });

  const executionId = req.headers.get('ce-id') ?? req.headers.get('x-run-id');
  const result = await runResumeDealsJob(getDb(), { executionId });

  // 500 when the step fails so Vercel Cron records the failure (the next day's run recovers)
  const failed = !result.duplicate && result.status === 'error';

  return Response.json(result, {
    status: failed ? 500 : 200,
    headers: { 'cache-control': 'no-store' },
  });
}

export { handle as GET, handle as POST };
