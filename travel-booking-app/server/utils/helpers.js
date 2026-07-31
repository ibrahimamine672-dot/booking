/**
 * Shared security helper functions.
 *
 * ═══════════════════════════════════════════════════════
 * Centralised here to avoid duplication across controllers.
 * ═══════════════════════════════════════════════════════
 */

/**
 * Return `val` only when it is a string; otherwise return `null`.
 * Prevents NoSQL injection attacks where an attacker passes an object/array
 * (e.g. `{ "$ne": "" }`) as a query parameter value.
 *
 * @param {unknown} val
 * @returns {string|null}
 */
function sanitizeString(val) {
  return typeof val === "string" ? val : null;
}

/**
 * Escape HTML-special characters so the string can be safely interpolated
 * into an HTML context without causing XSS.
 *
 * Escapes: & " ' < >
 *
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

module.exports = { sanitizeString, escapeHtml };
