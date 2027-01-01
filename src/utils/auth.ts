import type {Session} from '@supabase/supabase-js';
import {
  getSupabaseConfig,
  isSupabaseConfigured,
  supabase,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
} from '../lib/supabase';

export type AuthProviderType = 'email' | 'google';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  provider: AuthProviderType;
  createdAt: number;
  emailVerified: boolean;
}

export interface AuthSession {
  user: UserProfile;
  token: string;
}

export interface AuthActionResult {
  session?: AuthSession;
  error?: string;
  notice?: string;
  verificationPending?: boolean;
  redirecting?: boolean;
}

const AUTH_SESSION_KEY = 'voiceforge_auth_session_v3';
const LEGACY_MOCK_USERS_KEY = 'voiceforge_registered_users_v3';

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

const DISPOSABLE_OR_PLACEHOLDER_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'guerrillamail.com',
  'guerrillamail.org',
  '10minutemail.com',
  'yopmail.com',
  'throwawaymail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'dispostable.com',
  'maildrop.cc',
  'fakeinbox.com',
  'mailnesia.com',
  'mintemail.com',
  'spamgourmet.com',
  'mytemp.email',
  'mohmal.com',
  'tempail.com',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'test.org',
  'fake.com',
  'invalid.com',
  'dummy.com',
  'asdf.com',
  'qwerty.com',
  'voiceforge.oauth',
]);

const GIBBERISH_LOCAL_TOKENS = new Set([
  'test',
  'testing',
  'asdf',
  'asdfg',
  'asdfgh',
  'qwerty',
  'qwert',
  'zxcvb',
  '1234',
  '12345',
  '123456',
  '12345678',
  'fake',
  'dummy',
  'none',
  'null',
  'temp',
  'aaa',
  'aaaa',
  'xyz',
  'abc',
]);

type LangBucket =
  | 'hi'
  | 'hinglish'
  | 'es'
  | 'fr'
  | 'de'
  | 'ja'
  | 'ko'
  | 'pt'
  | 'ru'
  | 'ar'
  | 'en';

function getLangKind(language?: string): LangBucket {
  const lower = (language || '').toLowerCase();
  if (lower.includes('hinglish')) return 'hinglish';
  if (lower.includes('hindi') || lower.includes('हिन्दी')) return 'hi';
  if (lower.includes('spanish') || lower.includes('español')) return 'es';
  if (lower.includes('french') || lower.includes('français')) return 'fr';
  if (lower.includes('german') || lower.includes('deutsch')) return 'de';
  if (lower.includes('japanese') || lower.includes('日本語')) return 'ja';
  if (lower.includes('korean') || lower.includes('한국어')) return 'ko';
  if (lower.includes('portuguese') || lower.includes('português')) return 'pt';
  if (lower.includes('russian') || lower.includes('русский')) return 'ru';
  if (lower.includes('arabic') || lower.includes('العربية')) return 'ar';
  return 'en';
}

function getEnvVar(name: string): string {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      const val = (import.meta.env as Record<string, unknown>)[name];
      if (typeof val === 'string') return val.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

export function getAuthEnvConfig() {
  const sb = getSupabaseConfig();
  return {
    supabaseUrl: sb.url,
    supabaseAnonKey: sb.anonKey,
    hasSupabase: sb.configured,
  };
}

export function isEmailAuthConfigured(): boolean {
  return isSupabaseConfigured();
}

export function isAuthProviderConfigured(provider: AuthProviderType): boolean {
  if (provider === 'email') return isEmailAuthConfigured();
  return isSupabaseConfigured();
}

export function getStoredAuthSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    localStorage.removeItem(LEGACY_MOCK_USERS_KEY);

    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      !parsed ||
      !parsed.user ||
      !parsed.user.email ||
      (typeof parsed.token === 'string' && parsed.token.startsWith('jwt_vf_')) ||
      parsed.user.email.endsWith('@voiceforge.oauth') ||
      parsed.user.emailVerified !== true
    ) {
      localStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }
    // Never rely on a duplicated access_token in localStorage; Supabase Auth holds the real session token.
    return {token: '', user: parsed.user};
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  if (!session.user.emailVerified || session.token.startsWith('jwt_vf_')) {
    return;
  }
  try {
    // Store non-sensitive user profile metadata only — do not duplicate access_token in localStorage.
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({user: session.user}));
  } catch {
    // ignore
  }
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem(LEGACY_MOCK_USERS_KEY);
  } catch {
    // ignore
  }
}

