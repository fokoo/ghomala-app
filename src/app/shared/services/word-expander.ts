
/**
 * word-expander.ts
 * Transforms a rich record into flat Word rows.
 * One row per unique ghomala string (expression or word).
 */

import { Word } from '../models';

// ── Config ────────────────────────────────────────────────────
/** Explicit separators checked FIRST for examples, before sentence splitting */
export const EXAMPLE_SEPARATORS = ['#', '|'] as const;

/** Punctuation stripped when extracting individual words from an expression */
const WORD_PUNCT = /[?!.,;:()\[\]{}<>@#$%^&*+=~`]/g;

/** Strip punctuation from a word token */
function stripPunct(s: string): string {
  return s.replace(WORD_PUNCT, '').trim();
}

/** Split expression into individual word tokens (min 2 chars) */
function splitWords(expr: string): string[] {
  return expr.split(/\s+/).map(stripPunct).filter(w => w.length > 1);
}

/**
 * Split examples string into sentences.
 * 1. If # found → split by #
 * 2. If | found → split by |
 * 3. Otherwise → split by sentence-ending punctuation (. ? !)
 */
export function splitExamples(raw: string): string[] {
  if (!raw?.trim()) return [];
  for (const sep of EXAMPLE_SEPARATORS) {
    if (raw.includes(sep)) {
      return raw.split(sep).map(s => s.trim()).filter(Boolean);
    }
  }
  // sentence split fallback
  const parts: string[] = [];
  let current = '';
  for (const ch of raw) {
    current += ch;
    if (['.', '?', '!'].includes(ch)) {
      const t = current.trim();
      if (t) parts.push(t);
      current = '';
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts.filter(Boolean);
}


/** Normalise for id_ghom: NFC + lowercase + apostrophe unification */
function normalizeGhomalaForID(text: string | undefined): string {
  if (!text) return '';

  const SP_CHAR = /[@+#*~<>/\\[\]{}|]/g;
  const PUNCT = /[.;:-]/g;
  const APOS  = /[\u2018\u2019\u0027\u0022\u0060\u00B4\u2032\uA78B\u02BC\u02B9]/g;  // [‘’'"`´′Ꞌʼ\u02B9]
  const WS    = /\s+/g;

  return text
    // 1. ALWAYS NORMALIZE TO NFC FIRST
    .normalize('NFC')
    .toLowerCase()

    // 2. IPA / phonetic normalization (Lookalikes / Imposters)
    .replace(/[\u1D7E\u1D99]/g, '\u0289') // ʉ lookalikes (U+1D7E, U+1D99) → ʉ (U+0289)
    .replace(/[η]/g, "ŋ")                // η (U+03B7) → ŋ (U+014B)

    // Accented schwa imposters are intercepted here. The imposter base is replaced with
    // the canonical schwa 'ə', and any floating tone marks naturally follow along.
    .replace(/[ǝә]/g, "ə")               // Schwa variants (U+01DD, U+04D9) → ə (U+0259)

    .replace(/\u2184/g, '\u0254')        // ↄ (U+2184) → ɔ (U+0254)

    // Splits Latin alpha (U+0251) → aə ONLY if unaccented. If it has a tone, it is untouched.
    .replace(/ɑ(?![\u0300-\u036f])/g, "aə")

    .replace(/ă/g, "ǎ")                  // Caron correction: U+0103 → U+01CE
    // Caron correction: o with breve (Ŏ) → o with caron (Ǒ)
    .replace(/ŏ/g, "ǒ")
    .replace(/[ɨɩı]/g, 'i')              // Barred I, Iota, Dotless I → i

    // 3. Unify Glottal Stops / Apostrophes
    .replace(APOS, "ʼ")                  // Target standard Ghomala' modifier letter apostrophe (\u02BC)

    // Clean up spaces right before punctuation marks (e.g., "shʉ́ ?" -> "shʉ́?")
    .replace(/\s+([?!.,])/g, '$1')

    // 4. Clean up punctuation and whitespace for ID safety
    .replace(PUNCT, ' ')
    .replace(SP_CHAR, '')
    .replace(WS, ' ')
    .trim();
}

/** Simple base-62 hash used as id_ghom */
export function generateIdGhom(ghomala: string): string {
  const norm = normalizeGhomalaForID(ghomala);
  const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let h = 0n;
  for (const ch of norm) h = (h * 31n + BigInt(ch.codePointAt(0) ?? 0)) % (2n ** 48n);
  let id = '';
  let n = h;
  if (n === 0n) return '0';
  while (n > 0n) { id = BASE62[Number(n % 62n)] + id; n /= 62n; }
  return id;
}

  /** Generate a bijective-style id_ghom from word_ghomala. */
/*   private generateIdGhom(word: string): string {
    // Normalise then encode as base62
    const norm = word
      .trim()
      .toLowerCase()
      .replace(/\u01DD/g, '\u0259')   // ǝ → ə
      .replace(/[\u2019\u02BC]/g, "'") // apostrophe variants
      .normalize('NFC');
    // Simple hash fallback if full bijective encoder not available here
    let h = 0n;
    for (const ch of norm) {
      h = (h * 31n + BigInt(ch.codePointAt(0) ?? 0)) % (2n ** 48n);
    }
    const base62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let id = '';
    let n = h;
    while (n > 0n) { id = base62[Number(n % 62n)] + id; n /= 62n; }
    return id || '0';
  } */




export interface RichWordInput {
  // Main expression
  ghomala: string;
  french?: string[];
  english?: string[];
  class_gram?: string[];
  author?: string;
  // Extra forms — each becomes its own rows
  synonyms?: string[];
  antonyms?: string[];
  plural?: string;          // comma-separated plurals e.g. "mghâp, mghàp"
  other_forms?: string[];
  examples_ghomala?: string[];
}

/**
 * Expand one rich record into multiple flat Word rows.
 * Returns rows ordered: main → synonyms/antonyms/plurals → example expressions → individual words
 * Caller should deduplicate by id_ghom before inserting.
 */
export function expandWord(input: RichWordInput): Partial<Word>[] {
  const rows = new Map<string, Partial<Word>>(); // id_ghom → row

  const uniq = (a?: string[], b?: string[]): string[] | undefined => {
    const merged = Array.from(new Set([...(a ?? []), ...(b ?? [])])).filter(Boolean);
    return merged.length ? merged : undefined;
  };

  const addRow = (
    ghomala: string,
    french?: string[],
    english?: string[],
    class_gram?: string[],
    author?: string,
  ) => {
    const clean = ghomala.trim();
    if (!clean) return;
    const id_ghom = generateIdGhom(clean);

    if (rows.has(id_ghom)) {
      // Already exists — merge translations if the new call has more info
      if (french?.length || english?.length) {
        const existing = rows.get(id_ghom)!;
        existing.french  = uniq(existing.french,  french);
        existing.english = uniq(existing.english, english);
      }
      return;
    }

    rows.set(id_ghom, {
      id_ghom,
      ghomala: clean,
      french:  french?.length  ? french  : undefined,
      english: english?.length ? english : undefined,
      class_gram: class_gram?.length ? class_gram : undefined,
      author:  author ?? undefined,
      validated_bool: false,
    });

    // Also add each individual word from this expression (no translations)
    for (const w of splitWords(clean)) {
      if (!w) continue;
      const wId = generateIdGhom(w);
      if (rows.has(wId)) continue;
      rows.set(wId, {
        id_ghom: wId,
        ghomala: w,
        validated_bool: false,
        author: author ?? undefined,
      });
    }
  };

  const { ghomala, french, english, class_gram, author } = input;

  // 1. Main expression
  addRow(ghomala, french, english, class_gram, author);

  // 2. Synonyms (inherit french/english)
  for (const s of input.synonyms ?? []) {
    for (const part of s.split(',').map(x => x.trim()).filter(Boolean)) {
      addRow(part, french, english, class_gram, author);
    }
  }

  // 3. Antonyms (no french/english)
  for (const a of input.antonyms ?? []) {
    for (const part of a.split(',').map(x => x.trim()).filter(Boolean)) {
      addRow(part);
    }
  }

  // 4. Plurals (comma-separated string → no french/english)
  if (input.plural) {
    for (const p of input.plural.split(',').map(x => x.trim()).filter(Boolean)) {
      addRow(p);
    }
  }

  // 5. Other forms — inherit french/english (they are alternate forms of the same word)
  for (const f of input.other_forms ?? []) {
    for (const part of f.split(',').map(x => x.trim()).filter(Boolean)) {
      addRow(part, french, english, class_gram, author);
    }
  }

  // 6. Examples — split using # | then sentence boundaries
  //    Each sentence → its own row + each word → its own row
  for (const raw of input.examples_ghomala ?? []) {
    const sentences = splitExamples(raw);
    for (const ex of sentences) {
      addRow(ex.trim()); // no french/english
    }
  }

  return Array.from(rows.values());
}
