"use client";

// Conta do RachaTrip: e-mail e senha, Google, confirmação por e-mail,
// "esqueci a senha" e o segundo fator (TOTP) do painel do dono.
//
// Quem guarda a senha é o Supabase Auth, só como hash (bcrypt); o app nunca
// a armazena. As tentativas de login têm limite no servidor (Supabase Auth) e,
// se o CAPTCHA estiver ligado, o Cloudflare Turnstile barra robôs.
import { GOOGLE_AUTH } from "./site.ts";
import { getSupabase } from "./supabase.ts";

const NEXT_KEY = "rachatrip.auth-next";
const FAILS_KEY = "rachatrip.auth-fails";

export const googleEnabled = GOOGLE_AUTH;
export const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("A conta não está configurada nesta instalação.");
  return supabase;
}

/** Só caminhos do próprio site ("/acertos/"), nunca outro domínio. */
export function safeNext(value: string | null | undefined, fallback = "/") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}

export function rememberNext(next: string) {
  try {
    sessionStorage.setItem(NEXT_KEY, safeNext(next));
  } catch {}
}

export function takeNext(fallback = "/") {
  try {
    const next = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    return safeNext(next, fallback);
  } catch {
    return fallback;
  }
}

export function authMessage(error: AuthErrorLike | null | undefined) {
  if (!error) return "Algo deu errado. Tente de novo.";
  const code = error.code ?? "";
  const message = error.message ?? "";
  if (typeof navigator !== "undefined" && !navigator.onLine) return "Sem internet. Conecte-se para entrar na conta.";
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (code === "email_not_confirmed") return "Confirme o seu e-mail antes de entrar: procure o link que mandamos (veja também o spam).";
  if (code === "user_already_exists" || code === "email_exists") return "Já existe uma conta com esse e-mail. Entre ou use “Esqueci a senha”.";
  if (code === "weak_password") return "Senha fraca. Use pelo menos 8 caracteres, com letras e números.";
  if (code === "same_password") return "A senha nova precisa ser diferente da atual.";
  if (code === "user_banned") return "Esta conta está bloqueada. Fale com o suporte do RachaTrip.";
  if (code === "mfa_verification_failed" || /invalid totp/i.test(message)) return "Código incorreto. Confira o app autenticador.";
  if (code === "otp_expired" || /expired|invalid.*(token|otp)/i.test(message)) return "O link expirou ou já foi usado. Peça um novo.";
  if (code === "captcha_failed" || /captcha/i.test(message)) return "Confirme que você não é um robô e tente de novo.";
  if (code === "provider_disabled" || /provider is not enabled/i.test(message)) return "Entrar com Google ainda não foi ativado.";
  if (code === "validation_failed" || code === "email_address_invalid") return "Confira o e-mail digitado.";
  if (code === "signup_disabled") return "O cadastro está fechado no momento.";
  if (code.startsWith("over_") || error.status === 429 || /rate limit|too many/i.test(message)) {
    return "Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.";
  }
  return message || "Algo deu errado. Tente de novo.";
}

export function passwordProblem(password: string) {
  if (password.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (password.length > 72) return "A senha pode ter no máximo 72 caracteres.";
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) return "Use letras e números na senha.";
  return null;
}

export function emailProblem(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? null : "Informe um e-mail válido.";
}

// Freio local depois de várias senhas erradas seguidas. O limite de verdade
// fica no servidor; este só evita martelar o botão.
function localFails(): { count: number; until: number } {
  try {
    return JSON.parse(sessionStorage.getItem(FAILS_KEY) ?? "") as { count: number; until: number };
  } catch {
    return { count: 0, until: 0 };
  }
}

