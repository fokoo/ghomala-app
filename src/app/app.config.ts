import { ApplicationConfig, provideZoneChangeDetection, InjectionToken } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { routes } from './app.routes';

// Ports
import { AUDIO_STORAGE } from './shared/ports/audio-storage.port';
import { WORD_REPOSITORY } from './shared/ports/word-repository.port';
import { CHAPTER_REPOSITORY } from './shared/ports/chapter-repository.port';
import { LITERATURE_REPOSITORY } from './shared/ports/literature-repository.port';

// Adapters — swap these lines to change backend
import { CloudflareAudioAdapter } from './shared/adapters/cloudflare-audio.adapter';
import { SupabaseWordAdapter } from './shared/adapters/supabase-word.adapter';
import { FirestoreChapterAdapter } from './shared/adapters/firestore-chapter.adapter';
import { FirestoreLiteratureAdapter } from './shared/adapters/firestore-literature.adapter';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideAnimationsAsync(),

    // ── Storage backend (swap adapter here to change audio storage) ──
    { provide: AUDIO_STORAGE,      useClass: CloudflareAudioAdapter },

    // ── Database backends ────────────────────────────────────────────
    { provide: WORD_REPOSITORY,      useClass: SupabaseWordAdapter      },
    { provide: CHAPTER_REPOSITORY,   useClass: FirestoreChapterAdapter  },
    { provide: LITERATURE_REPOSITORY, useClass: FirestoreLiteratureAdapter },
  ],
};
