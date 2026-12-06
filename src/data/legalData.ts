export type LegalSectionId = 'privacy' | 'terms' | 'disclaimer' | 'about' | 'contact';

export interface LegalDocument {
  id: LegalSectionId;
  title: string;
  updatedAt: string;
  sections: Array<{heading: string; body: string}>;
}

export const LEGAL_DOCUMENTS: Record<LegalSectionId, LegalDocument> = {
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    updatedAt: 'November 28, 2026',
    sections: [
      {
        heading: '1. Local Voice-Over Processing & On-Device Storage',
        body: 'VoiceForge (voice-forge.in) processes microphone telemetry, waveform editing, Vocal Remover / stem separation, and uploaded local video/audio playback directly on your device using the Web Audio API. Your vocal recordings, edited takes, and practice progress are stored locally via IndexedDB and browser localStorage—never uploaded to our own servers.',
      },
      {
        heading: '2. DPDP Act (India) Voice & Personal Data Compliance',
        body: 'Under India’s Digital Personal Data Protection (DPDP) Act, voice recordings submitted by you for optional AI Director evaluation constitute user-controlled audio data processed strictly on your explicit click/action ("Run AI Coach Analysis" or "Detect AI Subtitle & Script Cues"). VoiceForge stores zero server-side voice archives, zero voiceprint biometrics, and processes contact inquiries solely to respond to your support request.',
      },
      {
        heading: '3. Personal Multi-Provider BYOK Keys & Third-Party AI Terms',
        body: 'By default, VoiceForge ships with zero hardcoded developer API keys. When you connect your own API key (Google Gemini, Anthropic Claude, OpenAI, OpenRouter, Groq, or a custom OpenAI-compatible endpoint), your key remains stored strictly locally in your browser/device and sends requests directly over HTTPS from your browser to your selected provider. Data processed by your chosen AI provider is governed by that provider’s API Terms and Data Retention policies.',
      },
      {
        heading: '4. Your Rights, Grievance Contact & Instant Deletion',
        body: 'You may wipe all locally saved takes, scores, WPM history, and your saved AI provider API keys at any time in Settings ("Reset My Progress" and "Remove Key") or by clearing browser site data. For DPDP data requests or grievances, email support@voice-forge.in.',
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Terms & Conditions',
    updatedAt: 'November 28, 2026',
    sections: [
      {
        heading: '1. Voice-Over & Dubbing Practice Scope',
        body: 'By accessing or installing VoiceForge (voice-forge.in), you agree to use the vocal practice workstation, stem separator, AI director feedback, and audio/video dubbing practice tools solely for lawful creative, educational, rehearsal, and localization purposes. VoiceForge provides browser-based voice-over recording and audio mixing tools—it does not perform automated deepfake voice cloning or facial video lip-modification.',
      },
      {
        heading: '2. Responsible Voice Acting & Impression Ethics',
        body: 'VoiceForge provides mimicry and character voice practice for artistic performance, parody, narration training, and multilingual dubbing. You agree not to use recordings or synthesized outputs to impersonate real individuals for fraud, defamation, non-consensual deception, or copyright infringement.',
      },
      {
        heading: '3. User Media & Copyright Responsibility',
        body: 'You retain full ownership and legal responsibility for audio and video files you import or export. Ensure you hold appropriate rights or fair-use permission for any third-party media used in VoiceForge.',
      },
      {
        heading: '4. Personal BYOK Keys & Service Quotas',
        body: 'When using Bring Your Own Key (BYOK) mode, you supply your own AI provider API key (Google AI Studio Gemini, Anthropic Claude, OpenAI, OpenRouter, Groq, or custom endpoints) and remain responsible for quotas, CORS/network access, and billing under your chosen provider account. Local recording, Voice Changer pitch/pace/formant DSP, Vocal Remover / stem separation, Multi-Track Video editing, and WAV/MP3/WebM export operate offline without any API key.',
      },
    ],
  },
  disclaimer: {
    id: 'disclaimer',
    title: 'Disclaimer',
    updatedAt: 'November 28, 2026',
    sections: [
      {
        heading: 'Vocal Health & Medical Notice',
        body: 'VoiceForge offers educational voice-over and dubbing practice tools, not medical or clinical speech-language pathology advice. If you experience hoarseness, throat pain, or vocal fatigue, rest your voice immediately and consult a licensed laryngologist or speech-language pathologist.',
      },
      {
        heading: 'AI Evaluation & Browser Stem Separation Notice',
        body: 'AI Director scores and WPM estimates assist structured rehearsal and depend on microphone quality and room acoustics. Browser Vocal Remover & Music/Instrumental Stem Separation uses client-side stereo mid-side phase and frequency splitting—results are an approximation that work best on stereo recordings and do not modify external copyrighted media.',
      },
    ],
  },
  about: {
    id: 'about',
    title: 'About VoiceForge',
    updatedAt: 'November 28, 2026',
    sections: [
      {
        heading: 'Our Mission',
        body: 'VoiceForge (voice-forge.in) equips voice actors, dubbing artists, multilingual narrators, and content creators with a complete browser-native Voice-Over & Dubbing Practice workstation—uniting live pitch telemetry, timeline cue translation, stereo stem separation, and studio audio mastering in one zero-bloat workspace.',
      },
      {
        heading: 'Cross-Platform PWA & Android WebView Architecture',
        body: 'Engineered for Windows, macOS, Android WebView, iOS, and modern desktop browsers, VoiceForge combines Web Audio API OLA pitch/pace/formant processing, Canvas multi-track video editing, IndexedDB take persistence, and multi-provider AI coaching in one installable app.',
      },
    ],
  },
  contact: {
    id: 'contact',
    title: 'Contact Us',
    updatedAt: 'November 28, 2026',
    sections: [
      {
        heading: 'Studio Support, DPDP Requests & Licensing',
        body: 'Questions about VoiceForge Studio (voice-forge.in), Android APK/PWA support, multilingual training scripts, or privacy inquiries? Submit your message using the form below or email support@voice-forge.in.',
      },
    ],
  },
};
