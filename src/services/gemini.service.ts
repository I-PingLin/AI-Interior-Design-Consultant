import { Injectable } from '@angular/core';
import { GoogleGenAI, Type } from '@google/genai';

export interface ShoppableItem {
  itemName: string;
  description: string;
  exampleUrl: string;
}

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.error('API_KEY environment variable not set.');
    }
    this.ai = new GoogleGenAI({ apiKey: apiKey! });
  }

  private async fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(',')[1]);
      };
      reader.onerror = error => reject(error);
    });
  }

  private createInlineDataPart(base64Data: string, mimeType: string) {
    return {
      inlineData: {
        mimeType,
        data: base64Data,
      },
    };
  }

  async describeRoom(file: File): Promise<string> {
    const base64Data = await this.fileToBase64(file);
    const imagePart = this.createInlineDataPart(base64Data, file.type);
    const prompt = 'You are an interior design assistant. Briefly describe the key elements of this room for an image generation prompt. For example: "a living room with a large sofa facing a fireplace and a window on the right wall". Be concise and descriptive.';
    
    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [imagePart, { text: prompt }] },
      });
      return response.text;
    } catch (error) {
      console.error('Error describing room:', error);
      return 'a modern living room'; // Fallback
    }
  }

  async generateImage(prompt: string): Promise<string | null> {
    try {
      const response = await this.ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: `masterpiece, best quality, ${prompt}`,
        config: {
          numberOfImages: 1,
          outputMimeType: 'image/jpeg',
          aspectRatio: '16:9',
        },
      });
      if (response.generatedImages && response.generatedImages.length > 0) {
        const base64ImageBytes = response.generatedImages[0].image.imageBytes;
        return `data:image/jpeg;base64,${base64ImageBytes}`;
      }
      return null;
    } catch (error) {
      console.error('Error generating image:', error);
      return null;
    }
  }

  async refinePrompt(originalFile: File, currentPrompt: string, userRequest: string): Promise<string> {
    const base64Data = await this.fileToBase64(originalFile);
    const imagePart = this.createInlineDataPart(base64Data, originalFile.type);
    
    const prompt = `You are an AI assistant that refines prompts for an image generation model. A user wants to modify their room design.
    The original room is in the attached image. The current design is based on this prompt: "${currentPrompt}".
    The user's new request is: "${userRequest}".
    Your task is to create a new, single, complete prompt for the image generation model that incorporates the user's request while maintaining the context of the original room and previous design.
    ONLY output the new, revised prompt and nothing else.`;

    try {
        const response = await this.ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [imagePart, { text: prompt }] }
        });
        return response.text.trim();
    } catch(error) {
        console.error('Error refining prompt:', error);
        return `${currentPrompt}, but ${userRequest}`; // Fallback
    }
  }

  async getShoppableLinks(imagePrompt: string): Promise<ShoppableItem[]> {
    const prompt = `Based on this interior design prompt: "${imagePrompt}", suggest 3-5 shoppable furniture or decor items. For each item, provide a name, a brief description, and a realistic-looking example URL for an online store.`;

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    itemName: { type: Type.STRING, description: 'The name of the furniture or decor item.' },
                    description: { type: Type.STRING, description: 'A brief, appealing description of the item.' },
                    exampleUrl: { type: Type.STRING, description: 'A realistic but fictional URL to a product page.' }
                  },
                  required: ['itemName', 'description', 'exampleUrl']
                }
              }
            },
            required: ['items']
          }
        }
      });
      
      const jsonResponse = JSON.parse(response.text);
      return jsonResponse.items || [];
    } catch (error) {
      console.error('Error getting shoppable links:', error);
      return [];
    }
  }
}
