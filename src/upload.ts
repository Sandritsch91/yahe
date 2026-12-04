/**
 * The upload request shared by images and files: a multipart POST of one file, answered with JSON `{ "link" }`.
 */
import type { Yahe } from './yahe';

export interface UploadConfig {
  url: string;
  param: string;
  params: Record<string, string>;
  method: string;
  headers: Record<string, string>;
}

export interface UploadResult {
  ok: boolean;
  status: number;
  text: string;
  json: { link?: string } | null;
}

/** Uploads running per editor: the uploading state lasts until the last one ends. */
const running = new WeakMap<Yahe, number>();

/** Sends a file; the editor shows its uploading state meanwhile. Rejects on network errors. */
export async function postFile(editor: Yahe, file: File, cfg: UploadConfig): Promise<UploadResult> {
  const body = new FormData();
  body.append(cfg.param, file, file.name);
  for (const [k, v] of Object.entries(cfg.params)) {
    body.append(k, v);
  }
  running.set(editor, (running.get(editor) ?? 0) + 1);
  editor.box.classList.add('yahe--uploading');
  try {
    const res = await fetch(cfg.url, {
      method: cfg.method,
      headers: cfg.headers,
      body,
      credentials: 'same-origin',
    });
    const text = await res.text();
    let json: { link?: string } | null = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, text, json };
  } finally {
    const left = (running.get(editor) ?? 1) - 1;
    running.set(editor, left);
    if (!left) editor.box.classList.remove('yahe--uploading');
  }
}