export function validateEmailStrict(
  email: string,
  language?: string,
): {isValid: boolean; cleanEmail: string; error?: string} {
  const lang = getLangKind(language);
  const raw = typeof email === 'string' ? email : '';
  const trimmed = raw.trim();

  if (!trimmed) {
    return {
      isValid: false,
      cleanEmail: '',
      error:
        lang === 'hi'
          ? 'कृपया अपना ईमेल पता दर्ज करें।'
          : lang === 'hinglish'
          ? 'Kripya apna email address daalein.'
          : lang === 'es'
          ? 'El correo electrónico es obligatorio.'
          : lang === 'fr'
          ? "L'adresse e-mail est obligatoire."
          : lang === 'de'
          ? 'Die E-Mail-Adresse ist erforderlich.'
          : lang === 'ja'
          ? 'メールアドレスを入力してください。'
          : 'Email address is required and cannot be empty or whitespace-only.',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      isValid: false,
      cleanEmail: '',
      error:
        lang === 'hi'
          ? 'ईमेल पते में बीच में स्पेस नहीं होना चाहिए।'
          : lang === 'hinglish'
          ? 'Email address ke beech mein space nahi hona chahiye.'
          : lang === 'es'
          ? 'La dirección de correo no debe contener espacios.'
          : lang === 'fr'
          ? "L'adresse e-mail ne doit pas contenir d'espaces."
          : 'Email address must not contain spaces.',
    };
  }

  const cleanEmail = trimmed.toLowerCase();
  if (cleanEmail.length > 254 || !STRICT_EMAIL_REGEX.test(cleanEmail)) {
    return {
      isValid: false,
      cleanEmail: '',
      error:
        lang === 'hi'
          ? 'कृपया सही फॉर्मेट में वैध ईमेल पता दर्ज करें (उदा. name@domain.com)।'
          : lang === 'hinglish'
          ? 'Kripya sahi format mein valid email address daalein (jaise name@domain.com).'
          : lang === 'es'
          ? 'Introduce un correo electrónico válido (ej. name@domain.com).'
          : lang === 'fr'
          ? 'Veuillez saisir une adresse e-mail valide (ex. name@domain.com).'
          : lang === 'ja'
          ? '有効なメールアドレス形式（例: name@domain.com）を入力してください。'
          : 'Please enter a valid email address format (e.g., name@domain.com).',
    };
  }

  const [localPart, domainPart] = cleanEmail.split('@');
  if (
    !localPart ||
    !domainPart ||
    localPart.length < 2 ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    domainPart.includes('..')
  ) {
    return {
      isValid: false,
      cleanEmail: '',
      error:
        lang === 'hi'
          ? 'यह ईमेल पता अमान्य है। कृपया वास्तविक ईमेल उपयोग करें।'
          : lang === 'hinglish'
          ? 'Yeh email address invalid hai. Kripya apna asli email use karein.'
          : 'Invalid email structure. Please enter a real email address.',
    };
  }

  const domainLabels = domainPart.split('.');
  const tld = domainLabels[domainLabels.length - 1] || '';
  if (!/^[a-z]{2,12}$/.test(tld)) {
    return {
      isValid: false,
      cleanEmail: '',
      error:
        lang === 'hi'
          ? 'ईमेल डोमेन का एक्सटेंशन अमान्य है।'
          : lang === 'hinglish'
          ? 'Email domain extension valid nahi hai.'
          : 'Please enter an email with a valid domain extension.',
    };
  }

  const sld = domainLabels[0] || '';
  if (
    DISPOSABLE_OR_PLACEHOLDER_DOMAINS.has(domainPart) ||
    /(.)\1{3,}/.test(localPart) ||
    /(.)\1{2,}/.test(sld) ||
    GIBBERISH_LOCAL_TOKENS.has(localPart) ||
    GIBBERISH_LOCAL_TOKENS.has(sld)
  ) {
    return {
      isValid: false,
      cleanEmail: '',
      error:
        lang === 'hi'
          ? 'अस्थायी या परीक्षण ईमेल पते स्वीकार नहीं किए जाते। कृपया वास्तविक ईमेल दर्ज करें।'
          : lang === 'hinglish'
          ? 'Disposable ya test email addresses allow nahi hain. Kripya apna asli email daalein.'
          : lang === 'es'
          ? 'No se permiten correos temporales o de prueba. Usa un correo real.'
          : lang === 'fr'
          ? 'Les adresses temporaires ou de test ne sont pas autorisées. Utilisez un véritable e-mail.'
          : 'Disposable, test, or gibberish email patterns are not permitted. Please use a real email address.',
    };
  }

  return {isValid: true, cleanEmail};
}

