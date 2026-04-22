import { Directive, ElementRef, HostListener, OnInit } from '@angular/core';

/**
 * Auto-resizes a textarea to fit its content.
 * Usage: <textarea autoResize [(ngModel)]="text"></textarea>
 */
@Directive({
  selector: 'textarea[autoResize]',
  standalone: true,
})
export class AutoResizeDirective implements OnInit {
  constructor(private el: ElementRef<HTMLTextAreaElement>) {}

  ngOnInit() {
    setTimeout(() => this.resize(), 0);
  }

  @HostListener('input')
  onInput() { this.resize(); }

  // Called when ngModel value changes programmatically
  @HostListener('ngModelChange')
  onModelChange() { setTimeout(() => this.resize(), 0); }

  private resize() {
    const el = this.el.nativeElement;
    el.style.overflow = 'hidden';
    el.style.height   = 'auto';
    el.style.height   = el.scrollHeight + 'px';
  }
}
