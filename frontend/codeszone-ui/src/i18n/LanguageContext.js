import { createContext } from "react";

// Holds { language, setLanguage, t, te, loading, translationFailed }. Provided by LanguageProvider.
export const LanguageContext = createContext(null);
