// Dados de contato mostrados nos termos e na política de privacidade.
export const OWNER_NAME = process.env.NEXT_PUBLIC_OWNER_NAME ?? "Lucas Sant'Anna Silva";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "lucas.santannaa12@gmail.com";
export const LEGAL_UPDATED = "15 de dezembro de 2026";

/** Botão "Continuar com o Google" ligado (depois de configurar o provedor no Supabase). */
export const GOOGLE_AUTH = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";
