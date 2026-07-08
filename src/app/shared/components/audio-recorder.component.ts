import { Component, Output, EventEmitter, signal, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';

type RecState = 'idle' | 'recording' | 'paused' | 'done';

@Component({
  selector: 'app-audio-recorder',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    .recorder {
      background: var(--bg-elevated);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-lg);
      padding: 1rem;
    }
    .rec-row {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      flex-wrap: wrap;
    }
    .rec-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.45rem 0.875rem;
      border-radius: var(--radius);
      border: none;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
      font-family: var(--font-body);
    }
    .rec-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .rec-btn.start  { background: var(--danger);  color: #fff; }
    .rec-btn.start:hover:not(:disabled) { filter: brightness(1.15); }
    .rec-btn.stop   { background: var(--bg-card); color: var(--text-primary);
                      border: 1px solid var(--border-light); }
    .rec-btn.stop:hover:not(:disabled) { border-color: var(--amber); color: var(--amber); }
    .rec-btn.use    { background: var(--amber); color: var(--text-inverse); }
    .rec-btn.use:hover:not(:disabled) { filter: brightness(1.1); }
    .rec-btn.discard { background: transparent; color: var(--danger);
                       border: 1px solid var(--danger); }
    .rec-btn.discard:hover:not(:disabled) { background: rgba(192,57,43,0.08); }
    .pulse {
      width: 10px; height: 10px;
      border-radius: 50%;
      background: #fff;
      animation: pulse 1s ease-in-out infinite;
      flex-shrink: 0;
    }
    @keyframes pulse {
      0%,100% { opacity: 1; transform: scale(1); }
      50%      { opacity: 0.4; transform: scale(0.7); }
    }
    .timer {
      font-family: var(--font-mono);
      font-size: 0.85rem;
      color: var(--text-muted);
      min-width: 44px;
    }
    .timer.recording { color: var(--danger); }
    .waveform {
      display: flex;
      align-items: center;
      gap: 2px;
      height: 28px;
    }
    .bar {
      width: 3px;
      background: var(--amber);
      border-radius: 2px;
      animation: wave 0.8s ease-in-out infinite;
    }
    .bar:nth-child(2) { animation-delay: 0.1s; }
    .bar:nth-child(3) { animation-delay: 0.2s; }
    .bar:nth-child(4) { animation-delay: 0.3s; }
    .bar:nth-child(5) { animation-delay: 0.1s; }
    @keyframes wave {
      0%,100% { height: 4px; }
      50%      { height: 20px; }
    }
    audio { width: 100%; margin-top: 0.5rem; border-radius: var(--radius); }
  `],
  template: `
    <div class="recorder">
      @if (error()) {
        <div style="color:var(--danger);font-size:0.8rem;margin-bottom:0.5rem">
          {{ error() }}
        </div>
      }

      <div class="rec-row">
        <!-- Record / Pause -->
        @if (state() === 'idle' || state() === 'done') {
          <button class="rec-btn start" type="button" (click)="startRecording()">
            ● Record
          </button>
        }
        @if (state() === 'recording') {
          <div class="pulse"></div>
          <span class="timer recording">{{ timerDisplay() }}</span>
          <div class="waveform">
            @for (_ of [1,2,3,4,5]; track _) { <div class="bar"></div> }
          </div>
          <button class="rec-btn stop" type="button" (click)="stopRecording()">■ Stop</button>
        }

        <!-- Preview & use -->
        @if (state() === 'done' && blobUrl()) {
          <span class="timer">{{ timerDisplay() }}</span>
          <button class="rec-btn use" type="button" (click)="useRecording()">
            ✓ Use this
          </button>
          <button class="rec-btn discard" type="button" (click)="discard()">
            ✕ Discard
          </button>
        }
      </div>

      @if (state() === 'done' && blobUrl()) {
        <audio [src]="blobUrl()!" controls></audio>
      }
    </div>
  `
})
export class AudioRecorderComponent implements OnDestroy {
  @Output() recorded = new EventEmitter<File>();

  state     = signal<RecState>('idle');
  blobUrl   = signal<string | null>(null);
  error     = signal('');

  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private blob: Blob | null = null;
  private timerInterval: any = null;
  private seconds = 0;
  timerDisplay = signal('0:00');

  async startRecording() {
    this.error.set('');
    this.discard();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.error.set('Microphone access denied. Please allow microphone in browser settings.');
      return;
    }

    // Pick best supported format
    // Prefer audio/mp4 (m4a) — works on iOS/Android/Chrome/Edge
    // Fall back to audio/webm for Firefox which doesn't support mp4 recording
    const mimeType = ['audio/mp4', 'audio/mp4;codecs=mp4a', 'audio/webm;codecs=opus', 'audio/webm']
      .find(t => MediaRecorder.isTypeSupported(t)) ?? '';

    this.chunks = [];
    this.mediaRecorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : {});
    this.mediaRecorder.ondataavailable = e => { if (e.data.size > 0) this.chunks.push(e.data); };
    this.mediaRecorder.onstop = () => this.onStop();
    this.mediaRecorder.start(100);

    this.seconds = 0;
    this.timerDisplay.set('0:00');
    this.timerInterval = setInterval(() => {
      this.seconds++;
      const m = Math.floor(this.seconds / 60);
      const s = this.seconds % 60;
      this.timerDisplay.set(`${m}:${s.toString().padStart(2,'0')}`);
    }, 1000);

    this.state.set('recording');
  }

  stopRecording() {
    clearInterval(this.timerInterval);
    this.mediaRecorder?.stop();
    this.stream?.getTracks().forEach(t => t.stop());
  }

  private onStop() {
    const recMime = this.mediaRecorder?.mimeType ?? 'audio/webm';
    this.blob = new Blob(this.chunks, { type: recMime });
    const url = URL.createObjectURL(this.blob);
    if (this.blobUrl()) URL.revokeObjectURL(this.blobUrl()!);
    this.blobUrl.set(url);
    this.state.set('done');
  }

  useRecording() {
    if (!this.blob) return;
    //const ext  = this.blob.type.includes('ogg') ? 'ogg'
    //           : this.blob.type.includes('mp4') ? 'mp4' : 'webm';
    const file = new File([this.blob], 'recording.m4a', { type: this.blob.type }); // always .m4a → iOS-safe
    this.recorded.emit(file);
    this.state.set('idle');
  }

  discard() {
    if (this.blobUrl()) { URL.revokeObjectURL(this.blobUrl()!); this.blobUrl.set(null); }
    this.blob  = null;
    this.chunks = [];
    this.seconds = 0;
    this.timerDisplay.set('0:00');
    this.state.set('idle');
  }

  ngOnDestroy() {
    clearInterval(this.timerInterval);
    this.stream?.getTracks().forEach(t => t.stop());
    if (this.blobUrl()) URL.revokeObjectURL(this.blobUrl()!);
  }
}
