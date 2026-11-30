import "server-only";
import { JWT } from "google-auth-library";

const BASE = "https://sheets.googleapis.com/v4/spreadsheets";
let client: JWT | null = null;

function auth(): JWT {
  if (!client) {
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!email || !key) {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY belum diset");
    }
    client = new JWT({
      email,
      key,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }
  return client;
}

function sheetId(): string {
  const id = process.env.SHEET_ID;
  if (!id) throw new Error("SHEET_ID belum diset");
  return id;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const { token } = await auth().getAccessToken();
  const res = await fetch(`${BASE}/${sheetId()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Sheets API ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

export type Grid = string[][];

/** Baca beberapa range sekaligus dalam satu request (nilai seperti yang tampil di sheet). */
export async function batchGet(ranges: string[]): Promise<Grid[]> {
  const q = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&");
  const data = await call<{ valueRanges: { values?: Grid }[] }>(
    `/values:batchGet?${q}&valueRenderOption=FORMATTED_VALUE`,
  );
  return data.valueRanges.map((v) => v.values ?? []);
}

/** Tulis nilai apa adanya (RAW), jadi "08:30" tetap teks dan tidak diubah jadi jam. */
export async function updateValues(range: string, values: Grid, input: "RAW" | "USER_ENTERED" = "RAW"): Promise<void> {
  await call(`/values/${encodeURIComponent(range)}?valueInputOption=${input}`, {
    method: "PUT",
    body: JSON.stringify({ values }),
  });
}

export async function appendValues(range: string, values: Grid): Promise<void> {
  await call(
    `/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values }) },
  );
}

export async function clearRanges(ranges: string[]): Promise<void> {
  await call(`/values:batchClear`, { method: "POST", body: JSON.stringify({ ranges }) });
}

type Meta = { properties: { locale: string }; sheets: { properties: { sheetId: number; title: string } }[] };

export async function spreadsheetMeta(): Promise<Meta> {
  return call<Meta>(`?fields=${encodeURIComponent("properties.locale,sheets.properties(sheetId,title)")}`);
}

export async function sheetTitles(): Promise<string[]> {
  return (await spreadsheetMeta()).sheets.map((s) => s.properties.title);
}

export async function batchUpdate(requests: unknown[]): Promise<void> {
  await call(`:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
}