export function validatePasswordStrength(
  pass: string,
  language?: string,
): {isValid: boolean; error?: string} {
  const lang = getLangKind(language);

  if (!pass || !pass.trim()) {
    return {
      isValid: false,
      error:
        lang === 'hi'
          ? 'पासवर्ड आवश्यक है।'
          : lang === 'hinglish'
          ? 'Password daalna zaroori hai.'
          : lang === 'es'
          ? 'La contraseña es obligatoria.'
          : lang === 'fr'
          ? 'Le mot de passe est obligatoire.'
          : 'Password is required and cannot be empty or whitespace-only.',
    };
  }

  if (pass.length < 8) {
    return {
      isValid: false,
      error:
        lang === 'hi'
          ? 'पासवर्ड कम से कम 8 अक्षरों का होना अनिवार्य है।'
          : lang === 'hinglish'
          ? 'Password kam se kam 8 characters ka hona zaroori hai.'
          : lang === 'es'
          ? 'La contraseña debe tener al menos 8 caracteres.'
          : lang === 'fr'
          ? 'Le mot de passe doit contenir au moins 8 caractères.'
          : lang === 'ja'
          ? 'パスワードは8文字以上で入力してください。'
          : 'Password must be at least 8 characters long.',
    };
  }

  if (!/[A-Z]/.test(pass)) {
    return {
      isValid: false,
      error:
        lang === 'hi'
          ? 'पासवर्ड में कम से कम एक बड़ा अक्षर (A-Z) होना चाहिए।'
          : lang === 'hinglish'
          ? 'Password mein kam se kam ek uppercase letter (A-Z) hona zaroori hai.'
          : 'Password must include at least one uppercase letter (A-Z).',
    };
  }

  if (!/[a-z]/.test(pass)) {
    return {
      isValid: false,
      error:
        lang === 'hi'
          ? 'पासवर्ड में कम से कम एक छोटा अक्षर (a-z) होना चाहिए।'
          : lang === 'hinglish'
          ? 'Password mein kam se kam ek lowercase letter (a-z) hona zaroori hai.'
          : 'Password must include at least one lowercase letter (a-z).',
    };
  }

  if (!/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(pass)) {
    return {
      isValid: false,
      error:
        lang === 'hi'
          ? 'पासवर्ड में कम से कम एक अंक (0-9) या विशेष चिह्न होना चाहिए।'
          : lang === 'hinglish'
          ? 'Password mein kam se kam ek number (0-9) ya special character hona zaroori hai.'
          : 'Password must include at least one number or special character.',
    };
  }

  return {isValid: true};
}

function getFriendlyGenericSignInError(language?: string): string {
  const lang = getLangKind(language);
  if (lang === 'hi') return 'अभी साइन इन नहीं हो सका। कृपया पुनः प्रयास करें।';
  if (lang === 'hinglish') return 'Abhi sign in nahi ho paaya. Kripya dubara try karein.';
  if (lang === 'es') return 'No pudimos iniciar sesión en este momento. Inténtalo de nuevo.';
  if (lang === 'fr') return 'Impossible de vous connecter pour le moment. Veuillez réessayer.';
  if (lang === 'de') return 'Anmeldung momentan nicht möglich. Bitte versuche es erneut.';
  if (lang === 'ja') return '現在サインインできませんでした。もう一度お試しください。';
  if (lang === 'ko') return '지금 로그인할 수 없습니다. 다시 시도해 주세요.';
  if (lang === 'pt') return 'Não foi possível entrar agora. Tente novamente.';
  if (lang === 'ru') return 'Не удалось войти сейчас. Пожалуйста, попробуйте еще раз.';
  if (lang === 'ar') return 'تعذر تسجيل الدخول الآن. يرجى المحاولة مرة أخرى.';
  return "We couldn't sign you in right now. Please try again.";
}

