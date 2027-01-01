import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Compass,
  Globe,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {AppTab} from './Header';
import {SUPPORTED_LANGUAGES} from '../data/voiceCatalog';
import {
  getGuideSpeechLang,
  getGuideTranslation,
  resolveGuideLanguageByName,
} from '../data/guideTranslations';
import {
  askOptionalSelfHostedFallback,
  getLocalizedArticleAnswer,
  searchForgeGuide,
  type ForgeGuideArticle,
} from '../data/forgeGuideKB';
import {waitForElementAndStartTour} from '../utils/forgeGuideTour';
import type {WorkspaceMode} from '../utils/gateAndStorage';

interface MinimalSpeechRecognitionEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface MinimalSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: MinimalSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => MinimalSpeechRecognition;

interface ForgeGuideAssistantProps {
  activeTab: AppTab;
  workspaceMode: WorkspaceMode;
  uiLanguage: string;
  onNavigate: (tab: AppTab) => void;
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  steps?: string[];
  article?: ForgeGuideArticle;
}

export const ForgeGuideAssistant: React.FC<ForgeGuideAssistantProps> = ({
  activeTab,
  workspaceMode,
  uiLanguage,
  onNavigate,
  onChangeWorkspaceMode,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [guideLang, setGuideLang] = useState<string>(uiLanguage || 'English');
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const recognitionRef = useRef<MinimalSpeechRecognition | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const langObj = useMemo(() => resolveGuideLanguageByName(guideLang), [guideLang]);
  const copy = useMemo(() => getGuideTranslation(guideLang), [guideLang]);

  useEffect(() => {
    if (uiLanguage) setGuideLang(uiLanguage);
  }, [uiLanguage]);

  // Seed localized welcome greeting on first open or language change when empty
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 0
        ? [{id: 'welcome', role: 'assistant', text: copy.greeting}]
        : prev.map((m) => (m.id === 'welcome' ? {...m, text: copy.greeting} : m)),
    );
  }, [copy.greeting]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [messages, isOpen]);

  // Cancel active speech & mic on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakReply = useCallback(
    (text: string) => {
      if (voiceMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const speechLang = getGuideSpeechLang(guideLang);
        utterance.lang = speechLang;
        utterance.rate = 1.02;
        const voices = window.speechSynthesis.getVoices();
        const match =
          voices.find((v) => v.lang.toLowerCase() === speechLang.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(speechLang.split('-')[0].toLowerCase()));
        if (match) utterance.voice = match;
        window.speechSynthesis.speak(utterance);
      } catch {
        // silently ignore speech synthesis errors
      }
    },
    [voiceMuted, guideLang],
  );

  const triggerArticleTour = useCallback(
    (article: ForgeGuideArticle) => {
      if (article.requireWorkspaceMode && workspaceMode !== article.requireWorkspaceMode) {
        onChangeWorkspaceMode(article.requireWorkspaceMode);
      }
      if (article.routeTab && activeTab !== article.routeTab) {
        onNavigate(article.routeTab);
      }
      if (article.tourSteps.length > 0) {
        setIsOpen(false);
        waitForElementAndStartTour(article.tourSteps, {
          nextBtn: copy.tourNext,
          prevBtn: copy.tourPrev,
          doneBtn: copy.tourDone,
        });
      }
    },
    [activeTab, workspaceMode, onNavigate, onChangeWorkspaceMode, copy.tourNext, copy.tourPrev, copy.tourDone],
  );

  const handleAsk = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: q,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setIsThinking(true);

      const {article} = searchForgeGuide(q);

      if (article) {
        const replyText = getLocalizedArticleAnswer(article, langObj.code);
        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          steps: article.steps,
          article,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setIsThinking(false);
        speakReply(replyText);

        // Automatically spotlight the exact UI button/panel on screen
        if (article.tourSteps.length > 0) {
          window.setTimeout(() => {
            triggerArticleTour(article);
          }, 320);
        }
        return;
      }

      // Optional self-hosted backend fallback only when configured and local search confidence is low
      const remoteReply = await askOptionalSelfHostedFallback(q, langObj.name);
      const fallbackText = remoteReply || copy.noExactMatch;
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: fallbackText,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setIsThinking(false);
      speakReply(fallbackText);
    },
    [langObj.code, langObj.name, copy.noExactMatch, speakReply, triggerArticleTour],
  );

  const handleToggleMic = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors
      }
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      setMessages((prev) => [
        ...prev,
        {id: `sys-${Date.now()}`, role: 'assistant', text: copy.micUnsupported},
      ]);
      return;
    }

    try {
      const rec = new Recognition();
      rec.lang = getGuideSpeechLang(guideLang);
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsListening(false);
        if (transcript) {
          void handleAsk(transcript);
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col items-end gap-2.5 pointer-events-none">
      {isOpen && (
        <div
          role="dialog"
          aria-label={copy.title}
          className="pointer-events-auto w-[calc(100vw-2rem)] sm:w-[378px] max-h-[74vh] rounded-2xl border border-cyan-400/40 bg-[#080D1C]/95 backdrop-blur-xl shadow-[0_18px_50px_rgba(2,6,23,0.9),0_0_24px_rgba(34,211,238,0.18)] flex flex-col overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-3.5 py-2.5 border-b border-white/10 bg-gradient-to-r from-cyan-950/70 via-slate-900/90 to-indigo-950/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/25">
                <Sparkles className="w-4 h-4 text-slate-950" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">{copy.title}</div>
                <div className="text-[10px] text-cyan-300 font-medium truncate">{copy.offlineBadge}</div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setVoiceMuted((prev) => {
                    const next = !prev;
                    if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                    return next;
                  });
                }}
                aria-label={voiceMuted ? copy.unmuteVoice : copy.muteVoice}
                title={voiceMuted ? copy.unmuteVoice : copy.muteVoice}
                className="p-1.5 rounded-lg border border-white/10 bg-slate-900/80 text-slate-200 hover:text-cyan-300 hover:border-cyan-400/40 transition"
              >
                {voiceMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-300" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={copy.closeBtn}
                className="p-1.5 rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 hover:text-white transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Language Selector (44+ Languages) */}
          <div className="px-3.5 py-2 border-b border-white/10 bg-slate-950/60 flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <select
              aria-label="Guide language"
              value={langObj.name}
              onChange={(e) => setGuideLang(e.target.value)}
              className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.nativeName !== l.name ? `${l.name} · ${l.nativeName}` : l.name}
                </option>
              ))}
            </select>
          </div>

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 text-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3 py-2 space-y-1.5 leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-slate-900/90 border border-white/10 text-slate-100'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.steps && msg.steps.length > 0 && (
                    <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-300">
                      {msg.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>
                  )}
                  {msg.article && msg.article.tourSteps.length > 0 && (
                    <button
                      type="button"
                      onClick={() => triggerArticleTour(msg.article!)}
                      className="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition"
                    >
                      <Compass className="w-3 h-3" />
                      <span>{copy.showOnScreen}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {isThinking && (
              <div className="text-[11px] text-cyan-300 italic">Thinking...</div>
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Quick-Tap Starter Pills */}
          <div className="px-3 py-2 border-t border-white/10 bg-slate-950/60 flex flex-wrap gap-1.5">
            {copy.quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void handleAsk(prompt)}
                className="rounded-full border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1 text-[10px] font-semibold text-cyan-100 transition"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar (Text + Mic Voice Input) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk(inputText);
            }}
            className="p-2.5 border-t border-white/10 bg-slate-950 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={isListening ? copy.micStop : copy.micStart}
              title={isListening ? copy.micStop : copy.micStart}
              className={`p-2 rounded-xl border transition shrink-0 ${
                isListening
                  ? 'border-rose-400 bg-rose-500/25 text-rose-200 animate-pulse'
                  : 'border-slate-700 bg-slate-900 text-cyan-300 hover:border-cyan-400/50'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={isListening ? copy.micListening : copy.placeholder}
              className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isThinking}
              aria-label={copy.sendBtn}
              className="p-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-bold transition shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Bottom-Right Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-label={copy.launcherLabel}
        className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-cyan-300/60 bg-gradient-to-r from-[#0C1830] via-[#0E2444] to-[#1A1A40] hover:brightness-115 px-3.5 py-2.5 text-xs font-extrabold text-cyan-100 shadow-[0_8px_28px_rgba(2,6,23,0.8),0_0_18px_rgba(34,211,238,0.28)] transition active:scale-95"
      >
        <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
        <span>{isOpen ? copy.closeBtn : copy.launcherLabel}</span>
      </button>
    </div>
  );
};
