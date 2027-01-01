const GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    translation: {
      type: "STRING",
      description:
        "Natural translation of the highlighted word or phrase in this sentence's context into the user's native language.",
    },
    register: {
      type: "STRING",
      description:
        "Short register label such as 'everyday', 'informal', 'neutral', 'formal', 'journalistic', or 'literary'.",
    },
    naturalInConvo: {
      type: "BOOLEAN",
      description:
        "True if a native English speaker would naturally use this word in everyday spoken conversation; false if it sounds formal, journalistic, or bookish.",
    },
    everydayAlternative: {
      type: "STRING",
      description:
        "A natural everyday spoken English alternative if the word sounds formal or journalistic; otherwise an empty string.",
    },
    nuance: {
      type: "STRING",
      description:
        "Concise explanation (1-2 sentences) of the word's meaning, tone, and usage nuance in this specific context.",
    },
    otherMeanings: {
      type: "ARRAY",
      items: { type: "STRING" },
      description:
        "Short list of other common meanings of this word (different from its meaning in this sentence) to avoid confusion with double meanings. Each item should be brief (a few words). Return an empty array if there are no other common meanings.",
    },
    relevantExcerpt: {
      type: "STRING",
      description:
        "The relevant part or clause of the original English sentence containing the highlighted word, omitting non-relevant parts with '...' if needed.",
    },
    sentenceTranslation: {
      type: "STRING",
      description:
        "Natural German translation of relevantExcerpt.",
    },
  },
  required: [
    "translation",
    "register",
    "naturalInConvo",
    "everydayAlternative",
    "nuance",
    "otherMeanings",
    "relevantExcerpt",
    "sentenceTranslation",
  ],
};

export async function analyzeWord({ word, sentence, apiKey, nativeLanguage }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Missing Gemini API key. Add it in Settings.");
  }

  const targetLanguage = (nativeLanguage || "German").trim();

  const prompt = [
    "You are an English vocabulary coach helping a learner who reads English articles.",
    `Analyze the highlighted English word/phrase "${word}" in the context of the following sentence:`,
    `"${sentence}"`,
    "",
    "Tasks:",
    `1. Translate "${word}" (as used in this exact sentence) into ${targetLanguage}.`,
    "2. Identify its register (e.g. everyday, informal, neutral, formal, journalistic, literary).",
    "3. Judge whether it sounds natural in everyday spoken English conversation (naturalInConvo: true/false).",
    "4. If it sounds formal, journalistic, or bookish, suggest a natural everyday spoken English alternative in everydayAlternative (otherwise return an empty string).",
    "5. Briefly explain the nuance and tone in 1-2 clear sentences.",
    `6. In otherMeanings, list up to 4 other common meanings of "${word}" (not the one used in this sentence), each as a very short phrase in ${targetLanguage} or simple English, so the learner isn't confused by double meanings. Return an empty array if it only has one common meaning.`,
    `7. In relevantExcerpt, extract the concise relevant part/clause of the original English sentence containing "${word}", omitting non-relevant parts with "..." if needed.`,
    "8. In sentenceTranslation, provide a natural German translation of that exact relevantExcerpt.",
  ].join("\n");

  const response = await fetch(GEMINI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey.trim(),
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const errBody = await response.json();
      detail = errBody?.error?.message || "";
    } catch {
      detail = await response.text().catch(() => "");
    }
    throw new Error(
      `Gemini API error (${response.status})${detail ? `: ${detail}` : ""}`
    );
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Failed to parse JSON response from Gemini.");
  }

  return {
    translation: String(parsed.translation ?? ""),
    register: String(parsed.register ?? ""),
    naturalInConvo: Boolean(parsed.naturalInConvo),
    everydayAlternative: String(parsed.everydayAlternative ?? ""),
    nuance: String(parsed.nuance ?? ""),
    otherMeanings: Array.isArray(parsed.otherMeanings)
      ? parsed.otherMeanings.map((item) => String(item).trim()).filter(Boolean)
      : [],
    relevantExcerpt: String(parsed.relevantExcerpt ?? "").trim(),
    sentenceTranslation: String(parsed.sentenceTranslation ?? "").trim(),
  };
}