function getVerificationNotice(kind: 'signup_pending' | 'signin_unconfirmed', language?: string): string {
  const lang = getLangKind(language);
  if (kind === 'signup_pending') {
    if (lang === 'hi') {
      return 'खाता बन गया है! साइन इन करने से पहले कृपया अपना ईमेल सत्यापित करने के लिए इनबॉक्स जाँचें।';
    }
    if (lang === 'hinglish') {
      return 'Account ban gaya hai! Sign in karne se pehle email verify karne ke liye apna inbox check karein.';
    }
    if (lang === 'es') {
      return '¡Cuenta creada! Revisa tu correo para verificar tu dirección antes de iniciar sesión.';
    }
    if (lang === 'fr') {
      return 'Compte créé ! Vérifiez votre boîte de réception pour confirmer votre e-mail avant de vous connecter.';
    }
    if (lang === 'de') {
      return 'Konto erstellt! Bitte überprüfe deinen Posteingang und bestätige deine E-Mail-Adresse vor der Anmeldung.';
    }
    if (lang === 'ja') {
      return 'アカウントが作成されました！サインインする前に受信トレイを確認してメールアドレスを認証してください。';
    }
    if (lang === 'ko') {
      return '계정이 생성되었습니다! 로그인하기 전에 받은편지함에서 이메일을 인증해 주세요.';
    }
    if (lang === 'pt') {
      return 'Conta criada! Verifique sua caixa de entrada para confirmar seu e-mail antes de entrar.';
    }
    if (lang === 'ru') {
      return 'Аккаунт создан! Проверьте почту и подтвердите свой адрес перед входом.';
    }
    if (lang === 'ar') {
      return 'تم إنشاء الحساب! يرجى التحقق من بريدك الوارد لتأكيد بريدك الإلكتروني قبل تسجيل الدخول.';
    }
    return 'Account created! Please check your inbox to verify your email before signing in.';
  }

  if (lang === 'hi') {
    return 'साइन इन करने से पहले कृपया अपना ईमेल सत्यापित करने के लिए अपना इनबॉक्स जाँचें।';
  }
  if (lang === 'hinglish') {
    return 'Sign in karne se pehle email verify karne ke liye apna inbox check karein.';
  }
  if (lang === 'es') {
    return 'Por favor, revisa tu correo para verificar tu cuenta antes de iniciar sesión.';
  }
  if (lang === 'fr') {
    return 'Veuillez consulter votre boîte de réception pour vérifier votre e-mail avant de vous connecter.';
  }
  if (lang === 'de') {
    return 'Bitte überprüfe deinen Posteingang, um deine E-Mail-Adresse vor der Anmeldung zu bestätigen.';
  }
  if (lang === 'ja') {
    return 'サインインする前に受信トレイを確認してメールアドレスを認証してください。';
  }
  if (lang === 'ko') {
    return '로그인하기 전에 받은편지함에서 이메일 인증을 완료해 주세요.';
  }
  if (lang === 'pt') {
    return 'Verifique sua caixa de entrada para confirmar seu e-mail antes de entrar.';
  }
  if (lang === 'ru') {
    return 'Пожалуйста, проверьте почту и подтвердите свой e-mail перед входом.';
  }
  if (lang === 'ar') {
    return 'يرجى التحقق من بريدك الوارد لتأكيد بريدك الإلكتروني قبل تسجيل الدخول.';
  }
  return 'Please check your inbox to verify your email before signing in.';
}

/**
 * Maps any technical/backend error strictly into calm, non-technical human-friendly messages.
 * Never returns raw server strings, status codes, or terms like "Supabase", "OAuth", "JWT", or "database".
 */
export function mapProviderAuthError(rawMessage: string, language?: string): string {
  const lang = getLangKind(language);
  const msg = (rawMessage || '').toUpperCase();

  if (
    msg.includes('EMAIL_EXISTS') ||
    msg.includes('ALREADY_REGISTERED') ||
    msg.includes('USER ALREADY REGISTERED') ||
    msg.includes('USER_ALREADY_EXISTS')
  ) {
    return lang === 'hi'
      ? 'इस ईमेल से खाता पहले से मौजूद है। कृपया साइन इन करने का प्रयास करें।'
      : lang === 'hinglish'
      ? 'Is email se account pehle se bana hai. Sign in karne ki koshish karein.'
      : lang === 'es'
      ? 'Ya existe una cuenta con este correo electrónico. Intenta iniciar sesión.'
      : lang === 'fr'
      ? 'Un compte existe déjà avec cet e-mail. Essayez de vous connecter.'
      : lang === 'de'
      ? 'Ein Konto mit dieser E-Mail existiert bereits. Versuche, dich anzumelden.'
      : lang === 'ja'
      ? 'このメールアドレスのアカウントは既に存在します。サインインをお試しください。'
      : 'An account with this email already exists. Try signing in instead.';
  }

  if (
    msg.includes('INVALID_LOGIN_CREDENTIALS') ||
    msg.includes('INVALID_PASSWORD') ||
    msg.includes('EMAIL_NOT_FOUND') ||
    msg.includes('INVALID GRANT') ||
    msg.includes('INVALID LOGIN CREDENTIALS')
  ) {
    return lang === 'hi'
      ? 'ईमेल या पासवर्ड गलत है। कृपया पुनः प्रयास करें।'
      : lang === 'hinglish'
      ? 'Email ya password galat hai. Kripya dubara try karein.'
      : lang === 'es'
      ? 'Correo o contraseña incorrectos. Inténtalo de nuevo.'
      : lang === 'fr'
      ? 'E-mail ou mot de passe incorrect. Veuillez réessayer.'
      : lang === 'de'
      ? 'E-Mail oder Passwort ist falsch. Bitte versuche es erneut.'
      : lang === 'ja'
      ? 'メールアドレスまたはパスワードが正しくありません。もう一度お試しください。'
      : 'Incorrect email or password. Please try again.';
  }

  if (
    msg.includes('TOO_MANY_ATTEMPTS') ||
    msg.includes('RATE LIMIT') ||
    msg.includes('OVER_EMAIL_SEND_RATE_LIMIT') ||
    msg.includes('TOO MANY REQUESTS') ||
    msg.includes('429')
  ) {
    return lang === 'hi'
      ? 'बहुत अधिक प्रयास। कृपया कुछ देर प्रतीक्षा करें और पुनः प्रयास करें।'
      : lang === 'hinglish'
      ? 'Bahut zyada attempts ho gaye. Kripya thodi der ruk kar dubara try karein.'
      : lang === 'es'
      ? 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
      : lang === 'fr'
      ? 'Trop de tentatives. Veuillez patienter un instant et réessayer.'
      : lang === 'de'
      ? 'Zu viele Versuche. Bitte warte einen Moment und versuche es erneut.'
      : lang === 'ja'
      ? '試行回数が多すぎます。少し待ってからもう一度お試しください。'
      : 'Too many attempts. Please wait a moment and try again.';
  }

  if (msg.includes('EMAIL NOT CONFIRMED') || msg.includes('EMAIL_NOT_CONFIRMED')) {
    return getVerificationNotice('signin_unconfirmed', language);
  }

  return getFriendlyGenericSignInError(language);
}

