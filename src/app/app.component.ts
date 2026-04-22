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
    // Suppress harmless Supabase cross-tab broadcast noise.
    // "No Listener: tabs:outgoing.message.ready" — fires when no other tab is open.
    // "A listener indicated an asynchronous response..." — same source, unhandledrejection.
    // Neither affects functionality.
    const NOISE = ['No Listener', 'message channel closed', 'asynchronous response'];
    const isNoise = (v: any) =>
      typeof v === 'string' && NOISE.some(n => v.includes(n));

    const origError = console.error.bind(console);
    console.error = (...args: any[]) => {
      if (isNoise(args[0]?.message) || isNoise(args[0])) return;
      origError(...args);
    };

    window.addEventListener('unhandledrejection', (ev) => {
      const msg = ev.reason?.message ?? ev.reason ?? '';
      if (isNoise(msg)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    });
  }
}
