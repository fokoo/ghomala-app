import { Injectable, NgZone } from '@angular/core';
import { IAudioStorage } from '../ports/audio-storage.port';
import { environment } from '../../../environments/environment';

@Injectable()
export class CloudflareAudioAdapter implements IAudioStorage {
  private readonly workerUrl = environment.cloudflareWorkerUrl;
  private readonly publicBaseUrl = environment.cloudflarePublicUrl;

  constructor(private zone: NgZone) {}

  async uploadWordAudio(file: File, idGhom: string, idToken: string): Promise<string> {
    const ext = 'm4a';
    const key = `audio/${idGhom}.${ext}`;
    const url = `${this.workerUrl}/upload-word?key=${encodeURIComponent(key)}`;

    console.log('[CloudflareAudio] uploading', file.name, '→', key);

    const res = await this.zone.runOutsideAngular(() => fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${idToken}`,
        'Content-Type': 'audio/mp4',
      },
      body: file,
    }));

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const detail = (err as any).error ?? res.statusText;
      const hint = res.status === 404
        ? ' — the Worker may not have the /upload-word route deployed yet (run "wrangler deploy")'
        : '';
      throw new Error(`Upload failed (${res.status}): ${detail}${hint}`);
    }

    const data = await res.json() as { url: string };
    console.log('[CloudflareAudio] OK:', data.url);
    return data.url;
  }

  getWordAudioUrl(idGhom: string): string {
    return `${this.publicBaseUrl}/audio/${idGhom}.m4a`;
  }
}