function getRedirectNotice(language?: string): string {
  const lang = getLangKind(language);
  if (lang === 'hi') return 'Google साइन-इन पर ले जाया जा रहा है...';
  if (lang === 'hinglish') return 'Google sign-in khola ja raha hai...';
  if (lang === 'es') return 'Abriendo inicio de sesión con Google...';
  if (lang === 'fr') return 'Ouverture de la connexion Google...';
  return 'Opening Google sign-in...';
}

function getOAuthCancelledMessage(language?: string): string {
  const lang = getLangKind(language);
  if (lang === 'hi') return 'Google साइन-इन रद्द कर दिया गया। जब आप तैयार हों तब फिर से प्रयास करें।';
  if (lang === 'hinglish') return 'Google sign-in cancel ho gaya. Jab aap ready ho tab dubara try karein.';
  if (lang === 'es') return 'Se canceló el inicio de sesión con Google. Puedes intentarlo de nuevo.';
  if (lang === 'fr') return 'La connexion Google a été annulée. Vous pouvez réessayer.';
  return 'Google sign-in was cancelled. Try again whenever you are ready.';
}

export function cleanOAuthCallbackUrl(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ['code', 'state', 'error', 'error_code', 'error_description']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    const hash = url.hash || '';
    if (/^#(access_token|refresh_token|error|error_code|error_description)=/i.test(hash)) {
      url.hash = '';
      changed = true;
    }
    if (changed) {
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, document.title, next);
    }
  } catch {
    // ignore URL parse errors
  }
}

export function consumeOAuthCallbackError(language?: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash);
    const errCode = url.searchParams.get('error') || hashParams.get('error') || '';
    const errDesc =
      url.searchParams.get('error_description') || hashParams.get('error_description') || '';
    if (!errCode && !errDesc) return null;
    cleanOAuthCallbackUrl();
    if (/access_denied|cancel/i.test(`${errCode} ${errDesc}`)) {
      return getOAuthCancelledMessage(language);
    }
    return getFriendlyGenericSignInError(language);
  } catch {
    return null;
  }
}

function mapProviderName(
  rawProvider?: string,
  providersList?: unknown,
): AuthProviderType {
  const p = (rawProvider || '').toLowerCase();
  if (p === 'google') return 'google';
  if (Array.isArray(providersList) && providersList.some((x) => String(x).toLowerCase() === 'google')) {
    return 'google';
  }
  return 'email';
}

export function mapSupabaseSession(sbSession: Session | null): AuthSession | null {
  if (!sbSession || !sbSession.user || !sbSession.access_token) return null;
  const user = sbSession.user;
  const email = (user.email || '').trim();
  if (!email || email.endsWith('@voiceforge.oauth')) return null;

  const provider = mapProviderName(user.app_metadata?.provider, user.app_metadata?.providers);
  const emailVerified =
    provider === 'google'
      ? Boolean(
          user.email_confirmed_at ||
            user.confirmed_at ||
            user.user_metadata?.email_verified !== false,
        )
      : Boolean(user.email_confirmed_at || user.confirmed_at);

  // Enforce strict verification for email accounts — never treat unconfirmed signups as active sessions
  if (provider === 'email' && !emailVerified) {
    return null;
  }

  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    email.split('@')[0];

  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    undefined;

  const createdMs = user.created_at ? Date.parse(user.created_at) : Date.now();

  return {
    token: sbSession.access_token,
    user: {
      id: user.id,
      email,
      displayName: rawName,
      avatarUrl,
      provider,
      createdAt: Number.isFinite(createdMs) ? createdMs : Date.now(),
      emailVerified,
    },
  };
}

