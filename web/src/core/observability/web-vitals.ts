import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';

export interface WebVitalSnapshot {
  name: Metric['name'];
  value: number;
  rating: Metric['rating'];
}

type VitalListener = (metric: WebVitalSnapshot) => void;

const latestMetrics = new Map<Metric['name'], WebVitalSnapshot>();
const listeners = new Set<VitalListener>();
let initialized = false;

function handleMetric(metric: Metric): void {
  const snapshot: WebVitalSnapshot = {
    name: metric.name,
    value:
      Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value) /
      (metric.name === 'CLS' ? 1000 : 1),
    rating: metric.rating,
  };
  latestMetrics.set(metric.name, snapshot);
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function initWebVitals(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  onCLS(handleMetric);
  onFCP(handleMetric);
  onINP(handleMetric);
  onLCP(handleMetric);
  onTTFB(handleMetric);
}

export function subscribeWebVitals(listener: VitalListener): () => void {
  listeners.add(listener);
  for (const metric of latestMetrics.values()) {
    listener(metric);
  }
  return () => {
    listeners.delete(listener);
  };
}
