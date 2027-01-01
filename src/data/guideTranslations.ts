import {SUPPORTED_LANGUAGES} from './voiceCatalog';

export interface GuideUiTranslation {
  title: string;
  subtitle: string;
  launcherLabel: string;
  greeting: string;
  placeholder: string;
  sendBtn: string;
  micStart: string;
  micStop: string;
  micListening: string;
  micUnsupported: string;
  muteVoice: string;
  unmuteVoice: string;
  showOnScreen: string;
  tourNext: string;
  tourPrev: string;
  tourDone: string;
  offlineBadge: string;
  noExactMatch: string;
  quickPrompts: string[];
  closeBtn: string;
}

const ENGLISH_GUIDE: GuideUiTranslation = {
  title: 'Forge Guide',
  subtitle: 'Instant Interactive Assistant',
  launcherLabel: 'Forge Guide',
  greeting:
    'Hi! Ask or speak any question about Voice & Dub Forge. I will answer instantly and spotlight the exact button on your screen.',
  placeholder: 'Ask how to dub, cut silence, remove BGM...',
  sendBtn: 'Send',
  micStart: 'Speak question',
  micStop: 'Stop listening',
  micListening: 'Listening...',
  micUnsupported: 'Voice input is not supported in this browser. You can type your question instead.',
  muteVoice: 'Mute voice replies',
  unmuteVoice: 'Enable voice replies',
  showOnScreen: 'Highlight on Screen',
  tourNext: 'Next →',
  tourPrev: '← Back',
  tourDone: 'Got it',
  offlineBadge: 'Instant • Works Offline',
  noExactMatch:
    'I could not find an exact match for that yet. Try one of these quick actions or ask in simpler words:',
  quickPrompts: [
    'How do I dub a video?',
    'Where are transitions?',
    'How to remove BGM?',
    'How to upload a video?',
    'How to export?',
  ],
  closeBtn: 'Close guide',
};