export function subscribeToAuthSession(
  onSession: (session: AuthSession | null) => void,
  onPasswordRecovery?: () => void,
  onAuthCallbackError?: (errorMessage: string) => void,
): () => void {
  const callbackError = consumeOAuthCallbackError();
  if (callbackError) {
    onAuthCallbackError?.(callbackError);
  }

  if (!isSupabaseConfigured()) {
    onSession(getStoredAuthSession());
    return () => {};
  }

  let active = true;

  void supabase.auth
    .getSession()
    .then(({data, error}) => {
      if (!active) return;
      if (error) {
        console.error('[VoiceForge Auth] Session hydration error:', error);
      }
      const mapped = mapSupabaseSession(data.session);
      if (mapped) {
        cleanOAuthCallbackUrl();
        saveAuthSession(mapped);
        onSession(mapped);
      } else {
        clearAuthSession();
        onSession(null);
      }
    })
    .catch((err) => {
      console.error('[VoiceForge Auth] Session check failed:', err);
      if (!active) return;
      onSession(getStoredAuthSession());
    });

  const {
    data: {subscription},
  } = supabase.auth.onAuthStateChange((event, sbSession) => {
    if (!active) return;
    const mapped = mapSupabaseSession(sbSession);
    if (mapped) {
      cleanOAuthCallbackUrl();
      saveAuthSession(mapped);
      onSession(mapped);
    } else {
      clearAuthSession();
      onSession(null);
    }
    if (event === 'PASSWORD_RECOVERY') {
      onPasswordRecovery?.();
    }
  });

  return () => {
    active = false;
    subscription.unsubscribe();
  };
}

export async function signOutUser(): Promise<void> {
  if (isSupabaseConfigured()) {
    const {error} = await supabase.auth.signOut().catch((err) => ({error: err}));
    if (error) {
      console.error('[VoiceForge Auth] Sign-out error:', error);
    }
  }
  clearAuthSession();
}

export async function authenticateWithEmail(
  email: string,
  pass: string,
  isSignUp: boolean,
  displayName?: string,
  language?: string,
): Promise<AuthActionResult> {
  const lang = getLangKind(language);

  const emailCheck = validateEmailStrict(email, language);
  if (!emailCheck.isValid) {
    return {error: emailCheck.error};
  }
  const cleanEmail = emailCheck.cleanEmail;

  const pwdCheck = validatePasswordStrength(pass, language);
  if (!pwdCheck.isValid) {
    return {error: pwdCheck.error};
  }

  const cleanDisplayName = (displayName || '').trim();
  if (isSignUp && displayName !== undefined && displayName.length > 0 && cleanDisplayName.length < 2) {
    return {
      error:
        lang === 'hi'
          ? 'डिस्प्ले नाम कम से कम 2 अक्षरों का होना चाहिए।'
          : lang === 'hinglish'
          ? 'Display name kam se kam 2 characters ka hona chahiye.'
          : 'Display name must be at least 2 valid characters.',
    };
  }

  if (!isSupabaseConfigured()) {
    console.error('[VoiceForge Auth] Authentication backend configuration missing.');
    return {error: getFriendlyGenericSignInError(language)};
  }

  try {
    if (isSignUp) {
      const {data, error} = await supabase.auth.signUp({
        email: cleanEmail,
        password: pass,
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
          data: cleanDisplayName ? {display_name: cleanDisplayName} : undefined,
        },
      });

      if (error) {
        console.error('[VoiceForge Auth] Sign-up error:', error);
        return {
          error: mapProviderAuthError(error.message, language),
        };
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          error: mapProviderAuthError('USER_ALREADY_EXISTS', language),
        };
      }

      const mapped = mapSupabaseSession(data.session);
      if (!mapped) {
        return {
          verificationPending: true,
          notice: getVerificationNotice('signup_pending', language),
        };
      }

      saveAuthSession(mapped);
      return {session: mapped};
    }

    const {data, error} = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: pass,
    });

    if (error || !data.session || !data.user) {
      if (error) console.error('[VoiceForge Auth] Sign-in error:', error);
      return {
        error: mapProviderAuthError(error?.message || 'INVALID_LOGIN_CREDENTIALS', language),
      };
    }

    const mapped = mapSupabaseSession(data.session);
    if (!mapped) {
      await supabase.auth.signOut().catch(() => null);
      return {
        verificationPending: true,
        error: getVerificationNotice('signin_unconfirmed', language),
      };
    }

    saveAuthSession(mapped);
    return {session: mapped};
  } catch (err) {
    console.error('[VoiceForge Auth] Email authentication exception:', err);
    return {
      error: getFriendlyGenericSignInError(language),
    };
  }
}

