import { trace } from '@opentelemetry/api';

export function initTelemetry(enabled: boolean): void {
  if (!enabled) return;
  // OpenTelemetry tracer hook initialized; full OTLP exporter wired in Phase 10.
  trace.getTracer('slotly-api', '0.1.0');
}
