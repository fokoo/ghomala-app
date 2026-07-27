import { Injectable } from '@angular/core';
import { IAudioStorage } from '../ports/audio-storage.port';
import { SupabaseService } from '../services/supabase.service';

/** Legacy adapter — kept for reference. Switch back in app.config.ts if needed. */
@Injectable()
export class SupabaseAudioAdapter implements IAudioStorage {
  private readonly bucket = 'word-media';

  constructor(private supa: SupabaseService) {}

  async uploadWordAudio(file: File, idGhom: string, _idToken: string): Promise<string> {
    const path = `audio/${idGhom}.m4a`;
    const { error } = await this.supa.storage
      .from(this.bucket)
      .upload(path, file, { upsert: true, contentType: 'audio/mp4' });
    if (error) throw new Error('Supabase upload failed: ' + error.message);
    return this.supa.storage.from(this.bucket).getPublicUrl(path).data.publicUrl;
  }

  getWordAudioUrl(idGhom: string): string {
    return this.supa.storage
      .from(this.bucket)
      .getPublicUrl(`audio/${idGhom}.m4a`).data.publicUrl;
  }
}
