import { Component, Input, Output, EventEmitter, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-tag-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => TagInputComponent),
    multi: true
  }],
  template: `
    <div class="tag-input-container" (click)="inputEl.focus()">
      @for (tag of tags; track tag; let i = $index) {
        <span class="tag">
          {{ tag }}
          <span class="tag-remove" (click)="removeTag(i); $event.stopPropagation()">×</span>
        </span>
      }
      <input
        #inputEl
        [placeholder]="tags.length === 0 ? placeholder : ''"
        [(ngModel)]="inputValue"
        (keydown)="onKeydown($event)"
        (blur)="addCurrentInput()"
      />
    </div>
    <div class="form-hint">Press Enter or comma to add</div>
  `
})
export class TagInputComponent implements ControlValueAccessor {
  @Input() placeholder = 'Type and press Enter…';

  tags: string[] = [];
  inputValue = '';
  disabled = false;

  private onChange = (_: string[]) => {};
  private onTouched = () => {};

  writeValue(val: string[]): void { this.tags = val || []; }
  registerOnChange(fn: any): void { this.onChange = fn; }
  registerOnTouched(fn: any): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; }

  onKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this.addCurrentInput();
    } else if (e.key === 'Backspace' && !this.inputValue && this.tags.length) {
      this.removeTag(this.tags.length - 1);
    }
  }

  addCurrentInput() {
    const val = this.inputValue.trim().replace(/,$/, '');
    if (val && !this.tags.includes(val)) {
      this.tags = [...this.tags, val];
      this.onChange(this.tags);
    }
    this.inputValue = '';
  }

  removeTag(i: number) {
    this.tags = this.tags.filter((_, idx) => idx !== i);
    this.onChange(this.tags);
    this.onTouched();
  }
}
