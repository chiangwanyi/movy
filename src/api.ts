export interface InstanceInfo {
  folder: string;
  path: string;
  name: string;
  label: string;
  readonly: boolean;
  mtime: number;
  size: number;
}

export interface ExportInfo {
  name: string;
  format: 'webm' | 'png';
  size: number;
  mtime: number;
}

async function json<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `${res.status} ${res.statusText}`);
  }
  return data as T;
}

export async function listInstances(): Promise<InstanceInfo[]> {
  return json<{ items: InstanceInfo[] }>(await fetch('/api/instances')).then((d) => d.items);
}

export async function createInstance(name: string): Promise<InstanceInfo> {
  return json<InstanceInfo>(
    await fetch('/api/instances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
  );
}

export async function readInstance(path: string): Promise<InstanceInfo & { content: string }> {
  return json(await fetch(`/api/instances/${encodeURIComponent(path)}`));
}

export async function saveInstance(path: string, content: string): Promise<InstanceInfo> {
  return json(
    await fetch(`/api/instances/${encodeURIComponent(path)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    })
  );
}

export async function deleteInstance(path: string): Promise<void> {
  await json(
    await fetch(`/api/instances/${encodeURIComponent(path)}`, { method: 'DELETE' })
  );
}

export async function listExports(): Promise<ExportInfo[]> {
  return json<{ items: ExportInfo[] }>(await fetch('/api/exports')).then((d) => d.items);
}

export async function uploadExport(name: string, format: string, blob: Blob): Promise<ExportInfo> {
  const q = new URLSearchParams({ name, format });
  return json<ExportInfo>(
    await fetch(`/api/exports?${q}`, { method: 'POST', body: blob })
  );
}

export function exportDownloadUrl(name: string): string {
  return `/api/exports/${encodeURIComponent(name)}`;
}

export async function deleteExport(name: string): Promise<void> {
  await json(await fetch(`/api/exports/${encodeURIComponent(name)}`, { method: 'DELETE' }));
}