import { Component, Output, EventEmitter, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

// Base vowels/consonants — displayed directly
const BASE_KEYS = [
  { char: 'a',  label: 'a' },
  { char: 'e',  label: 'e' },
  { char: 'i',  label: 'i' },
  { char: 'o',  label: 'o' },
  { char: 'u',  label: 'u' },
  { char: 'm',  label: 'm' },
  { char: 'ə',  label: 'ə' },
  { char: 'ŋ',  label: 'ŋ' },
  { char: 'ʉ',  label: 'ʉ' },
  { char: 'ɔ',  label: 'ɔ' },
  { char: 'ɛ',  label: 'ɛ' },
  { char: 'ɑ',  label: 'ɑ' },
  { char: 'ç',  label: 'ç' },
  { char: 'ø',  label: 'ø' },
  { char: '\u02BC',  label: '\u02BC' },
];

// Combining diacritics — applied to preceding character OR shown with 'a' preview
// key = combining char, preview = how to show it on button
const TONE_KEYS = [
  { char: '\u0300', preview: 'à', label: 'grave ◌̀'    },
  { char: '\u0301', preview: 'á', label: 'acute ◌́'    },
  { char: '\u0302', preview: 'â', label: 'circumflex ◌̂' },
  { char: '\u030C', preview: 'ǎ', label: 'caron ◌̌'    },
];

@Component({
  selector: 'app-ghomala-keyboard',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    .kbd-section { margin-bottom: 6px; }
    .kbd-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .kbd-label {
      font-size: 0.62rem;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.1em;
      margin-right: 2px;
      white-space: nowrap;
      align-self: center;
      min-width: 44px;
    }
    .kbd-key {
      min-width: 30px;
      height: 28px;
      padding: 0 7px;
      background: var(--bg-elevated);
      border: 1px solid var(--border-light);
      border-radius: 5px;
      color: var(--text-primary);
      font-family: var(--font-display);
      font-size: 0.95rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 0.1s, border-color 0.1s, color 0.1s;
      user-select: none;
      line-height: 1;
    }
    .kbd-key:hover {
      background: var(--amber-dim);
      border-color: var(--amber);
      color: var(--amber);
    }
    .kbd-key:active { transform: translateY(1px); }
    .kbd-key.upper {
      background: var(--bg-card);
      border-color: var(--amber);
      color: var(--amber);
      font-weight: 700;
    }
    .kbd-key.tone {
      font-size: 1rem;
      min-width: 36px;
    }
    .kbd-toggle {
      font-size: 0.7rem;
      padding: 0 8px;
      height: 24px;
      border-radius: 4px;
      cursor: pointer;
      border: 1px solid var(--border-light);
      background: var(--bg-elevated);
      color: var(--text-muted);
      transition: all 0.1s;
    }
    .kbd-toggle.active {
      background: var(--amber-dim);
      border-color: var(--amber);
      color: var(--amber);
    }
  `],
  template: `
    <div>
      <!-- Base characters row -->
      <div class="kbd-section">
        <div class="kbd-row">
          <span class="kbd-label">Letters</span>
          @for (k of baseKeys; track k.char) {
            <button type="button" class="kbd-key"
                    [class.upper]="uppercase()"
                    [title]="uppercase() ? k.char.toUpperCase() : k.char"
                    (click)="emit(uppercase() ? k.char.toUpperCase() : k.char)">
              {{ uppercase() ? k.char.toUpperCase() : k.char }}
            </button>
          }
          <button type="button" class="kbd-toggle" [class.active]="uppercase()"
                  (click)="uppercase.set(!uppercase())"
                  title="Toggle uppercase">
            {{ uppercase() ? 'ABC' : 'abc' }}
          </button>
        </div>
      </div>

      <!-- Tone / diacritic row -->
      <div class="kbd-section">
        <div class="kbd-row">
          <span class="kbd-label">Tones</span>
          @for (k of toneKeys; track k.char) {
            <button type="button" class="kbd-key tone"
                    [title]="k.label"
                    (click)="emit(k.char)">{{ k.preview }}</button>
          }
          <span style="font-size:0.7rem;color:var(--text-muted);margin-left:4px">
            — place cursor after vowel, then click
          </span>
        </div>
      </div>
    </div>
  `,
})
export class GhomalaKeyboardComponent {
  @Output() insert = new EventEmitter<string>();

  baseKeys  = BASE_KEYS;
  toneKeys  = TONE_KEYS;
  uppercase = signal(false);

  emit(char: string) {
    this.insert.emit(char);
  }
}
