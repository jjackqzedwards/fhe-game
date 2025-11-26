import { GoogleGenAI, Type, Schema } from "@google/genai";
import { BetOption, GameMode } from "../types";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const responseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    winningNumber: {
      type: Type.INTEGER,
      description: "A random integer between 0 and 7 inclusive.",
    },
    crypticMessage: {
      type: Type.STRING,
      description: "A short, mysterious, cyberpunk-style phrase related to luck, fate, or fully homomorphic encryption (max 10 words).",
    },
  },
  required: ["winningNumber", "crypticMessage"],
};

export const getDecryptedResult = async (
  mode: GameMode,
  userBet: BetOption
): Promise<{ winningNumber: number; message: string }> => {
  try {
    const model = 'gemini-2.5-flash';
    
    // We ask Gemini to simulate the FHE RNG
    const prompt = `
      Act as a fully homomorphic encryption (FHE) random number generator for a roulette game with numbers 0-7.
      User is playing mode: ${mode} and bet on: ${userBet}.
      
      Generate a truly random winning number between 0 and 7.
      Also provide a 'decrypted' message that sounds like a futuristic system log or fortune.
    `;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 1.0, // High temperature for randomness
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error("No response from FHE Core.");
    }

    const data = JSON.parse(text);
    
    // Validation fallback (just in case model hallucinates outside range)
    let num = data.winningNumber;
    if (typeof num !== 'number' || num < 0 || num > 7) {
      num = Math.floor(Math.random() * 8);
    }

    return {
      winningNumber: num,
      message: data.crypticMessage || "Entropy decoding complete.",
    };

  } catch (error) {
    console.error("Gemini Service Error:", error);
    // Fallback for offline or error states
    return {
      winningNumber: Math.floor(Math.random() * 8),
      message: "Connection unstable. Local entropy used.",
    };
  }
};
