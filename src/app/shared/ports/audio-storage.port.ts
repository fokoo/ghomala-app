/**
 * IAudioStorage — port for audio file storage.
 * Swap adapter in app.config.ts to change backend.
 * Adapters: CloudflareAudioAdapter | SupabaseAudioAdapter
 */
export interface IAudioStorage {
  uploadWordAudio(file: File, idGhom: string, idToken: string): Promise<string>;
  getWordAudioUrl(idGhom: string): string;
}
export const AUDIO_STORAGE = 'AUDIO_STORAGE';
