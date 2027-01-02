/* Deterministic ingest -> normalize -> analyze -> score pipeline. Pure ESM. */
import { TOOL, VERSION, scoreReport, rulesFromFindings } from './rules.js';

export const analyze = function(raw) {
      const items = [], seen = new Map(), weak = /^(123+|123456|password|passw0rd|admin|admin123|changeme|secret|test|default|root)$/i;
      let count = 0;
      String(raw || "").split(/\r?\n/).forEach((line, idx) => {
        const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!m) return;
        count++;
        const k = m[1], v = m[2].trim().replace(/^["']|["']$/g, ""), where = "line " + (idx + 1);
        if (seen.has(k.toUpperCase())) items.push({id:"DUPLICATE_KEY", level:"high", where, message:"Duplicate key '" + k + "' (case-insensitive, first seen on line " + seen.get(k.toUpperCase()) + ")"});
        else seen.set(k.toUpperCase(), idx + 1);
        if (!v) items.push({id:"EMPTY_VALUE", level:"warn", where, message:"'" + k + "' has an empty value"});
        else if (weak.test(v)) items.push({id:"WEAK_SECRET", level:"high", where, message:"'" + k + "' uses a predictable placeholder value"});
        if (!/^[A-Z0-9_]+$/.test(k)) items.push({id:"BAD_NAMING", level:"info", where, message:"'" + k + "' is not UPPER_SNAKE_CASE"});
        if (/KEY|SECRET|TOKEN|PASS/i.test(k) && v.length < 16) items.push({id:"SHORT_SECRET", level:"warn", where, message:"Secret-like key '" + k + "' has a short value"});
      });
      return {
        tool: "env-hygiene",
        summary: "Checked " + count + " environment variables and found " + items.length + " findings.",
        metrics: {variables:count, unique:seen.size, findings:items.length},
        items
      };
    };

export function normalizeInput(raw, opts){
  let text = String(raw == null ? '' : raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const maxLines = Math.max(1, Number(opts && opts.maxLines) || 100000);
  const lines = text.split('\n');
  const truncated = lines.length > maxLines;
  return { text: truncated ? lines.slice(0, maxLines).join('\n') : text, truncated: truncated };
}

export function checksum(text){
  let h = 2166136261;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function ingest(raw, opts){
  const norm = normalizeInput(raw, opts);
  const bytes = new TextEncoder().encode(norm.text).length;
  return { text: norm.text, bytes: bytes, lines: norm.text ? norm.text.split('\n').length : 0, checksum: checksum(norm.text), truncated: norm.truncated };
}

export function analyzeDocument(raw, opts){
  const input = ingest(raw, opts);
  const parsed = analyze(input.text, opts) || { summary: '', metrics: {}, items: [] };
  const sc = scoreReport(parsed);
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  return {
    tool: TOOL,
    version: VERSION,
    summary: parsed.summary || '',
    metrics: Object.assign({}, parsed.metrics || {}, {
      bytes: input.bytes, lines: input.lines, checksum: input.checksum,
      findings: items.length, score: sc.score, grade: sc.grade,
      high: sc.counts.high, warn: sc.counts.warn, info: sc.counts.info
    }),
    score: sc.score,
    grade: sc.grade,
    counts: sc.counts,
    items: items,
    rules: rulesFromFindings(parsed)
  };
}