export async function requestPasswordReset(
  email: string,
  language?: string,
): Promise<AuthActionResult> {
  const lang = getLangKind(language);
  const emailCheck = validateEmailStrict(email, language);
  if (!emailCheck.isValid) {
    return {error: emailCheck.error};
  }

  if (!isSupabaseConfigured()) {
    console.error('[VoiceForge Auth] Password reset unavailable: missing configuration.');
    return {error: getFriendlyGenericSignInError(language)};
  }

  try {
    const {error} = await supabase.auth.resetPasswordForEmail(emailCheck.cleanEmail, {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (error) {
      console.error('[VoiceForge Auth] Password reset error:', error);
      return {
        error: mapProviderAuthError(error.message, language),
      };
    }
    return {
      notice:
        lang === 'hi'
          ? 'यदि यह ईमेल पंजीकृत है, तो पासवर्ड रीसेट लिंक आपके इनबॉक्स में भेज दिया गया है।'
          : lang === 'hinglish'
          ? 'Agar yeh email registered hai, toh password reset link aapke inbox mein bhej diya gaya hai.'
          : lang === 'es'
          ? 'Si el correo está registrado, hemos enviado las instrucciones para restablecer la contraseña.'
          : 'If this email is registered, password reset instructions have been sent to your inbox.',
    };
  } catch (err) {
    console.error('[VoiceForge Auth] Password reset exception:', err);
    return {
      error: getFriendlyGenericSignInError(language),
    };
  }
}

async function isGoogleProviderEnabled(): Promise<{checked: boolean; enabled: boolean}> {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: {apikey: SUPABASE_ANON_KEY},
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return {checked: false, enabled: true};
    const settings = (await res.json()) as {external?: Record<string, boolean>};
    if (settings && settings.external && typeof settings.external.google === 'boolean') {
      return {checked: true, enabled: settings.external.google};
    }
    return {checked: false, enabled: true};
  } catch {
    return {checked: false, enabled: true};
  }
}

export async function authenticateWithGoogle(language?: string): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    console.error('[VoiceForge Auth] Google sign-in unavailable: auth client unconfigured.');
    return {error: getFriendlyGenericSignInError(language)};
  }

  try {
    const status = await isGoogleProviderEnabled();
    if (status.checked && !status.enabled) {
      console.error('[VoiceForge Auth] Google provider is currently disabled in auth settings.');
      return {error: getFriendlyGenericSignInError(language)};
    }

    const {error} = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        queryParams: {access_type: 'offline', prompt: 'select_account'},
      },
    });

    if (error) {
      console.error('[VoiceForge Auth] Google sign-in error:', error);
      return {error: getFriendlyGenericSignInError(language)};
    }

    return {
      redirecting: true,
      notice: getRedirectNotice(language),
    };
  } catch (err) {
    console.error('[VoiceForge Auth] Google sign-in exception:', err);
    return {error: getFriendlyGenericSignInError(language)};
  }
}

/**
 * Compatibility export kept for internal callers/tests. Routes only supported 'google' provider.
 */
export async function authenticateWithOAuth(
  provider: 'google',
  language?: string,
): Promise<AuthActionResult> {
  if (provider !== 'google') {
    console.error('[VoiceForge Auth] Unsupported sign-in provider requested:', provider);
    return {error: getFriendlyGenericSignInError(language)};
  }
  return authenticateWithGoogle(language);
}

export async function updateUserProfile(
  userId: string,
  updates: {displayName?: string},
  language?: string,
): Promise<{profile: UserProfile | null; error?: string}> {
  const cleanName = (updates.displayName || '').trim();
  if (cleanName.length < 2) {
    return {
      profile: null,
      error: validateDisplayNameError(language),
    };
  }

  try {
    if (isSupabaseConfigured()) {
      const {data, error} = await supabase.auth.updateUser({
        data: {display_name: cleanName},
      });
      if (error) {
        console.error('[VoiceForge Auth] Profile update error:', error);
        return {
          profile: null,
          error: getFriendlyProfileSaveError(language),
        };
      }
      if (data.user) {
        const session = getStoredAuthSession();
        if (session && session.user.id === userId) {
          session.user.displayName = cleanName;
          saveAuthSession(session);
          return {profile: session.user};
        }
      }
    }

    const session = getStoredAuthSession();
    if (session && session.user.id === userId) {
      session.user.displayName = cleanName;
      saveAuthSession(session);
      return {profile: session.user};
    }
    return {profile: null};
  } catch (err) {
    console.error('[VoiceForge Auth] Profile update exception:', err);
    return {
      profile: null,
      error: getFriendlyProfileSaveError(language),
    };
  }
}

