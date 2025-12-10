import { Component, ChangeDetectionStrategy, input, signal, computed } from '@angular/core';

@Component({
  selector: 'app-image-comparator',
  standalone: true,
  templateUrl: './image-comparator.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageComparatorComponent {
  beforeImageUrl = input.required<string>();
  afterImageUrl = input.required<string>();
  
  sliderPosition = signal(50);

  clipStyle = computed(() => `polygon(0 0, ${this.sliderPosition()}% 0, ${this.sliderPosition()}% 100%, 0 100%)`);

  handleInput(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.sliderPosition.set(Number(value));
  }
}
