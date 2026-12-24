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
    title: 'Privacy Policy & Comprehensive Data Disclosure',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: '1. Data Collection & Device Permission Transparency',
        body: 'Voice & Dub Forge (voice-forge.in) processes personal and device data strictly to operate your voice-over and dubbing workstation. We collect account/profile identifiers (verified email address and display name) only when you explicitly register through Supabase Auth. Device permissions requested: Microphone only (used for live vocal recording, pitch telemetry, and rehearsal drills, active strictly while recording), and browser storage (IndexedDB/localStorage) for saving your studio takes, projects, and offline preferences. Voice & Dub Forge acts solely as an Application and Data Fiduciary and does NOT act as or claim to be a registered "Consent Manager" entity.',
      },
      {
        heading: '2. Vendor Processing Responsibility & Under-18 Safeguards',
        body: 'Even when third-party cloud authentication, database, storage, or AI provider APIs process data on Voice & Dub Forge’s behalf, Voice & Dub Forge remains fully responsible and accountable for safeguarding your personal data and limiting processing strictly to stated studio purposes. Voice & Dub Forge also enforces strict Under-18 / Children’s Data safeguards: users under 18 require verifiable parental or legal guardian consent to register, and we strictly prohibit behavioral tracking, profiling, or targeted advertising involving minors.',
      },
      {
        heading: '3. User Data Rights, 90-Day Grievance Redressal & Nominee Option',
        body: 'You hold complete rights over your personal data: (a) Right to Access & Review a summary of your data; (b) Right to Correct or update inaccurate profile details; (c) Right to Withdraw consent at any time; and (d) Right to Erasure / permanent Account Deletion directly in Profile Settings. For any privacy questions or grievances, contact our Grievance Officer at grievance@voice-forge.in — all valid grievances are addressed within a maximum timeline of 90 days. Users also have the option to designate a Nominee via grievance@voice-forge.in to exercise their data rights in the event of death or incapacity.',
      },
      {
        heading: '4. Local Voice-Over Processing & On-Device Storage',
        body: 'Voice-over recording, waveform editing, Vocal Remover / stem separation, and imported audio/video playback run locally on your device via the Web Audio API. Your vocal recordings and practice telemetry remain under your control in IndexedDB and localStorage.',
      },
      {
        heading: '5. Personal Multi-Provider BYOK Keys & Third-Party AI Terms',
        body: 'Voice & Dub Forge ships with zero hardcoded developer AI keys. When you connect your own key (Google Gemini, Anthropic Claude, OpenAI, OpenRouter, Groq, or a custom OpenAI-compatible endpoint), your key stays locally in your browser and communicates directly over HTTPS with your chosen provider.',
      },
      {
        heading: '6. Cookies & Google AdSense Third-Party Advertising',
        body: 'Voice & Dub Forge uses essential browser storage (localStorage and IndexedDB) to save your language choice, offline takes, and studio drafts. When Google AdSense is active on voice-forge.in, Google and third-party vendors may use cookies (including Google advertising cookies) to serve ads based on a user’s prior visits to this site or other websites. You may opt out of personalized advertising at any time by visiting Google Ad Settings (https://adssettings.google.com) or AboutAds (https://www.aboutads.info/choices/). Personalized tracking and targeted advertising are strictly disabled for users under 18.',
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Terms & Conditions',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: '1. Studio Access, Authentic Registration & Explicit Consent',
        body: 'By creating an account or using Voice & Dub Forge (voice-forge.in), you agree to provide an authentic, non-disposable email address and strong password, and to accept these Terms & Conditions and the Privacy Policy without pre-ticked consent. Voice & Dub Forge operates as an Application and Data Fiduciary and makes no claim to operate as a statutory "Consent Manager". Users under 18 years of age may only create an account with verifiable parental or guardian consent.',
      },
      {
        heading: '2. Voice-Over Practice Scope & Responsible Voice Ethics',
        body: 'Voice & Dub Forge provides vocal rehearsal, dubbing alignment, stem separation, and speech coaching tools exclusively for lawful creative, educational, accessibility, and localization workflows. You agree never to use recordings, dubs, or voice-changed outputs to impersonate real individuals for fraud, defamation, harassment, non-consensual deception, or intellectual property infringement.',
      },
      {
        heading: '3. User Media Ownership, Third-Party Vendors & Account Deletion',
        body: 'You retain full ownership and copyright responsibility for audio, scripts, and video files you import or export. When third-party cloud authentication or storage vendors are configured, Voice & Dub Forge remains responsible for ensuring contractual data safeguards. You may permanently delete your account and purge local studio records at any time from User Profile -> Delete Account.',
      },
      {
        heading: '4. Personal BYOK API Keys, Disclaimers & Grievance Redressal',
        body: 'When using Bring Your Own Key (BYOK) AI evaluation, you are responsible for your own API provider quotas and billing. For disputes, privacy complaints, or Nominee rights requests, contact grievance@voice-forge.in; verified grievances are resolved within up to 90 days.',
      },
    ],
  },
  disclaimer: {
    id: 'disclaimer',
    title: 'Disclaimer',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: 'Vocal Health & Medical Notice',
        body: 'Voice & Dub Forge offers educational voice-over and dubbing practice tools, not medical or clinical speech-language pathology advice. If you experience hoarseness, throat pain, or vocal fatigue, rest your voice immediately and consult a licensed laryngologist or speech-language pathologist.',
      },
      {
        heading: 'AI Evaluation & Browser Stem Separation Notice',
        body: 'AI Director scores and WPM estimates assist structured rehearsal and depend on microphone quality and room acoustics.',
      },
    ],
  },
  about: {
    id: 'about',
    title: 'About Voice & Dub Forge',
    updatedAt: 'December 24, 2026',
    sections: [
      {
        heading: 'Our Mission',
        body: 'Voice & Dub Forge (voice-forge.in) was built to give voice-over artists, Hindi and multilingual dubbing creators, narrators, and independent video editors a complete browser-native audio workstation—without subscriptions, watermarks, or bulky desktop installs.',
      },
      {
        heading: 'What Creators Can Do Here',
        body: 'Inside one unified studio, creators can rehearse timed scripts in 45 languages, clean up voice recordings with studio EQ, noise gating, compression, and pitch tools, separate vocals from background music stems, sync dubbed narration against video clips, and export broadcast-ready WAV, MP3, WebM, SRT, and WebVTT files.',
      },
      {
        heading: 'Built for Privacy & Accessibility',
        body: 'All audio DSP and video compositing execute on-device via Web Audio API, keeping your studio takes and optional Bring Your Own Key (BYOK) AI credentials under your direct control.',
      },
    ],
  },
  contact: {
    id: 'contact',
    title: 'Contact Us & Grievance Redressal',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: 'Studio Support, Grievance Officer & Nominee Desk',
        body: 'For privacy grievances, data rights (access, correction, consent withdrawal, erasure), or Nominee designations, contact grievance@voice-forge.in or support@voice-forge.in. All grievances are formally resolved within a maximum timeline of 90 days.',
      },
    ],
  },
};

