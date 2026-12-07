import { Activity, Gauge, Package, Shield, Users } from 'lucide-react';
import { Profiler, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '@/app/store/hooks';
import { env } from '@/config/env';
import { RealtimeClient, type RealtimeMessage } from '@/core/api/realtime.client';
import { subscribeWebVitals, type WebVitalSnapshot } from '@/core/observability/web-vitals';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/shared/components/ui/accordion';
import { Badge } from '@/shared/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';

export function DashboardPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('nav.dashboard'));
  const user = useAppSelector((state) => state.auth.user);

  const [vitals, setVitals] = useState<WebVitalSnapshot[]>([]);
  const [realtimeEvents, setRealtimeEvents] = useState<RealtimeMessage[]>([]);

  useEffect(() => {
    const unsubVitals = subscribeWebVitals((metric) => {
      setVitals((prev) => {
        const next = prev.filter((m) => m.name !== metric.name);
        return [...next, metric];
      });
    });

    const rtClient = new RealtimeClient(env.VITE_REALTIME_URL, 'ws');
    rtClient.connect();
    const unsubRt = rtClient.subscribe((msg) => {
      setRealtimeEvents((prev) => [msg, ...prev].slice(0, 10));
    });

    return () => {
      unsubVitals();
      unsubRt();
      rtClient.disconnect();
    };
  }, []);

  return (
    <Profiler id="DashboardPage" onRender={() => undefined}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.dashboard')}</h1>
          <p className="text-sm text-muted-foreground">
            Welcome back, {user?.fullName ?? 'Administrator'}.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Assigned Roles</CardTitle>
              <Shield className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-1">
                {(user?.roles ?? []).map((role) => (
                  <Badge key={role}>{role}</Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Active Permissions</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{user?.permissions.length ?? 0}</div>
              <p className="text-xs text-muted-foreground">RBAC claims enforced server-side</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Auth Transport</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold uppercase">{env.VITE_AUTH_MODE}</div>
              <p className="text-xs text-muted-foreground">Rotating JWT session strategy</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Core Web Vitals</CardTitle>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button type="button" aria-label="Web Vitals Info">
                    <Gauge className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  Live browser performance telemetry (CLS, FCP, INP, LCP, TTFB)
                </TooltipContent>
              </Tooltip>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{vitals.length} tracked</div>
              <p className="text-xs text-muted-foreground">Observed via web-vitals</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="observability">
          <TabsList>
            <TabsTrigger value="observability">Observability & Vitals</TabsTrigger>
            <TabsTrigger value="architecture">Architecture Highlights</TabsTrigger>
          </TabsList>

          <TabsContent value="observability" className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Core Web Vitals</CardTitle>
                <CardDescription>
                  Metrics captured continuously from user interactions
                </CardDescription>
              </CardHeader>
              <CardContent>
                {vitals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Interact with the app to collect LCP, INP, and CLS snapshots.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {vitals.map((m) => (
                      <div key={m.name} className="flex items-center justify-between text-sm">
                        <span className="font-mono font-medium">{m.name}</span>
                        <div className="flex items-center gap-2">
                          <span>{m.value}</span>
                          <Badge variant={m.rating === 'good' ? 'success' : 'warning'}>
                            {m.rating}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  Realtime Stream
                </CardTitle>
                <CardDescription>
                  WebSocket / SSE adapter ({env.VITE_REALTIME_URL || 'idle until configured'})
                </CardDescription>
              </CardHeader>
              <CardContent>
                {realtimeEvents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No realtime messages yet. Configure{' '}
                    <code className="font-mono">VITE_REALTIME_URL</code> to stream live events.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {realtimeEvents.map((ev, i) => (
                      <li key={i} className="rounded border p-2">
                        <span className="font-semibold">{ev.type}</span> — {ev.timestamp}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="architecture">
            <Card>
              <CardContent className="pt-6">
                <Accordion type="single" collapsible>
                  <AccordionItem value="state">
                    <AccordionTrigger>Strict State Boundaries</AccordionTrigger>
                    <AccordionContent>
                      Client session & UI preferences live in Redux Toolkit, server entities live in
                      TanStack Query with optimistic updates & key factories, form state in React
                      Hook Form + Zod, and table filters/pagination in URL search parameters.
                    </AccordionContent>
                  </AccordionItem>
                  <AccordionItem value="security">
                    <AccordionTrigger>XSS, CSRF & Token Refresh Protection</AccordionTrigger>
                    <AccordionContent>
                      Access tokens stay in memory (never localStorage), concurrent 401s share a
                      single refresh queue with infinite-loop guards, and CSP headers + URL
                      sanitization mitigate XSS.
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </Profiler>
  );
}
