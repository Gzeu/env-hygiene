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
export function formatText(r){
  const lines = ["=== Env Hygiene ===", r.summary || "", ""];
  if (r.metrics) lines.push("Metrics: " + Object.entries(r.metrics).filter(([,v]) => typeof v !== "object").map(([k,v]) => k + "=" + v).join(", "));
  const items = Array.isArray(r.items) ? r.items : [];
  lines.push("", "Findings (" + items.length + "):");
  items.forEach((f, i) => lines.push((i + 1) + "). [" + (f.level || "info") + "] " + (f.where || "-") + " " + (f.id || "") + ": " + (f.message || "")));
  return lines.join("\n");
}
export function formatJson(r){ return JSON.stringify(r, null, 2); }
