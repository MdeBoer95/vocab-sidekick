import { chromeAdapter } from "./chromeAdapter.js";
// import { createApiAdapter } from "./apiAdapter.js";

// Swap to a REST backend in one line:
// export const vocabStore = createApiAdapter({ baseUrl: "https://api.example.com", authToken: "YOUR_TOKEN" });
export const vocabStore = chromeAdapter;
