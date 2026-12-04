'use client';

import { Analytics } from '@vercel/analytics/next';

import { redactAnalyticsEvent } from '@/lib/analytics/before-send';

// Client wrapper: `beforeSend` is a function and does not cross the Server → Client boundary from the layout.
export function WebAnalytics(): React.JSX.Element {
  return <Analytics beforeSend={redactAnalyticsEvent} />;
}
