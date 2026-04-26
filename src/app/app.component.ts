import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`
})
export class AppComponent implements OnInit {
  ngOnInit() {
    // Suppress harmless Supabase / browser-extension noise messages.
    const NOISE = [
      'No Listener',
      'message channel closed',
      'asynchronous response',
      'tabs:outgoing.message.ready',
    ];
    const isNoise = (v: any): boolean => {
      const s = typeof v === 'string' ? v : (v?.message ?? '');
      return typeof s === 'string' && NOISE.some(n => s.includes(n));
    };

    // Suppress console.error noise
    const origError = console.error.bind(console);
    console.error = (...args: any[]) => {
      if (isNoise(args[0])) return;
      origError(...args);
    };

    // Suppress console.warn noise (vendor.js sometimes warns instead of errors)
    const origWarn = console.warn.bind(console);
    console.warn = (...args: any[]) => {
      if (isNoise(args[0])) return;
      origWarn(...args);
    };

    // Suppress unhandledrejection noise
    window.addEventListener('unhandledrejection', (ev) => {
      if (isNoise(ev.reason)) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    }, true); // capture phase catches it before other listeners
  }
}