function getFriendlyProfileSaveError(language?: string): string {
  const lang = getLangKind(language);
  if (lang === 'hi') return 'अभी प्रोफ़ाइल अपडेट नहीं हो सकी। कृपया पुनः प्रयास करें।';
  if (lang === 'hinglish') return 'Abhi profile update nahi ho saki. Kripya dubara try karein.';
  return "We couldn't save your changes right now. Please try again.";
}

function validateDisplayNameError(language?: string): string {
  const lang = getLangKind(language);
  if (lang === 'hi') return 'डिस्प्ले नाम कम से कम 2 अक्षरों का होना चाहिए।';
  if (lang === 'hinglish') return 'Display name kam se kam 2 characters ka hona chahiye.';
  return 'Display name must be at least 2 characters.';
}

export async function updateUserPassword(
  newPassword: string,
  language?: string,
  currentPassword?: string,
): Promise<{ok: boolean; error?: string}> {
  const check = validatePasswordStrength(newPassword, language);
  if (!check.isValid) {
    return {ok: false, error: check.error};
  }
  try {
    if (!isSupabaseConfigured()) {
      console.error('[VoiceForge Auth] Password update unavailable: unconfigured.');
      return {ok: false, error: getFriendlyProfileSaveError(language)};
    }
    if (currentPassword !== undefined) {
      const session = getStoredAuthSession();
      if (session?.user.provider === 'email' && session.user.email) {
        if (!currentPassword.trim()) {
          return {
            ok: false,
            error: mapProviderAuthError('INVALID_LOGIN_CREDENTIALS', language),
          };
        }
        const {error: verifyErr} = await supabase.auth.signInWithPassword({
          email: session.user.email,
          password: currentPassword,
        });
        if (verifyErr) {
          return {
            ok: false,
            error: mapProviderAuthError(verifyErr.message || 'INVALID_LOGIN_CREDENTIALS', language),
          };
        }
      }
    }
    const {error} = await supabase.auth.updateUser({password: newPassword});
    if (error) {
      console.error('[VoiceForge Auth] Password update error:', error);
      return {ok: false, error: getFriendlyProfileSaveError(language)};
    }
    return {ok: true};
  } catch (err) {
    console.error('[VoiceForge Auth] Password update exception:', err);
    return {
      ok: false,
      error: getFriendlyProfileSaveError(language),
    };
  }
}

const USER_STUDIO_LOCAL_KEYS = [
  'voiceforge_progress_v1',
  'voiceforge_recordings_v1',
  'voiceforge_favorites_v1',
  'voiceforge_bonus_xp_v1',
  'voiceforge_active_take_v1',
  'voiceforge_arena_state_v1',
  'voiceforge_byok_key_v1',
  'voiceforge_ai_providers_v1',
  'voiceforge_api_config_v1',
  'voiceforge_default_audio_fx_v1',
  'voiceforge_user_audio_presets_v1',
  'voiceforge_default_video_fx_v1',
  'voiceforge_user_video_presets_v1',
  'voiceforge_default_music_track_id_v1',
  'voiceforge_music_favorites_v1',
];

const USER_STUDIO_IDB_NAMES = [
  'voiceforge_idb',
  'voiceforge_db_v1',
  'voiceforge_arena_idb',
  'voiceforge_music_library_idb',
];

function deleteIndexedDbDatabase(dbName: string): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function purgeLocalStudioData(): Promise<void> {
  clearAuthSession();
  if (typeof window === 'undefined') return;
  try {
    for (const key of USER_STUDIO_LOCAL_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage access errors
  }
  await Promise.all(USER_STUDIO_IDB_NAMES.map((name) => deleteIndexedDbDatabase(name)));
}

export async function deleteUserAccount(_userId: string): Promise<{ok: boolean; error?: string}> {
  if (isSupabaseConfigured()) {
    try {
      const {error} = await supabase.rpc('delete_user');
      if (error) {
        console.error(
          '[VoiceForge Auth] Account delete RPC error (ensure supabase_delete_user.sql is applied):',
          error,
        );
        return {
          ok: false,
          error:
            error.message ||
            'Could not delete account on server. Ensure supabase_delete_user.sql is applied in Supabase SQL Editor.',
        };
      }
    } catch (err) {
      console.error('[VoiceForge Auth] Account delete RPC exception:', err);
      return {
        ok: false,
        error: err instanceof Error && err.message ? err.message : 'Account deletion failed due to a network error.',
      };
    }
    await supabase.auth.signOut().catch(() => null);
  }
  await purgeLocalStudioData();
  return {ok: true};
}