const LEGAL_DOCUMENTS_HI: Record<LegalSectionId, LegalDocument> = {
  privacy: {
    id: 'privacy',
    title: 'गोपनीयता नीति और पूर्ण डेटा प्रकटीकरण',
    updatedAt: '11 दिसंबर 2026',
    sections: [
      {
        heading: '1. डेटा संग्रह और डिवाइस अनुमति पारदर्शिता',
        body: 'Voice & Dub Forge (voice-forge.in) आपके वॉइस-ओवर और डबिंग स्टूडियो को संचालित करने के लिए ही डेटा संसाधित करता है। कॉन्फ़िगर किए गए प्रमाणीकरण प्रदाता से पंजीकरण करने पर हम खाता पहचानकर्ता (सत्यापित ईमेल व डिस्प्ले नाम) एकत्र करते हैं। डिवाइस अनुमतियाँ: माइक्रोफ़ोन (केवल रिकॉर्डिंग करते समय वोकल टेक व पिच टेलीमेट्री के लिए), कैमरा (वैकल्पिक लिप-सिंक समीक्षा के लिए, केवल आपके मैन्युअल शुरू करने पर), और ब्राउज़र स्टोरेज (IndexedDB/localStorage)। Voice & Dub Forge केवल एक एप्लिकेशन / डेटा फ़िड्यूशियरी के रूप में कार्य करता है और किसी पंजीकृत "Consent Manager" होने का दावा नहीं करता।',
      },
      {
        heading: '2. थर्ड-पार्टी वेंडर जिम्मेदारी और 18 वर्ष से कम (नाबालिग) सुरक्षा',
        body: 'यदि थर्ड-पार्टी क्लाउड प्रमाणीकरण, डेटाबेस या AI प्रदाता Voice & Dub Forge की ओर से डेटा प्रोसेस करते हैं, तब भी आपके डेटा की सुरक्षा और सीमित उपयोग की पूरी जिम्मेदारी Voice & Dub Forge की रहती है। 18 वर्ष से कम आयु के उपयोगकर्ताओं के लिए सत्यापन योग्य माता-पिता/अभिभावक की सहमति अनिवार्य है, और नाबालिगों के डेटा पर व्यवहारिक ट्रैकिंग, प्रोफाइलिंग या लक्षित विज्ञापन पूरी तरह प्रतिबंधित हैं।',
      },
      {
        heading: '3. उपयोगकर्ता अधिकार, 90-दिन शिकायत निवारण और नॉमिनी विकल्प',
        body: 'आपको अपने डेटा पर पूर्ण अधिकार हैं: (क) डेटा सारांश देखने/एक्सेस करने का अधिकार; (ख) गलत विवरण सुधारने का अधिकार; (ग) किसी भी समय सहमति वापस लेने का अधिकार; और (घ) प्रोफ़ाइल सेटिंग्स से स्थायी खाता विलोपन (Erasure) का अधिकार। किसी भी शिकायत या अधिकार अनुरोध के लिए हमारे शिकायत अधिकारी (Grievance Officer) से grievance@voice-forge.in पर संपर्क करें — सभी मान्य शिकायतों का समाधान अधिकतम 90 दिनों के भीतर किया जाता है। मृत्यु या अक्षमता की स्थिति में अपने डेटा अधिकारों के प्रयोग के लिए आप grievance@voice-forge.in के माध्यम से एक नॉमिनी (Nominee) भी नामित कर सकते हैं।',
      },
      {
        heading: '4. स्थानीय ऑडियो प्रोसेसिंग और ऑन-डिवाइस स्टोरेज',
        body: 'वॉइस-ओवर रिकॉर्डिंग, वेवफ़ॉर्म एडिटिंग, वोकल रिमूवर और आयातित ऑडियो/वीडियो प्लेबैक Web Audio API के माध्यम से सीधे आपके डिवाइस पर चलते हैं।',
      },
      {
        heading: '5. व्यक्तिगत BYOK API कुंजी सुरक्षा और Google AdSense कुकीज़',
        body: 'Voice & Dub Forge में कोई भी हार्डकोडेड डेवलपर AI कुंजी नहीं है। आपकी व्यक्तिगत Gemini, Claude, OpenAI या कस्टम कुंजी केवल आपके ब्राउज़र में स्थानीय रूप से सुरक्षित रहती है। जब voice-forge.in पर Google AdSense सक्रिय होता है, तो Google और तृतीय-पक्ष विक्रेता आपकी पिछली वेबसाइट विज़िट के आधार पर विज्ञापन दिखाने के लिए कुकीज़ का उपयोग कर सकते हैं। आप https://adssettings.google.com पर जाकर व्यक्तिगत विज्ञापन (personalized ads) कभी भी बंद कर सकते हैं।',
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'नियम और शर्तें (Terms & Conditions)',
    updatedAt: '11 दिसंबर 2026',
    sections: [
      {
        heading: '1. वास्तविक पंजीकरण, स्पष्ट सहमति और आयु सीमा',
        body: 'Voice & Dub Forge (voice-forge.in) पर खाता बनाकर या उपयोग करके आप एक वास्तविक (non-disposable) ईमेल और मजबूत पासवर्ड देने तथा बिना किसी पहले से टिक किए गए बॉक्स के इन नियमों व गोपनीयता नीति को स्पष्ट रूप से स्वीकार करने के लिए सहमत होते हैं। Voice & Dub Forge कोई "Consent Manager" नहीं है बल्कि डेटा फ़िड्यूशियरी है। 18 वर्ष से कम आयु के उपयोगकर्ता केवल माता-पिता/अभिभावक की सहमति से ही पंजीकरण कर सकते हैं।',
      },
      {
        heading: '2. जिम्मेदार वॉइस-ओवर एवं नैतिक उपयोग',
        body: 'Voice & Dub Forge के डबिंग, अभ्यास और वॉइस इफ़ेक्ट टूल केवल वैध रचनात्मक, शैक्षिक और लोकलाइज़ेशन कार्यों के लिए हैं। धोखाधड़ी, मानहानि, भ्रम या कॉपीराइट उल्लंघन के लिए किसी वास्तविक व्यक्ति की नकल करना सख्त वर्जित है।',
      },
      {
        heading: '3. उपयोगकर्ता मीडिया स्वामित्व, वेंडर दायित्व और खाता विलोपन',
        body: 'आपके द्वारा आयात या निर्यात किए गए ऑडियो और वीडियो पर कॉपीराइट जिम्मेदारी आपकी रहती है। थर्ड-पार्टी वेंडरों द्वारा डेटा सुरक्षा मानकों के पालन की जिम्मेदारी Voice & Dub Forge सुनिश्चित करता है। आप प्रोफ़ाइल -> खाता हटाएँ से कभी भी अपना खाता स्थायी रूप से मिटा सकते हैं।',
      },
      {
        heading: '4. BYOK कोटा और 90-दिन शिकायत निवारण',
        body: 'BYOK मोड में अपने AI प्रदाता के बिलिंग व कोटा के लिए आप स्वयं उत्तरदायी हैं। किसी भी शिकायत या नॉमिनी अनुरोध के लिए grievance@voice-forge.in पर संपर्क करें (अधिकतम 90 दिनों में समाधान)।',
      },
    ],
  },
  disclaimer: {
    id: 'disclaimer',
    title: 'अस्वीकरण (Disclaimer)',
    updatedAt: '11 दिसंबर 2026',
    sections: [
      {
        heading: 'स्वर स्वास्थ्य एवं चिकित्सा सूचना',
        body: 'Voice & Dub Forge शैक्षिक वॉइस-ओवर अभ्यास उपकरण प्रदान करता है, यह चिकित्सकीय सलाह नहीं है। गले में दर्द या थकान होने पर अपनी आवाज़ को आराम दें और विशेषज्ञ चिकित्सक से परामर्श लें।',
      },
      {
        heading: 'AI मूल्यांकन सूचना',
        body: 'AI डायरेक्टर स्कोर और WPM अनुमान अभ्यास में सहायता के लिए हैं और माइक्रोफ़ोन की गुणवत्ता तथा कमरे की ध्वनिकी पर निर्भर करते हैं।',
      },
    ],
  },
  about: {
    id: 'about',
    title: 'Voice & Dub Forge के बारे में',
    updatedAt: '11 दिसंबर 2026',
    sections: [
      {
        heading: 'हमारा उद्देश्य',
        body: 'Voice & Dub Forge (voice-forge.in) वॉइस एक्टर्स, डबिंग कलाकारों और बहुभाषी क्रिएटर्स को ब्राउज़र-आधारित संपूर्ण वॉइस-ओवर व डबिंग स्टूडियो प्रदान करता है।',
      },
    ],
  },
  contact: {
    id: 'contact',
    title: 'संपर्क एवं शिकायत निवारण',
    updatedAt: '11 दिसंबर 2026',
    sections: [
      {
        heading: 'स्टूडियो सहायता, शिकायत अधिकारी और नॉमिनी डेस्क',
        body: 'गोपनीयता शिकायतों, डेटा अधिकारों (एक्सेस, सुधार, सहमति वापसी, विलोपन) या नॉमिनी नामांकन के लिए grievance@voice-forge.in या support@voice-forge.in पर संपर्क करें। सभी शिकायतों का समाधान अधिकतम 90 दिनों के भीतर किया जाता है।',
      },
    ],
  },
};

const LEGAL_DOCUMENTS_HINGLISH: Record<LegalSectionId, LegalDocument> = {
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy aur Complete Data Disclosure',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: '1. Data Collection & Device Permissions Transparency',
        body: 'Voice & Dub Forge (voice-forge.in) sirf aapke voice-over aur dubbing studio ko chalane ke liye data process karta hai. Supabase Auth se register karne par hum account identifiers (verified email aur display name) collect karte hain. Device permissions: sirf Microphone (live vocal recording aur pitch check ke liye, sirf recording ke dauran active), aur local browser storage (IndexedDB/localStorage). Voice & Dub Forge ek standard Data Fiduciary / App hai aur koi registered "Consent Manager" hone ka daava nahi karta.',
      },
      {
        heading: '2. Vendor Responsibility & Under-18 (Minors) Safeguards',
        body: 'Agar third-party cloud auth, database, ya AI APIs Voice & Dub Forge ke behalf par data process karte hain, tab bhi aapke data ki security aur limited use ki poori zimmedari Voice & Dub Forge ki hi hoti hai. Under-18 users ke liye verifiable parental/guardian consent zaroori hai, aur minors ke data par behavioral tracking, profiling ya targeted ads poori tarah band hain.',
      },
      {
        heading: '3. User Data Rights, 90-Day Grievance Redressal & Nominee Option',
        body: 'Aapko apne data par poore rights hain: (a) Data summary access/review karne ka haq; (b) Galat details correct karne ka haq; (c) Kabhi bhi consent withdraw karne ka haq; aur (d) Profile Settings se permanent Account Delete (Erasure) karne ka haq. Kisi bhi privacy complaint ke liye hamare Grievance Officer ko grievance@voice-forge.in par likhein — sabhi valid grievances maximum 90 days ke andar resolve ki jati hain. Death ya incapacity ki sthiti mein apne rights ke liye aap grievance@voice-forge.in ke zariye Nominee bhi set kar sakte hain.',
      },
      {
        heading: '4. Local Audio Processing & On-Device Storage',
        body: 'Voice-over recording, waveform editing, Vocal Remover aur media playback Web Audio API se seedhe aapke device par chalte hain.',
      },
      {
        heading: '5. Personal BYOK API Keys Security & Google AdSense Cookies',
        body: 'Voice & Dub Forge mein koi hardcoded developer AI key nahi hai. Aapki personal Gemini, Claude, OpenAI ya custom key aapke browser mein hi locally save rehti hai. Jab voice-forge.in par Google AdSense active hota hai, tab Google aur third-party vendors cookies use karke relevant ads dikha sakte hain. Aap https://adssettings.google.com par jaakar personalized ads kabhi bhi opt-out kar sakte hain.',
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Terms & Conditions',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: '1. Real Account Validation, Unchecked Consent & Eligibility',
        body: 'Voice & Dub Forge (voice-forge.in) par Sign Up ya Sign In karne par aap real (non-disposable) email aur strong password dene, aur bina kisi pre-ticked box ke Terms & Privacy Policy explicitly accept karne ke liye agree karte hain. Voice & Dub Forge ek Data Fiduciary hai, koi "Consent Manager" nahi. 18 saal se kam umr ke users sirf parent/guardian consent ke saath hi account bana sakte hain.',
      },
      {
        heading: '2. Voice Acting Practice & Responsible Ethics',
        body: 'Voice & Dub Forge dubbing, narration rehearsal aur voice FX tools sirf lawful creative aur educational practice ke liye hain. Fraud, defamation, ya bina permission kisi asli insaan ki nakal karna sakht mana hai.',
      },
      {
        heading: '3. Media Ownership, Vendor Liability & Account Deletion',
        body: 'Aap jo audio ya video import/export karte hain uski copyright responsibility aapki rehti hai. Configured cloud vendors ke sath data safety ensure karne ki zimmedari Voice & Dub Forge ki rehti hai. Aap User Profile -> Delete Account se kabhi bhi apna account permanently delete kar sakte hain.',
      },
      {
        heading: '4. BYOK Quotas & 90-Day Grievance Support',
        body: 'BYOK AI keys ke quotas aur billing ki zimmedari user ki khud ki hoti hai. Kisi bhi dispute, grievance, ya Nominee request ke liye grievance@voice-forge.in par contact karein (90 days max resolution timeline).',
      },
    ],
  },
  disclaimer: {
    id: 'disclaimer',
    title: 'Disclaimer',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: 'Vocal Health & Medical Notice',
        body: 'Voice & Dub Forge sirf educational voice-over practice tools deta hai, yeh medical advice nahi hai. Agar gale mein dard ya thakan ho toh aawaz ko aaram dein aur doctor se milein.',
      },
      {
        heading: 'AI Scoring Notice',
        body: 'AI Director scores aur WPM estimates practice mein madad ke liye hain aur aapke mic aur room acoustics par depend karte hain.',
      },
    ],
  },
  about: {
    id: 'about',
    title: 'About Voice & Dub Forge',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: 'Our Mission',
        body: 'Voice & Dub Forge (voice-forge.in) voice actors, dubbing artists aur creators ko browser mein hi complete voice-over aur dubbing workstation deta hai.',
      },
    ],
  },
  contact: {
    id: 'contact',
    title: 'Contact Us & Grievance Redressal',
    updatedAt: 'December 11, 2026',
    sections: [
      {
        heading: 'Studio Support, Grievance Officer & Nominee Desk',
        body: 'Privacy grievances, data rights (access, correction, consent withdrawal, deletion) ya Nominee request ke liye grievance@voice-forge.in ya support@voice-forge.in par likhein. Sabhi requests 90 days ke andar resolve ki jati hain.',
      },
    ],
  },
};

export function getLegalDocuments(uiLanguage: string = 'English'): Record<LegalSectionId, LegalDocument> {
  const lower = uiLanguage.toLowerCase();
  if (lower.includes('hinglish')) return LEGAL_DOCUMENTS_HINGLISH;
  if (lower.includes('hindi') || lower.includes('हिन्दी')) return LEGAL_DOCUMENTS_HI;
  return LEGAL_DOCUMENTS;
}
