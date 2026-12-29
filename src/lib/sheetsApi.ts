// Klien Google Sheets API v4 dengan Service Account JWT (tanpa dependensi tambahan).
import crypto from "node:crypto";

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

export function extractSpreadsheetId(input: string): string {
  const s = (input || "").trim();
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(s) ? s : "";
}

export function serviceAccountEmail(): string {
  return process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "";
}

function privateKey(): string {
  return (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "").replace(/\\n/g, "\n");
}

async function getAccessToken(): Promise<string> {
  const email = serviceAccountEmail();
  const key = privateKey();
  if (!email || !key) throw new Error("Kredensial Google Service Account belum diatur di environment.");

  const g = globalThis as unknown as { _gToken?: { token: string; exp: number } };
  if (g._gToken && g._gToken.exp > Date.now() + 60_000) return g._gToken.token;

  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }))}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned), key).toString("base64url");
  const jwt = `${unsigned}.${sig}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) throw new Error("Gagal mengambil token Google: " + (body.error_description || body.error || res.status));
  g._gToken = { token: body.access_token, exp: Date.now() + Number(body.expires_in || 3600) * 1000 };
  return body.access_token;
}

async function api<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`https://sheets.googleapis.com/v4/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || `HTTP ${res.status}`;
    if (res.status === 403 || res.status === 404) {
      throw new Error(`${msg} — Pastikan spreadsheet dibagikan (Editor) ke ${serviceAccountEmail()} dan Google Sheets API aktif.`);
    }
    throw new Error(`Google Sheets API: ${msg}`);
  }
  return json as T;
}

export type SheetMeta = { properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number; columnCount?: number } } };

export async function getSpreadsheet(spreadsheetId: string): Promise<{ properties?: { title?: string }; sheets?: SheetMeta[] }> {
  return api("GET", `spreadsheets/${spreadsheetId}`);
}

export async function batchUpdateRequests(spreadsheetId: string, requests: Record<string, unknown>[]): Promise<void> {
  for (let i = 0; i < requests.length; i += 400) {
    await api("POST", `spreadsheets/${spreadsheetId}:batchUpdate`, { requests: requests.slice(i, i + 400) });
  }
}

export async function batchGetValues(spreadsheetId: string, ranges: string[]): Promise<(unknown[][] | undefined)[]> {
  if (!ranges.length) return [];
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&") + "&valueRenderOption=FORMATTED_VALUE";
  const out = await api<{ valueRanges?: { values?: unknown[][] }[] }>("GET", `spreadsheets/${spreadsheetId}/values:batchGet?${qs}`);
  return ranges.map((_, i) => out.valueRanges?.[i]?.values);
}

export async function updateValues(spreadsheetId: string, data: { range: string; values: unknown[][] }[]): Promise<void> {
  for (let i = 0; i < data.length; i += 400) {
    await api("POST", `spreadsheets/${spreadsheetId}/values:batchUpdate`, { valueInputOption: "RAW", data: data.slice(i, i + 400) });
  }
}

export async function appendValues(spreadsheetId: string, tabName: string, values: unknown[][]): Promise<void> {
  if (!values.length) return;
  await api("POST", `spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`'${tabName}'!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values });
}

export async function clearValues(spreadsheetId: string, range: string): Promise<void> {
  await api("POST", `spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`, {});
}

export function colLetter(index0: number): string {
  let n = index0 + 1, s = "";
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
