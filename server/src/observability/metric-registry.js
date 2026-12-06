const ALLOWED_LABEL_KEYS = new Set([
  'route',
  'method',
  'status_class',
  'operation',
  'provider',
  'channel',
  'outcome',
  'environment',
  'command',
  'error_code',
  'error_category',
  'payment_status',
  'booking_status',
  'failure_code',
  'room_category',
  'purpose',
  'failure_category',
  'index_used',
  'operation_group',
  'http_status_class',
]);

const DEFAULT_MAX_SERIES = 200;
const DEFAULT_MAX_HISTOGRAM_SAMPLES = 250;
const DEFAULT_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];

function sanitizeLabelValue(value) {
  if (value === undefined || value === null || value === '') return 'unknown';
  const normalized = String(value)
    .trim()
    .replace(/[^A-Za-z0-9_.:/-]/g, '_')
    .slice(0, 64);
  return normalized || 'unknown';
}

export function normalizeLabels(labels = {}) {
  const clean = {};
  for (const key of Object.keys(labels).sort()) {
    if (!ALLOWED_LABEL_KEYS.has(key)) continue;
    clean[key] = sanitizeLabelValue(labels[key]);
  }
  return clean;
}

function seriesKey(labels) {
  const entries = Object.entries(labels);
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${k}=${v}`).join('|');
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

export class MetricRegistry {
  constructor({
    maxSeriesPerMetric = DEFAULT_MAX_SERIES,
    maxHistogramSamples = DEFAULT_MAX_HISTOGRAM_SAMPLES,
    onEmit = null,
  } = {}) {
    this.maxSeriesPerMetric = maxSeriesPerMetric;
    this.maxHistogramSamples = maxHistogramSamples;
    this.onEmit = onEmit;
    this.startedAt = new Date().toISOString();
    this.metrics = new Map();
  }

  _ensureMetric(name, type, help, buckets = DEFAULT_BUCKETS) {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, {
        name,
        type,
        help,
        buckets,
        series: new Map(),
      });
    }
    return this.metrics.get(name);
  }

  _getOrCreateSeries(metric, labels, createInitial) {
    const cleanLabels = normalizeLabels(labels);
    let key = seriesKey(cleanLabels);
    if (!metric.series.has(key) && metric.series.size >= this.maxSeriesPerMetric) {
      const overflowLabels = { ...cleanLabels, _overflow: 'true' };
      key = '__overflow__';
      if (!metric.series.has(key)) {
        metric.series.set(key, { labels: overflowLabels, ...createInitial() });
      }
      return { series: metric.series.get(key), labels: overflowLabels };
    }
    if (!metric.series.has(key)) {
      metric.series.set(key, { labels: cleanLabels, ...createInitial() });
    }
    return { series: metric.series.get(key), labels: cleanLabels };
  }

  _emit(type, name, value, labels) {
    if (typeof this.onEmit === 'function') {
      this.onEmit({ type, name, value, labels });
    }
  }

  incCounter(name, labels = {}, amount = 1, help = '') {
    const value = Number.isFinite(amount) && amount >= 0 ? amount : 1;
    const metric = this._ensureMetric(name, 'counter', help);
    const { series, labels: cleanLabels } = this._getOrCreateSeries(metric, labels, () => ({ value: 0 }));
    series.value += value;
    this._emit('counter', name, value, cleanLabels);
    return series.value;
  }

  setGauge(name, labels = {}, value = 0, help = '') {
    const num = Number.isFinite(value) ? value : 0;
    const metric = this._ensureMetric(name, 'gauge', help);
    const { series, labels: cleanLabels } = this._getOrCreateSeries(metric, labels, () => ({ value: 0 }));
    series.value = num;
    this._emit('gauge', name, num, cleanLabels);
    return series.value;
  }

  incGauge(name, labels = {}, delta = 1, help = '') {
    const num = Number.isFinite(delta) ? delta : 0;
    const metric = this._ensureMetric(name, 'gauge', help);
    const { series } = this._getOrCreateSeries(metric, labels, () => ({ value: 0 }));
    series.value = Math.max(0, series.value + num);
    return series.value;
  }

  observeHistogram(name, labels = {}, value = 0, help = '', buckets = DEFAULT_BUCKETS) {
    const num = Number.isFinite(value) && value >= 0 ? value : 0;
    const metric = this._ensureMetric(name, 'histogram', help, buckets);
    const { series, labels: cleanLabels } = this._getOrCreateSeries(metric, labels, () => ({
      count: 0,
      sum: 0,
      min: null,
      max: null,
      samples: [],
      bucketCounts: Object.fromEntries(metric.buckets.map((b) => [String(b), 0])),
      infCount: 0,
    }));
    series.count += 1;
    series.sum += num;
    series.min = series.min === null ? num : Math.min(series.min, num);
    series.max = series.max === null ? num : Math.max(series.max, num);
    for (const bound of metric.buckets) {
      if (num <= bound) {
        series.bucketCounts[String(bound)] += 1;
      }
    }
    series.infCount += 1;
    series.samples.push(num);
    if (series.samples.length > this.maxHistogramSamples) {
      series.samples.shift();
    }
    this._emit('histogram', name, Math.round(num * 100) / 100, cleanLabels);
  }

  getCounterTotal(name, filterFn = null) {
    const metric = this.metrics.get(name);
    if (!metric) return 0;
    let total = 0;
    for (const entry of metric.series.values()) {
      if (!filterFn || filterFn(entry.labels)) {
        total += entry.value;
      }
    }
    return total;
  }

  getHistogramSummary(name, filterFn = null) {
    const metric = this.metrics.get(name);
    if (!metric) {
      return { count: 0, sumMs: 0, avgMs: 0, minMs: 0, maxMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0 };
    }
    let count = 0;
    let sum = 0;
    let min = null;
    let max = null;
    const samples = [];
    for (const entry of metric.series.values()) {
      if (filterFn && !filterFn(entry.labels)) continue;
      count += entry.count;
      sum += entry.sum;
      if (entry.min !== null) min = min === null ? entry.min : Math.min(min, entry.min);
      if (entry.max !== null) max = max === null ? entry.max : Math.max(max, entry.max);
      samples.push(...entry.samples);
    }
    samples.sort((a, b) => a - b);
    return {
      count,
      sumMs: Math.round(sum * 100) / 100,
      avgMs: count > 0 ? Math.round((sum / count) * 100) / 100 : 0,
      minMs: min === null ? 0 : Math.round(min * 100) / 100,
      maxMs: max === null ? 0 : Math.round(max * 100) / 100,
      p50Ms: percentile(samples, 50),
      p95Ms: percentile(samples, 95),
      p99Ms: percentile(samples, 99),
    };
  }

  snapshot() {
    const counters = {};
    const gauges = {};
    const histograms = {};

    for (const metric of this.metrics.values()) {
      const entries = [];
      for (const entry of metric.series.values()) {
        if (metric.type === 'histogram') {
          const sorted = [...entry.samples].sort((a, b) => a - b);
          entries.push({
            labels: entry.labels,
            count: entry.count,
            sumMs: Math.round(entry.sum * 100) / 100,
            avgMs: entry.count > 0 ? Math.round((entry.sum / entry.count) * 100) / 100 : 0,
            p50Ms: percentile(sorted, 50),
            p95Ms: percentile(sorted, 95),
            p99Ms: percentile(sorted, 99),
            buckets: entry.bucketCounts,
          });
        } else {
          entries.push({ labels: entry.labels, value: entry.value });
        }
      }
      if (metric.type === 'counter') counters[metric.name] = entries;
      else if (metric.type === 'gauge') gauges[metric.name] = entries;
      else if (metric.type === 'histogram') histograms[metric.name] = entries;
    }

    return {
      runtimeLocal: true,
      note: 'In-process metrics are runtime-local and reset when a serverless or Node.js instance restarts.',
      startedAt: this.startedAt,
      uptimeSeconds: Math.round(process.uptime()),
      counters,
      gauges,
      histograms,
    };
  }

  reset() {
    this.metrics.clear();
    this.startedAt = new Date().toISOString();
  }
}
