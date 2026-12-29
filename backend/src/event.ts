export type Detection = {label: string; confidence: number; box: number[]};
export type DetectionEvent = {id: string; userId?: string; timestamp: string; source: string; width: number; height: number; model: string; latencyMs: number; count: number; counts: Record<string, number>; detections: Detection[]};
export function isEvent(value: unknown): value is DetectionEvent {
  if (!value || typeof value !== 'object') return false;
  const e = value as DetectionEvent;
  return typeof e.id === 'string' && typeof e.timestamp === 'string' && Number.isFinite(Date.parse(e.timestamp)) &&
    ['image','webcam','video'].includes(e.source) && typeof e.model === 'string' &&
    Number.isFinite(e.latencyMs) && e.latencyMs >= 0 &&
    Number.isInteger(e.width) && e.width > 0 && Number.isInteger(e.height) && e.height > 0 &&
    Array.isArray(e.detections) && e.count === e.detections.length && !!e.counts && typeof e.counts === 'object' &&
    e.detections.every(d => d && typeof d.label === 'string' && Number.isFinite(d.confidence) && d.confidence >= 0 && d.confidence <= 1 &&
      Array.isArray(d.box) && d.box.length === 4 && d.box.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
}
export function historyLimit(v: unknown): number {
  const n = Number(v ?? 30);
  return Number.isFinite(n) ? Math.max(1, Math.min(100, Math.floor(n))) : 30;
}
