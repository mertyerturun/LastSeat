import { SpanKind, SpanStatusCode, trace, context } from '@opentelemetry/api';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

export function tracing(url) {
  if (!url) return null;
  const provider = new NodeTracerProvider({
    resource: resourceFromAttributes({ 'service.name': 'lastseat' }),
    spanProcessors: [
      new BatchSpanProcessor(new OTLPTraceExporter({ url }), { scheduledDelayMillis: 1000 }),
    ],
  });
  const tracer = provider.getTracer('lastseat');
  return {
    close: () => provider.shutdown(),
    request(name, id) {
      const root = tracer.startSpan(name, {
        kind: SpanKind.SERVER,
        attributes: { 'request.id': id },
      });
      const parent = trace.setSpan(context.active(), root);
      return {
        id: root.spanContext().traceId,
        transaction(label, fn) {
          const span = tracer.startSpan(
            'sqlite.' + label,
            { kind: SpanKind.CLIENT, attributes: { 'db.system.name': 'sqlite' } },
            parent,
          );
          try {
            return fn();
          } catch (e) {
            span.setStatus({ code: SpanStatusCode.ERROR });
            throw e;
          } finally {
            span.end();
          }
        },
        finish(status, event) {
          root.setAttribute('http.response.status_code', status);
          root.addEvent(event);
          if (status >= 500) root.setStatus({ code: SpanStatusCode.ERROR });
          root.end();
        },
      };
    },
  };
}