export function localLockSeconds() {
  const { until } = localFails();
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

function registerFail() {
  const { count } = localFails();
  const next = count + 1;
  const until = next >= 5 ? Date.now() + Math.min(300, 30 * 2 ** (next - 5)) * 1000 : 0;
  try {
    sessionStorage.setItem(FAILS_KEY, JSON.stringify({ count: next, until }));
  } catch {}
}

function clearFails() {
  try {
    sessionStorage.removeItem(FAILS_KEY);
  } catch {}
}

const confirmUrl = () => `${window.location.origin}/conta/confirmar/`;

export async function signInWithPassword(email: string, password: string, captchaToken?: string) {
  const wait = localLockSeconds();
  if (wait) throw new Error(`Muitas tentativas. Espere ${wait} segundos.`);
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } });
  if (error) {
    if (error.code === "invalid_credentials") registerFail();
    throw new Error(authMessage(error));
  }
  clearFails();
}

/** Cria a conta. Devolve true quando falta confirmar o e-mail. */
export async function signUpWithPassword(email: string, password: string, captchaToken?: string) {
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: confirmUrl(), captchaToken },
  });
  if (error) throw new Error(authMessage(error));
  // Com confirmação ligada, e-mail já cadastrado volta sem identidades.
  if (data.user && data.user.identities?.length === 0) {
    throw new Error("Já existe uma conta com esse e-mail. Entre ou use “Esqueci a senha”.");
  }
  return !data.session;
}

export async function signInWithGoogle(next = "/") {
  rememberNext(next);
  const { error } = await client().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: confirmUrl(), queryParams: { prompt: "select_account" } },
  });
  if (error) throw new Error(authMessage(error));
}

export async function requestPasswordReset(email: string, captchaToken?: string) {
  const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: confirmUrl(), captchaToken });
  if (error) throw new Error(authMessage(error));
}

export async function updatePassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw new Error(authMessage(error));
}

export type AuthReturn = "signup" | "recovery" | "email_change" | "login";

/**
 * Trata o retorno de um link de e-mail (token_hash) ou do Google (code).
 * Devolve o tipo, para a tela saber se pede uma senha nova.
 */
export async function completeAuthRedirect(search: URLSearchParams, hash: URLSearchParams): Promise<AuthReturn> {
  const supabase = client();
  const failure = search.get("error_description") ?? hash.get("error_description");
  if (failure) {
    const code = search.get("error_code") ?? hash.get("error_code") ?? undefined;
    throw new Error(authMessage({ message: failure, code }));
  }
  const tokenHash = search.get("token_hash");
  const type = search.get("type");
  if (tokenHash && type) {
    const otpType = type === "signup" || type === "invite" || type === "recovery" || type === "email_change" || type === "magiclink" ? type : "email";
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
    if (error) throw new Error(authMessage(error));
    return type === "recovery" ? "recovery" : type === "email_change" ? "email_change" : "signup";
  }
  const code = search.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw new Error(authMessage(error));
    return type === "recovery" ? "recovery" : "login";
  }
  // Retorno antigo (fluxo implícito): tokens no fragmento.
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (error) throw new Error(authMessage(error));
    return hash.get("type") === "recovery" ? "recovery" : "login";
  }
  throw new Error("Link incompleto. Abra de novo o link do e-mail.");
}

// ---------------------------------------------------------------------------
// Segundo fator (TOTP) — usado no painel do dono do sistema
// ---------------------------------------------------------------------------

export interface MfaState {
  level: string | null;
  nextLevel: string | null;
  factorId?: string;
}

export async function mfaState(): Promise<MfaState> {
  const supabase = client();
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new Error(authMessage(error));
  const factors = await supabase.auth.mfa.listFactors();
  const totp = factors.data?.totp?.find((factor) => factor.status === "verified");
  return { level: data.currentLevel, nextLevel: data.nextLevel, factorId: totp?.id };
}

export async function enrollTotp() {
  const supabase = client();
  // Fatores não verificados de tentativas anteriores atrapalham: remove.
  const factors = await supabase.auth.mfa.listFactors();
  for (const factor of factors.data?.all ?? []) {
    if (factor.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `RachaTrip ${new Date().toISOString().slice(0, 10)}` });
  if (error) throw new Error(authMessage(error));
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyTotp(factorId: string, code: string) {
  const supabase = client();
  const challenge = await supabase.auth.mfa.challenge({ factorId });
  if (challenge.error) throw new Error(authMessage(challenge.error));
  const { error } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: code.trim() });
  if (error) throw new Error(authMessage(error));
}
