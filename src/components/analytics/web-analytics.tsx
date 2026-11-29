'use client';

import { Analytics } from '@vercel/analytics/next';

import { redactAnalyticsEvent } from '@/lib/analytics/before-send';

// Wrapper cliente: `beforeSend` é função e não atravessa a fronteira Server → Client a partir do layout.
export function WebAnalytics(): React.JSX.Element {
  return <Analytics beforeSend={redactAnalyticsEvent} />;
}
