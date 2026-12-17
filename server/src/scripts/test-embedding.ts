
import "dotenv/config";
import { generateEmbedding } from "../services/embedding.service.js";

async function testEmbedding() {
  try {
    const sampleText =
      "This document explains how artificial intelligence works.";

    const embedding = await generateEmbedding(sampleText);

    console.log("Gemini embedding generated successfully!");
    console.log("Vector dimensions:", embedding.length);
    console.log("First 5 values:", embedding.slice(0, 5));

  } catch (error) {
    console.error("Gemini embedding generation failed:", error);
  }
}

testEmbedding();