const TRANSLATION_OVERRIDES: Record<string, Partial<GuideUiTranslation>> = {
  hi: {
    title: 'फ़ॉर्ज गाइड',
    subtitle: 'इंस्टेंट इंटरैक्टिव असिस्टेंट',
    launcherLabel: 'गाइड',
    greeting:
      'नमस्ते! वॉइस एंड डब फ़ॉर्ज के बारे में कुछ भी पूछें या बोलें। मैं तुरंत जवाब दूँगा और स्क्रीन पर सही बटन हाइलाइट कर दूँगा।',
    placeholder: 'पूछें: वीडियो डब कैसे करें, BGM कैसे हटाएँ...',
    sendBtn: 'भेजें',
    micStart: 'बोलकर पूछें',
    micStop: 'सुनना बंद करें',
    micListening: 'सुन रहा हूँ...',
    muteVoice: 'आवाज़ बंद करें',
    unmuteVoice: 'आवाज़ चालू करें',
    showOnScreen: 'स्क्रीन पर दिखाएँ',
    tourNext: 'आगे →',
    tourPrev: '← पीछे',
    tourDone: 'समझ गया',
    offlineBadge: 'इंस्टेंट • ऑफ़लाइन उपलब्ध',
    noExactMatch: 'इसका सटीक जवाब नहीं मिला। इनमें से कोई सवाल चुनें या आसान शब्दों में पूछें:',
    quickPrompts: [
      'वीडियो डब कैसे करें?',
      'ट्रांज़िशन कहाँ हैं?',
      'BGM कैसे हटाएँ?',
      'वीडियो अपलोड कैसे करें?',
      'एक्सपोर्ट कैसे करें?',
    ],
    closeBtn: 'गाइड बंद करें',
  },
  'hi-en': {
    title: 'Forge Guide',
    subtitle: 'Instant Interactive Assistant',
    launcherLabel: 'Guide',
    greeting:
      'Namaste! Voice & Dub Forge ke baare me kuch bhi type ya bol kar pucho. Main turant answer dunga aur screen par exact button highlight kar dunga.',
    placeholder: 'Pucho: video dub kaise kare, BGM kaise hataye...',
    sendBtn: 'Bhejo',
    micStart: 'Bol kar pucho',
    micStop: 'Sunna band karo',
    micListening: 'Sun raha hoon...',
    muteVoice: 'Voice mute karo',
    unmuteVoice: 'Voice on karo',
    showOnScreen: 'Screen par dikhao',
    tourNext: 'Aage →',
    tourPrev: '← Peeche',
    tourDone: 'Samajh gaya',
    offlineBadge: 'Instant • Offline Ready',
    noExactMatch: 'Iska exact match nahi mila. Inme se koi quick option try karo ya simple shabdon me pucho:',
    quickPrompts: [
      'Video dub kaise kare?',
      'Transitions kaha hai?',
      'BGM kaise hataye?',
      'Video upload kaise kare?',
      'Export kaise kare?',
    ],
    closeBtn: 'Guide band karo',
  },
  es: {
    subtitle: 'Asistente Interactivo Instantáneo',
    greeting:
      '¡Hola! Escribe o habla sobre cualquier función de Voice & Dub Forge. Te responderé al instante y resaltaré el botón exacto en pantalla.',
    placeholder: 'Pregunta cómo doblar, quitar música...',
    sendBtn: 'Enviar',
    micStart: 'Hablar',
    micStop: 'Detener',
    micListening: 'Escuchando...',
    showOnScreen: 'Mostrar en pantalla',
    tourNext: 'Siguiente →',
    tourPrev: '← Atrás',
    tourDone: 'Listo',
    offlineBadge: 'Instantáneo • Sin conexión',
    quickPrompts: [
      '¿Cómo doblar un video?',
      '¿Dónde están las transiciones?',
      '¿Cómo quitar la música de fondo?',
      '¿Cómo subir un video?',
      '¿Cómo exportar?',
    ],
  },
  fr: {
    subtitle: 'Assistant Interactif Instantané',
    greeting:
      'Bonjour ! Écrivez ou parlez pour découvrir Voice & Dub Forge. Je réponds instantanément et j’illumine le bon bouton à l’écran.',
    placeholder: 'Demandez comment doubler, couper le silence...',
    sendBtn: 'Envoyer',
    micStart: 'Parler',
    micStop: 'Arrêter',
    micListening: 'Écoute...',
    showOnScreen: 'Montrer à l’écran',
    tourNext: 'Suivant →',
    tourPrev: '← Retour',
    tourDone: 'Compris',
    offlineBadge: 'Instantané • Hors ligne',
    quickPrompts: [
      'Comment doubler une vidéo ?',
      'Où sont les transitions ?',
      'Comment retirer la musique ?',
      'Comment importer une vidéo ?',
      'Comment exporter ?',
    ],
  },
  de: {
    subtitle: 'Sofortiger Interaktiver Assistent',
    greeting:
      'Hallo! Tippe oder sprich deine Frage zu Voice & Dub Forge. Ich antworte sofort und markiere den passenden Button direkt auf dem Bildschirm.',
    placeholder: 'Frage zu Dubbing, Übergängen, Export...',
    sendBtn: 'Senden',
    micStart: 'Sprechen',
    micStop: 'Stoppen',
    micListening: 'Hört zu...',
    showOnScreen: 'Auf dem Bildschirm zeigen',
    tourNext: 'Weiter →',
    tourPrev: '← Zurück',
    tourDone: 'Verstanden',
    offlineBadge: 'Sofort • Offline bereit',
    quickPrompts: [
      'Wie synchronisiere ich ein Video?',
      'Wo sind Übergänge?',
      'Wie entferne ich Hintergrundmusik?',
      'Wie lade ich ein Video hoch?',
      'Wie exportiere ich?',
    ],
  },
  ja: {
    subtitle: 'インスタント対話アシスタント',
    greeting:
      'こんにちは！Voice & Dub Forge の使い方を入力または音声で質問してください。すぐに回答し、画面上の該当ボタンをハイライトします。',
    placeholder: 'アフレコ、BGM除去、書き出しなどを質問...',
    sendBtn: '送信',
    micStart: '音声入力',
    micStop: '停止',
    micListening: '聞き取り中...',
    showOnScreen: '画面でハイライト',
    tourNext: '次へ →',
    tourPrev: '← 戻る',
    tourDone: 'OK',
    offlineBadge: '高速 • オフライン対応',
    quickPrompts: [
      '動画のアフレコ方法は？',
      'トランジションはどこ？',
      'BGMを消す方法は？',
      '動画のアップロード方法は？',
      '書き出し方法は？',
    ],
  },
  ko: {
    subtitle: '즉시 대화형 가이드 어시스턴트',
    greeting:
      '안녕하세요! Voice & Dub Forge 기능에 대해 입력하거나 말씀해 주세요. 즉시 답변하고 화면의 정확한 버튼을 강조 표시합니다.',
    placeholder: '더빙, 배경음 제거, 내보내기 등을 질문하세요...',
    sendBtn: '전송',
    micStart: '음성 질문',
    micStop: '중지',
    micListening: '듣는 중...',
    showOnScreen: '화면에서 보기',
    tourNext: '다음 →',
    tourPrev: '← 이전',
    tourDone: '확인',
    offlineBadge: '즉시 • 오프라인 지원',
  },
  ar: {
    subtitle: 'مساعد تفاعلي فوري',
    greeting:
      'مرحبًا! اكتب أو تحدث بأي سؤال حول Voice & Dub Forge وسأجيبك فورًا مع تحديد الزر المطلوب على الشاشة.',
    placeholder: 'اسأل عن الدبلجة أو إزالة الموسيقى أو التصدير...',
    sendBtn: 'إرسال',
    micStart: 'تحدث',
    micStop: 'إيقاف',
    micListening: 'جارٍ الاستماع...',
    showOnScreen: 'إظهار على الشاشة',
    tourNext: 'التالي →',
    tourPrev: '← رجوع',
    tourDone: 'تم',
    offlineBadge: 'فوري • يعمل بدون إنترنت',
  },
  pt: {
    subtitle: 'Assistente Interativo Instantâneo',
    greeting:
      'Olá! Pergunte digitando ou falando sobre o Voice & Dub Forge. Eu respondo na hora e destaco o botão exato na tela.',
    placeholder: 'Pergunte como dublar, remover música...',
    sendBtn: 'Enviar',
    micStart: 'Falar',
    micStop: 'Parar',
    micListening: 'Ouvindo...',
    showOnScreen: 'Destacar na tela',
    tourNext: 'Próximo →',
    tourPrev: '← Voltar',
    tourDone: 'Entendi',
    offlineBadge: 'Instantâneo • Offline',
  },
  ru: {
    subtitle: 'Мгновенный интерактивный помощник',
    greeting:
      'Привет! Напишите или произнесите вопрос о Voice & Dub Forge — я мгновенно отвечу и подсвечу нужную кнопку на экране.',
    placeholder: 'Спросите про дубляж, удаление музыки, экспорт...',
    sendBtn: 'Отправить',
    micStart: 'Голосовой ввод',
    micStop: 'Стоп',
    micListening: 'Слушаю...',
    showOnScreen: 'Показать на экране',
    tourNext: 'Далее →',
    tourPrev: '← Назад',
    tourDone: 'Готово',
    offlineBadge: 'Мгновенно • Офлайн',
  },
  zh: {
    subtitle: '即时互动助手',
    greeting: '你好！请打字或语音提问有关 Voice & Dub Forge 的任何功能，我会立即解答并在屏幕上高亮对应按钮。',
    placeholder: '提问：如何配音、去除背景音乐、导出...',
    sendBtn: '发送',
    micStart: '语音提问',
    micStop: '停止',
    micListening: '正在聆听...',
    showOnScreen: '在屏幕上高亮',
    tourNext: '下一步 →',
    tourPrev: '← 上一步',
    tourDone: '知道了',
    offlineBadge: '即时 • 离线可用',
  },
  bn: {
    subtitle: 'তাৎক্ষণিক ইন্টারেক্টিভ সহকারী',
    greeting: 'নমস্কার! Voice & Dub Forge সম্পর্কে যা খুশি লিখুন বা বলুন, আমি সাথে সাথে উত্তর দিয়ে স্ক্রিনে সঠিক বোতাম হাইলাইট করব।',
    sendBtn: 'পাঠান',
    showOnScreen: 'স্ক্রিনে দেখান',
    offlineBadge: 'তাৎক্ষণিক • অফলাইন প্রস্তুত',
  },
  ta: {
    subtitle: 'உடனடி ஊடாடும் உதவியாளர்',
    greeting: 'வணக்கம்! Voice & Dub Forge பற்றி எதையும் தட்டச்சு செய்யவும் அல்லது பேசவும். உடனே பதிலளித்து திரையில் சரியான பொத்தானைக் காட்டுவேன்.',
    sendBtn: 'அனுப்பு',
    showOnScreen: 'திரையில் காட்டு',
    offlineBadge: 'உடனடி • ஆஃப்லைன்',
  },
  te: {
    subtitle: 'తక్షణ ఇంటరాక్టివ్ సహాయకుడు',
    greeting: 'నమస్కారం! Voice & Dub Forge గురించి ఏదైనా టైప్ చేయండి లేదా మాట్లాడండి. నేను వెంటనే సమాధానం ఇచ్చి సరైన బటన్‌ను హైలైట్ చేస్తాను.',
    sendBtn: 'పంపు',
    showOnScreen: 'స్క్రీన్‌పై చూపించు',
    offlineBadge: 'తక్షణం • ఆఫ్‌లైన్',
  },
  mr: {
    subtitle: 'त्वरित इंटरअॅक्टिव्ह सहाय्यक',
    greeting: 'नमस्कार! Voice & Dub Forge बद्दल काहीही टाइप करा किंवा बोला. मी लगेच उत्तर देईन आणि स्क्रीनवर योग्य बटण हायलाइट करेन.',
    sendBtn: 'पाठवा',
    showOnScreen: 'स्क्रीनवर दाखवा',
    offlineBadge: 'त्वरित • ऑफलाइन तयार',
  },
  gu: {
    subtitle: 'ત્વરિત ઇન્ટરેક્ટિવ સહાયક',
    greeting: 'નમસ્તે! Voice & Dub Forge વિશે કંઈ પણ લખો અથવા બોલો. હું તરત જવાબ આપીશ અને સ્ક્રીન પર સાચું બટન હાઇલાઇટ કરીશ.',
    sendBtn: 'મોકલો',
    showOnScreen: 'સ્ક્રીન પર બતાવો',
    offlineBadge: 'ત્વરિત • ઑફલાઇન',
  },
  pa: {
    subtitle: 'ਤੁਰੰਤ ਇੰਟਰਐਕਟਿਵ ਸਹਾਇਕ',
    greeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! Voice & Dub Forge ਬਾਰੇ ਕੁਝ ਵੀ ਟਾਈਪ ਕਰੋ ਜਾਂ ਬੋਲੋ। ਮੈਂ ਤੁਰੰਤ ਜਵਾਬ ਦੇਵਾਂਗਾ ਤੇ ਸਕ੍ਰੀਨ ਉੱਤੇ ਸਹੀ ਬਟਨ ਹਾਈਲਾਈਟ ਕਰਾਂਗਾ।',
    sendBtn: 'ਭੇਜੋ',
    showOnScreen: 'ਸਕ੍ਰੀਨ ਤੇ ਦਿਖਾਓ',
    offlineBadge: 'ਤੁਰੰਤ • ਆਫ਼ਲਾਈਨ',
  },
  ur: {
    subtitle: 'فوری انٹرایکٹو اسسٹنٹ',
    greeting: 'السلام علیکم! Voice & Dub Forge کے بارے میں کچھ بھی لکھیں یا بولیں۔ میں فوراً جواب دوں گا اور اسکرین پر صحیح بٹن نمایاں کروں گا۔',
    sendBtn: 'بھیجیں',
    showOnScreen: 'اسکرین پر دکھائیں',
    offlineBadge: 'فوری • آف لائن',
  },
};

export function resolveGuideLanguageByName(nameOrCode: string) {
  const low = (nameOrCode || 'English').trim().toLowerCase();
  return (
    SUPPORTED_LANGUAGES.find(
      (l) => l.name.toLowerCase() === low || l.code.toLowerCase() === low,
    ) || SUPPORTED_LANGUAGES[0]
  );
}

export function getGuideTranslation(nameOrCode: string): GuideUiTranslation {
  const lang = resolveGuideLanguageByName(nameOrCode);
  const override = TRANSLATION_OVERRIDES[lang.code];
  if (!override) return ENGLISH_GUIDE;
  return {
    ...ENGLISH_GUIDE,
    ...override,
    quickPrompts: override.quickPrompts || ENGLISH_GUIDE.quickPrompts,
  };
}

export function getGuideSpeechLang(nameOrCode: string): string {
  return resolveGuideLanguageByName(nameOrCode).speechLang || 'en-US';
}
