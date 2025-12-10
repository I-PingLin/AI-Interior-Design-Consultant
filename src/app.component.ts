import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { ImageComparatorComponent } from './components/image-comparator/image-comparator.component';
import { GeminiService, ShoppableItem } from './services/gemini.service';

type AppScreen = 'upload' | 'generating' | 'results';

interface GeneratedImage {
  style: string;
  prompt: string;
  url: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  items?: ShoppableItem[];
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ImageComparatorComponent],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  screen = signal<AppScreen>('upload');
  originalImageFile = signal<File | null>(null);
  originalImageUrl = signal<string | null>(null);
  
  generatedImages = signal<GeneratedImage[]>([]);
  selectedGeneratedImage = signal<GeneratedImage | null>(null);
  
  isGeneratingInitial = signal(false);
  isChatting = signal(false);

  chatHistory = signal<ChatMessage[]>([]);
  chatInput = signal('');

  readonly styles = ['Mid-Century Modern', 'Scandinavian', 'Industrial', 'Bohemian', 'Minimalist', 'Coastal'];

  constructor(private geminiService: GeminiService) {}

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      this.originalImageFile.set(file);
      this.originalImageUrl.set(URL.createObjectURL(file));
      this.startGeneration();
    }
  }

  async startGeneration(): Promise<void> {
    const file = this.originalImageFile();
    if (!file) return;

    this.screen.set('generating');
    this.isGeneratingInitial.set(true);
    this.generatedImages.set([]);

    try {
      const roomDescription = await this.geminiService.describeRoom(file);

      const generationPromises = this.styles.map(async style => {
        const prompt = `A photorealistic, beautifully lit photo of a ${roomDescription}, reimagined in a ${style} style. Focus on creating a cozy and inviting atmosphere.`;
        const imageUrl = await this.geminiService.generateImage(prompt);
        if (imageUrl) {
          this.generatedImages.update(images => [...images, { style, prompt, url: imageUrl }]);
        }
      });

      await Promise.all(generationPromises);

      if (this.generatedImages().length > 0) {
        this.selectImage(this.generatedImages()[0]);
      }
    } catch (error) {
      console.error('An error occurred during initial generation:', error);
    } finally {
      this.isGeneratingInitial.set(false);
      this.screen.set('results');
    }
  }
  
  selectImage(image: GeneratedImage): void {
    this.selectedGeneratedImage.set(image);
    this.chatHistory.set([{
      role: 'model',
      text: `This design is inspired by the ${image.style} style. How can I help you refine it? You can ask to change colors, furniture, or add decor.`
    }]);
    this.chatInput.set('');
  }

  handleChatInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.chatInput.set(value);
  }

  async sendChatMessage(): Promise<void> {
    const userMessage = this.chatInput().trim();
    const currentImage = this.selectedGeneratedImage();
    const originalFile = this.originalImageFile();

    if (!userMessage || !currentImage || !originalFile || this.isChatting()) return;

    this.isChatting.set(true);
    this.chatHistory.update(history => [...history, { role: 'user', text: userMessage }]);
    this.chatInput.set('');

    try {
      const newPromptText = await this.geminiService.refinePrompt(originalFile, currentImage.prompt, userMessage);
      
      const [newImageUrl, shoppableItems] = await Promise.all([
        this.geminiService.generateImage(newPromptText),
        this.geminiService.getShoppableLinks(newPromptText)
      ]);

      if (newImageUrl) {
        const newGeneratedImage: GeneratedImage = {
          ...currentImage,
          prompt: newPromptText,
          url: newImageUrl,
        };
        this.selectedGeneratedImage.set(newGeneratedImage);
        this.generatedImages.update(images => 
          images.map(img => img.style === newGeneratedImage.style ? newGeneratedImage : img)
        );

        this.chatHistory.update(history => [...history, {
          role: 'model',
          text: 'Here is the updated design. I\'ve also found some items you might like.',
          items: shoppableItems
        }]);
      } else {
        throw new Error('Image generation failed.');
      }
    } catch (error) {
      console.error('Error handling chat message:', error);
      this.chatHistory.update(history => [...history, { role: 'model', text: 'I apologize, but I was unable to process that request. Please try again.' }]);
    } finally {
      this.isChatting.set(false);
    }
  }
  
  resetApp(): void {
    this.screen.set('upload');
    this.originalImageFile.set(null);
    this.originalImageUrl.set(null);
    this.generatedImages.set([]);
    this.selectedGeneratedImage.set(null);
    this.chatHistory.set([]);
  }
}
