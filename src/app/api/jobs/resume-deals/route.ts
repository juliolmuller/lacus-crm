import { jobAuthorized } from '@/lib/api/job-auth';
import { getDb } from '@/lib/db';
import { runResumeDealsJob } from '@/lib/services/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Retomada diária das negociações adiadas (06:00 UTC, Vercel Cron por GET).
 * Aceita POST para disparo manual. Idempotente por `X-Run-Id`; sem id, cada
 * chamada roda (o job é seguro).
 */
async function handle(req: Request): Promise<Response> {
  if (!(await jobAuthorized(req))) return new Response('Não autorizado', { status: 401 });

  const executionId = req.headers.get('ce-id') ?? req.headers.get('x-run-id');
  const result = await runResumeDealsJob(getDb(), { executionId });

  // 500 quando a etapa falha: o Vercel Cron registra a falha (a execução do dia seguinte recupera)
  const failed = !result.duplicate && result.status === 'error';

  return Response.json(result, {
    status: failed ? 500 : 200,
    headers: { 'cache-control': 'no-store' },
  });
}

export { handle as GET, handle as POST };
