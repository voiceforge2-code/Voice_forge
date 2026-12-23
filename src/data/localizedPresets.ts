import type {ArchetypePreset, VoiceGenre} from './voiceCatalog';
import {ARCHETYPE_PRESETS, VOICE_GENRES} from './voiceCatalog';

export interface LocalizedPresetOverride {
  title: string;
  mimicTarget: string;
  summary: string;
  sampleLine: string;
}

export interface LocalizedGenreOverride {
  name: string;
  shortName: string;
  description: string;
  cueStyle: string;
}

// Comprehensive localized preset dictionary for top languages
const LOCALIZED_PRESETS_MAP: Record<string, Record<string, LocalizedPresetOverride>> = {
  hindi: {
    midnight_trailer: {
      title: 'मूवी ट्रेलर बास',
      mimicTarget: 'क्लासिक हॉलीवुड ग्रैवल नैरेटर',
      summary: 'कंठ को थोड़ा नीचे करें, अंतिम अक्षरों पर सीने का वायुप्रवाह बनाए रखें और 0.6s के नाटकीय विराम लें।',
      sampleLine: 'खामोशी पर बनी इस दुनिया में... सिर्फ एक आवाज़ ने झुकने से मना किया।',
    },
    anime_hero: {
      title: 'एनीमे हीरो ब्रेकथ्रू',
      mimicTarget: 'निडर शोनेन मुख्य पात्र',
      summary: 'उज्ज्वल अग्र मुख प्रक्षेपण, तीक्ष्ण व्यंजन और अडिग संकल्प के साथ वोकल डिलीवरी।',
      sampleLine: 'भले ही हमारे ऊपर आसमान फट जाए, मैं इस ढाल को कभी नहीं गिराऊँगा!',
    },
    shonen_rival: {
      title: 'जापानी एनीमे प्रतिद्वंद्वी',
      mimicTarget: 'दृढ़ एनीमे प्रतिद्वंद्वी',
      summary: 'सामने के मास्क अनुनाद को प्रोजेक्ट करें और अंतिम ताल पर व्यंजनों को साफ़ बोलें।',
      sampleLine: 'अभी खेल ख़त्म नहीं हुआ! अपनी सीमा के पार, अभी इसी पल कदम बढ़ाओ!',
    },
    obsidian_villain: {
      title: 'शातिर मास्टरमाइंड विलन',
      mimicTarget: 'शांत मखमली-बैरीटोन विरोधी',
      summary: 'धीमी फुसफुसाहट से ज़रा ऊपर बोलें, तीक्ष्ण उच्चारण और बेचैन करने वाले धीमे विराम रखें।',
      sampleLine: 'तुम मेरी चौखट पर फ़ौज ले आए... और यह कभी नहीं पूछा कि दरवाज़ा किसने खोला था।',
    },
    calm_narrator: {
      title: 'शांत प्रकृति नैरेटर',
      mimicTarget: 'विश्वसनीय शांत इतिहासकार',
      summary: 'सीने के मध्य का सौम्य स्वर, संतुलित स्वर लंबाई, कोमल साँस संक्रमण और गहरा सम्मान।',
      sampleLine: 'इन विशाल बेसाल्ट चट्टानों के नीचे, लहरें यादों से भी पुरानी लय बनाए रखती हैं।',
    },
    news_anchor: {
      title: 'प्राइम-टाइम न्यूज़ एंकर',
      mimicTarget: 'लाइव न्यूज़ डेस्क एंकर',
      summary: 'सटीक स्टूडियो डिक्शन, सुर्खियों पर नियंत्रित नीचे की ओर उतार और शून्य हिचकिचाहट।',
      sampleLine: 'आज रात की ताज़ा ख़बर: कक्षीय टेलीमेट्री ने पुष्टि की है कि डीप-स्पेस रिले अभी ऑनलाइन हुआ है।',
    },
    bollywood_noir: {
      title: 'हिन्दी नोइर डबिंग',
      mimicTarget: 'गंभीर हिन्दी क्राइम जासूस',
      summary: 'साँस को धीमा और नियंत्रित रखें; हिन्दी वाक्यों के बीच ठहराव से तनाव बनाएँ।',
      sampleLine: 'शहर की हर बारिश सबूत धो देती है... सिवाय उस एक आवाज़ के।',
    },
    hinglish_action: {
      title: 'हिंग्लिश अर्बन डबिंग',
      mimicTarget: 'दमदार हिन्दी/हिंग्लिश एक्शन हीरो',
      summary: 'दमदार हिन्दी अंदाज़ और स्वाभाविक हिंग्लिश तालमेल के साथ सीने के उभार पर ज़ोर दें।',
      sampleLine: 'प्लान सिंपल है बॉस—या तो गेम आज खत्म होगा, या हम हिस्ट्री लिखेंगे!',
    },
    gaming_streamer: {
      title: 'गेमिंग स्ट्रीमर और कास्टर',
      mimicTarget: 'जोशीला एरिना स्ट्रीमर और शाउटकास्टर',
      summary: 'तेज़ साँस रिकवरी, संक्रामक ऊर्जा और 165 WPM से ऊपर स्पष्ट उच्चारण।',
      sampleLine: 'हो ही नहीं सकता कि उसने सिर्फ एक HP पर ट्रिपल-पैरी कर दी—चैट, इसे अभी क्लिप करो!',
    },
    faceless_hook: {
      title: 'यूट्यूब स्टोरीटेलर हुक',
      mimicTarget: 'हाई-रिटेंशन डॉक्यूमेंट्री क्रिएटर',
      summary: 'पहले 5 शब्दों पर उत्साहजनक चढ़ाव के साथ शुरुआत करें, फिर आवाज़ को ठहराव दें।',
      sampleLine: 'प्रसारण में गायब उन तीन सेकंडों पर किसी ने ध्यान नहीं दिया—जब तक ऑडियो इंजीनियरों ने इसे धीमा नहीं किया।',
    },
  },
  hinglish: {
    midnight_trailer: {
      title: 'Movie Trailer Bass',
      mimicTarget: 'Classic Hollywood Gravel Narrator',
      summary: 'Larynx ko thoda drop karein, final syllables par chest resonance sustain karein aur 0.6s dramatic pauses lein.',
      sampleLine: 'Silence par bani iss duniya mein... ek frequency ne rukne se inkaar kar diya.',
    },
    anime_hero: {
      title: 'Anime Hero Breakthrough',
      mimicTarget: 'Fearless Shonen Protagonist',
      summary: 'Bright forward projection, sharp consonant snaps aur full power resolve delivery.',
      sampleLine: 'Chahe sky humare upar phat jaaye, main ye shield kabhi nahi giraunga!',
    },
    shonen_rival: {
      title: 'Anime Rival Battle',
      mimicTarget: 'Determined Anime Rival',
      summary: 'Forward resonance project karein aur final beat par crisp consonants deliver karein.',
      sampleLine: 'Game abhi khatam nahi hua! Limits ke aage abhi isi waqt step up karna hoga!',
    },
    obsidian_villain: {
      title: 'Mastermind Cold Villain',
      mimicTarget: 'Cold Velvet-Baritone Antagonist',
      summary: 'Whisper se thoda upar bolein, razor-sharp diction aur unsettling slow pauses ke saath.',
      sampleLine: 'Tum mere gates par army lekar aaye... par ye kabhi nahi poocha ki darwaaza kisne khola.',
    },
    calm_narrator: {
      title: 'Calm Nature Narrator',
      mimicTarget: 'Authoritative Calm Chronicler',
      summary: 'Warm mid-chest tone, even vowel flow aur reverent calm delivery.',
      sampleLine: 'In towering cliffs ke neeche, waves memory se bhi puraani rhythm maintain karti hain.',
    },
    news_anchor: {
      title: 'Prime-Time News Anchor',
      mimicTarget: 'Authoritative Live News Anchor',
      summary: 'Crisp studio diction, downward headline inflection aur zero hesitation delivery.',
      sampleLine: 'Breaking tonight: deep space relay online ho chuka hai orbital telemetry ke mutaabiq.',
    },
    bollywood_noir: {
      title: 'Hindi Noir Dubbing',
      mimicTarget: 'Brooding Hindi Crime Detective',
      summary: 'Breath ko low aur control rakhein; Hindi dialogue clauses ke beech pause se tension build karein.',
      sampleLine: 'Shehar ki har baarish saboot dho deti hai... siwaye us ek aawaaz ke.',
    },
    hinglish_action: {
      title: 'Hinglish Urban Dubbing',
      mimicTarget: 'High-Charisma Hindi/Hinglish Action Hero',
      summary: 'Punchy Hindi attitude aur natural Hinglish cadence ke saath chest emphasis maintain karein.',
      sampleLine: 'Plan simple hai boss—ya toh game aaj khatam hoga, ya hum history likhenge!',
    },
    gaming_streamer: {
      title: 'Gaming Streamer & Caster',
      mimicTarget: 'Hype Arena Shoutcaster',
      summary: 'Rapid breath recovery, high-voltage hype rise aur 165 WPM se fast clean diction.',
      sampleLine: 'No way usne 1 HP par triple-parry clutch kar liya—chat, is moment ko clip karo!',
    },
    faceless_hook: {
      title: 'YouTube Storyteller Hook',
      mimicTarget: 'High-Retention Doc Creator',
      summary: 'First 5 words par bright upward inflection lein, phir grounded rhythm set karein.',
      sampleLine: 'Broadcast mein gayab 3 seconds par kisi ka dhyan nahi gaya—jab tak audio team ne slow nahi kiya.',
    },
  },
  spanish: {
    midnight_trailer: {
      title: 'Bajo de Tráiler de Cine',
      mimicTarget: 'Narrador Clásico de Hollywood',
      summary: 'Baja la laringe ligeramente, sostén el aire en el pecho y marca pausas dramáticas de 0.6s.',
      sampleLine: 'En un mundo construido sobre el silencio... una frecuencia se negó a desvanecerse.',
    },
    anime_hero: {
      title: 'Héroe de Anime Triunfante',
      mimicTarget: 'Protagonista Shonen Audaz',
      summary: 'Proyección frontal en la máscara, consonantes nítidas y determinación inquebrantable.',
      sampleLine: '¡Aunque el cielo se abra sobre nosotros, jamás soltaré este escudo!',
    },
    shonen_rival: {
      title: 'Rival de Anime Japonés',
      mimicTarget: 'Rival Determinado de Shonen',
      summary: 'Proyecta la resonancia en la máscara y cierra consonantes con fuerza en el beat final.',
      sampleLine: '¡Aún no ha terminado! ¡Más allá de nuestros límites, avanza ahora mismo!',
    },
    obsidian_villain: {
      title: 'Villano Calculador Maestro',
      mimicTarget: 'Antagonista Barítono Frío y Terciopelo',
      summary: 'Habla justo por encima de un susurro con dicción precisa y pausas inquietantemente lentas.',
      sampleLine: 'Trajiste un ejército a mis puertas... y nunca preguntaste quién abrió el cerrojo.',
    },
    calm_narrator: {
      title: 'Narrador Calmo de Naturaleza',
      mimicTarget: 'Cronista Autorizado y Calmo',
      summary: 'Tono cálido de pecho medio, vocales uniformes y transiciones respiratorias suaves.',
      sampleLine: 'Bajo estos acantilados basálticos, la marea guarda un ritmo más antiguo que la memoria.',
    },
    news_anchor: {
      title: 'Presentador de Noticias Prime-Time',
      mimicTarget: 'Presentador de Noticias en Vivo',
      summary: 'Dicción nítida de estudio, inflexión descendente en titulares y cero vacilación.',
      sampleLine: 'Última hora: la telemetría orbital confirma que el relé de espacio profundo está en línea.',
    },
    bollywood_noir: {
      title: 'Doblaje Noir Hindi',
      mimicTarget: 'Detective de Crimen Sombrío',
      summary: 'Mantén la respiración baja y controlada; deja que las pausas construyan la tensión.',
      sampleLine: 'Cada lluvia en la ciudad borra pruebas... excepto esa única voz.',
    },
    hinglish_action: {
      title: 'Doblaje Urbano Hinglish',
      mimicTarget: 'Héroe de Acción Carismático',
      summary: 'Combina actitud contundente con cadencia natural y énfasis claro de pecho.',
      sampleLine: 'El plan es simple, jefe: ¡o el juego termina hoy, o escribimos la historia!',
    },
    gaming_streamer: {
      title: 'Streamer y Caster de Gaming',
      mimicTarget: 'Comentarista de Esports Energético',
      summary: 'Recuperación rápida de aire, energía contagiosa y dicción clara por encima de 165 WPM.',
      sampleLine: '¡Imposible que haya hecho el triple parry con 1 HP—chat, recorta eso ya!',
    },
    faceless_hook: {
      title: 'Gancho Narrador de YouTube',
      mimicTarget: 'Creador Documental de Alta Retención',
      summary: 'Abre con una inflexión ascendente brillante en las primeras 5 palabras y asienta el ritmo.',
      sampleLine: 'Nadie notó los tres segundos que faltaban en la transmisión—hasta que los ingenieros lo ralentizaron.',
    },
  },
  japanese: {
    midnight_trailer: {
      title: '映画予告編 重低音ボイス',
      mimicTarget: 'ハリウッド映画予告ナレーター',
      summary: '喉仏をわずかに下げ、胸腔の響きを保持しながら0.6秒のドラマチックな間合いを取ります。',
      sampleLine: '沈黙の上に築かれた世界で…たった一つの周波数が消えることを拒んだ。',
    },
    anime_hero: {
      title: 'アニメ主人公 突破ボイス',
      mimicTarget: '不屈の少年アニメ主人公',
      summary: '明るい鼻腔・マスク共鳴を前に飛ばし、明瞭な子音と揺るぎない覚悟を乗せて発声します。',
      sampleLine: 'たとえ頭上の空が引き裂かれようとも、この盾を決して下ろしはしない！',
    },
    shonen_rival: {
      title: '日本語アニメ ライバル',
      mimicTarget: '孤高の決意を秘めたライバル',
      summary: '顔面マスク共鳴を前方に響かせ、語尾の子音を拍に合わせて鋭く止めます。',
      sampleLine: 'まだ終わりじゃない！限界の先へ、今ここで踏み込むんだ！',
    },
    obsidian_villain: {
      title: '冷徹な黒幕・支配者',
      mimicTarget: '低音ヴェルヴェット・アンタゴニスト',
      summary: '囁き声の少し上の音量で、剃刀のように研ぎ澄まされた発音と不気味な長めの間合いを用います。',
      sampleLine: '我が城門に軍勢を率いてきたな…扉を誰が解き放ったかも問わぬままに。',
    },
    calm_narrator: {
      title: '自然ドキュメンタリー ナレーター',
      mimicTarget: '威厳ある静謐なナレーター',
      summary: '温かみのある中胸声と均一な母音の伸び、穏やかな息遣いで神秘を描写します。',
      sampleLine: 'そびえ立つ玄武岩の崖の下、潮の満ち引きは記憶よりも古いリズムを刻み続ける。',
    },
    news_anchor: {
      title: 'プライムタイム ニュースキャスター',
      mimicTarget: '生放送報道デスクアナウンサー',
      summary: '明瞭なスタジオ発音、ヘッドラインでの抑制された下降調、迷いのない即応リズム。',
      sampleLine: '今夜の速報です。深宇宙軌道通信リレーが先ほどオンラインになったことが確認されました。',
    },
    bollywood_noir: {
      title: 'ヒンディー・ノワール吹き替え',
      mimicTarget: '憂いを帯びた刑事キャラクター',
      summary: '息を低く制御し、節の間の沈黙で心理的緊張感を高めます。',
      sampleLine: '街の雨はあらゆる証拠を洗い流す…ただ一つの声を除いて。',
    },
    hinglish_action: {
      title: 'ヒングリッシュ アクション吹き替え',
      mimicTarget: 'カリスマ派手めアクションヒーロー',
      summary: '力強い抑揚と自然なリズムをブレンドし、胸の共鳴をアタックに乗せます。',
      sampleLine: '作戦は単純だボス—ゲームが今日終わるか、俺たちが歴史を刻むかだ！',
    },
    gaming_streamer: {
      title: 'ゲーム配信者＆キャスター',
      mimicTarget: 'ハイプ系eスポーツ実況者',
      summary: '素早い息継ぎ、観客を巻き込む高揚感、165 WPM以上での超クリアな発音。',
      sampleLine: '残りHP 1でトリプルパリィを決めるなんてありえない—チャット、今すぐクリップして！',
    },
    faceless_hook: {
      title: 'YouTube ドキュメンタリーフック',
      mimicTarget: '視聴維持率クリエイター',
      summary: '冒頭5語を明るい上昇調で引きつけ、その後どっしりとした語りに着地させます。',
      sampleLine: '放送から消えた3秒間に誰も気づかなかった—音響エンジニアが速度を落とすまでは。',
    },
  },
  russian: {
    midnight_trailer: {
      title: 'Бас Кинотрейлера',
      mimicTarget: 'Классический голливудский диктор',
      summary: 'Опустите гортань, удерживайте опору на грудном звуке и держите паузы по 0.6 секунды.',
      sampleLine: 'В мире, построенном на тишине... одна частота отказалась угасать.',
    },
    anime_hero: {
      title: 'Прорыв Аниме-Героя',
      mimicTarget: 'Бесстрашный сёнен-протагонист',
      summary: 'Яркая головная маска, четкая атака согласных и несокрушимый волевой подъем.',
      sampleLine: 'Даже если небо расколется над нами, я никогда не опущу этот щит!',
    },
    shonen_rival: {
      title: 'Японский Аниме-Соперник',
      mimicTarget: 'Решительный соперник героя',
      summary: 'Направляйте звук в маску и четко фиксируйте согласные на финальной доле.',
      sampleLine: 'Это еще не конец! За пределы возможного — сделай шаг прямо сейчас!',
    },
    obsidian_villain: {
      title: 'Расчетливый Главный Злодей',
      mimicTarget: 'Холодный бархатный баритон-антагонист',
      summary: 'Говорите чуть выше шепота с бритвенно-точной дикцией и леденящими медленными паузами.',
      sampleLine: 'Ты привел армию к моим воротам... и даже не спросил, кто отпер тебе замок.',
    },
    calm_narrator: {
      title: 'Спокойный Нарратор Природы',
      mimicTarget: 'Уверенный и глубокий документалист',
      summary: 'Теплый грудной тембр, ровные гласные, мягкие переходы дыхания и благоговение.',
      sampleLine: 'Под этими базальтовыми утесами прилив хранит ритм, древнее самой памяти.',
    },
    news_anchor: {
      title: 'Диктор Вечерних Новостей',
      mimicTarget: 'Ведущий прямого эфира новостей',
      summary: 'Четкая студийная дикция, уверенный спад интонации на заголовках и ноль запинок.',
      sampleLine: 'Срочные новости: орбитальная телеметрия подтверждает включение ретранслятора глубокого космоса.',
    },
    bollywood_noir: {
      title: 'Хинди Нуар Дубляж',
      mimicTarget: 'Мрачный хинди-детектив по расследованиям',
      summary: 'Держите дыхание глубоко внизу; пусть паузы несут напряжение между фразами.',
      sampleLine: 'Каждый дождь в этом городе смывает улики... кроме одного единственного голоса.',
    },
    hinglish_action: {
      title: 'Хинглиш Экшен Дубляж',
      mimicTarget: 'Харизматичный герой экшена',
      summary: 'Сочетайте хлесткую подачу хинди с непринужденным ритмом хинглиша и грудным акцентом.',
      sampleLine: 'План прост, босс: либо игра закончится сегодня, либо мы напишем историю!',
    },
    gaming_streamer: {
      title: 'Гейминг-Стример и Кастер',
      mimicTarget: 'Хайповый комментатор киберспорта',
      summary: 'Быстрый добор дыхания, зажигательный драйв и кристальная дикция выше 165 слов в минуту.',
      sampleLine: 'Не может быть, он взял тройное парирование на 1 HP — чат, клипайте это прямо сейчас!',
    },
    faceless_hook: {
      title: 'Хук для YouTube-История',
      mimicTarget: 'Автор вирусных документалок',
      summary: 'Открывайте фразу восходящей интонацией на первых 5 словах, затем заземляйте ритм.',
      sampleLine: 'Никто не заметил трех пропавших секунд эфира — пока звукорежиссеры не замедлили запись.',
    },
  },
};

// Localized genre overrides for top languages
const LOCALIZED_GENRES_MAP: Record<string, Record<string, LocalizedGenreOverride>> = {
  hindi: {
    anime: {
      name: 'एनीमे और कैरेक्टर डबिंग',
      shortName: 'एनीमे डब',
      description: 'तीव्र भावनात्मक बदलाव, तीक्ष्ण व्यंजन और सटीक ADR टाइमिंग अनुशासन।',
      cueStyle: 'जोशीला एनीमे नायक, तीव्र भावनात्मक उभार, तीक्ष्ण साँस का खिंचाव',
    },
    mimicry: {
      name: 'सेलिब्रिटी / कैरेक्टर मिमिक्री और अंदाज़',
      shortName: 'मिमिक्री',
      description: 'वोकल ट्रैक्ट प्लेसमेंट, सिग्नेचर कैडेंस और विशिष्ट स्वर उतार-चढ़ाव।',
      cueStyle: 'विशिष्ट कैरेक्टर मिमिक्री, सधे हुए ठहराव और ट्रेडमार्क अंदाज़ के साथ',
    },
    trailer: {
      name: 'डीप बास / मूवी ट्रेलर वॉइस',
      shortName: 'ट्रेलर बास',
      description: 'सीने का गहरा अनुनाद, प्रभावशाली गंभीरता और सिनेमाई नाटकीय ठहराव।',
      cueStyle: 'गहरा सिनेमाई मूवी ट्रेलर बास, अधिकारपूर्ण सीने का अनुनाद, नाटकीय विराम',
    },
    youtube: {
      name: 'यूट्यूब / फेसलेस स्टोरीटेलिंग',
      shortName: 'स्टोरीटेलर',
      description: 'हुक-आधारित स्पष्टता, उत्सुकता पैदा करने वाली लय और साफ़ माइक निकटता।',
      cueStyle: 'आकर्षक यूट्यूब डॉक्यूमेंट्री कथावाचक, असरदार हुक पर ज़ोर, साफ़ लय',
    },
    commercial: {
      name: 'कमर्शियल और ऊर्जावान विज्ञापन',
      shortName: 'कमर्शियल',
      description: 'उत्साही मुखर अनुनाद, तेज़ 15s/30s समय सीमा और प्रभावशाली डिलीवरी।',
      cueStyle: 'उत्साही प्रेरक विज्ञापन वॉइस-ओवर, स्पष्ट मुस्कुराहट भरी अभिव्यक्ति',
    },
    documentary: {
      name: 'डॉक्यूमेंट्री और व्याख्याकार',
      shortName: 'डॉक्यूमेंट्री',
      description: 'सौम्य, विश्वसनीय प्रभाव, संतुलित साँस और शांत सूचनात्मक गति।',
      cueStyle: 'सौम्य स्वाभाविक डॉक्यूमेंट्री कथावाचक, शांत अधिकार, सहज प्रवाह',
    },
    audiobook: {
      name: 'ऑडियोबुक और सस्पेंस/हॉरर',
      shortName: 'सस्पेंस',
      description: 'गहरी फुसफुसाहट, कमरे की ख़ामोशी और रोंगटे खड़े करने वाला संयम।',
      cueStyle: 'गंभीर रहस्यमयी ऑडियोबुक फुसफुसाहट-बैरीटोन, तनावपूर्ण धीमे विराम',
    },
    gaming: {
      name: 'गेमिंग और ई-स्पोर्ट्स कमेंट्री',
      shortName: 'ई-स्पोर्ट्स',
      description: 'तेज़-तर्रार प्ले-बाय-प्ले कमेंट्री, गति में साँस नियंत्रण और रोमांचक उत्साह।',
      cueStyle: 'हाई-एनर्जी ई-स्पोर्ट्स कास्टर, तेज़ साफ़ डिक्शन, ज़बरदस्त रोमांचक कॉलआउट',
    },
  },
  hinglish: {
    anime: {
      name: 'Anime & Character Dubbing',
      shortName: 'Anime Dub',
      description: 'High-dynamic emotional shifts, sharp consonant bursts aur disciplined ADR timing.',
      cueStyle: 'Intense anime hero, urgent emotional rise aur sharp breath control',
    },
    mimicry: {
      name: 'Celebrity / Character Mimicry & Impressions',
      shortName: 'Mimicry',
      description: 'Vocal tract placement, signature cadence locks aur unique inflection patterns.',
      cueStyle: 'Distinctive character impression with deliberate cadence and trademark inflection',
    },
    trailer: {
      name: 'Deep Bass / Movie Trailer Voice',
      shortName: 'Trailer Bass',
      description: 'Sub-chest deep resonance, unhurried gravitas aur cinematic dramatic pauses.',
      cueStyle: 'Deep cinematic movie trailer bass, authoritative chest resonance, dramatic pauses',
    },
    youtube: {
      name: 'YouTube / Faceless Storytelling',
      shortName: 'Storyteller',
      description: 'Hook-driven conversational clarity, rhythmic curiosity loops aur crisp mic proximity.',
      cueStyle: 'Engaging documentary YouTube narrator, punchy hook emphasis, clean rhythm',
    },
    commercial: {
      name: 'Commercials & Energetic Ads',
      shortName: 'Commercial',
      description: 'Bright smile resonance, brisk 15s/30s time compression aur persuasive callout peaks.',
      cueStyle: 'Upbeat persuasive commercial voiceover, smiling articulation, crisp finish',
    },
    documentary: {
      name: 'Documentary & Explainer',
      shortName: 'Documentary',
      description: 'Warm, trustworthy authority, balanced breath support aur calm informational pacing.',
      cueStyle: 'Warm natural documentary narrator, calm authority, unhurried poise',
    },
    audiobook: {
      name: 'Audiobook & Horror/Suspense',
      shortName: 'Suspense',
      description: 'Intimate whisper-to-swell dynamics, room-tone stillness aur chilling restraint.',
      cueStyle: 'Intimate suspenseful audiobook whisper-baritone, tense slow pauses',
    },
    gaming: {
      name: 'Gaming & Esports Commentary',
      shortName: 'Esports',
      description: 'High-velocity play-by-play commentary, breath recovery under speed aur clutch hype peaks.',
      cueStyle: 'High-energy esports caster, rapid crisp diction, explosive clutch callout',
    },
  },
  spanish: {
    anime: {
      name: 'Doblaje de Anime y Personajes',
      shortName: 'Doblaje Anime',
      description: 'Cambios emocionales de alta dinámica, consonantes nítidas y sincronización ADR.',
      cueStyle: 'Protagonista de anime intenso, crescendo emocional y respiración controlada',
    },
    mimicry: {
      name: 'Imitaciones y Mimetismo de Personajes',
      shortName: 'Imitaciones',
      description: 'Colocación del tracto vocal, patrones rítmicos y firma fonética reconocible.',
      cueStyle: 'Imitación precisa con cadencia deliberada e inflexión distintiva',
    },
    trailer: {
      name: 'Voz Grave de Tráiler de Cine',
      shortName: 'Tráiler Grave',
      description: 'Resonancia sub-torácica profunda, gravedad pausada y silencios cinematográficos.',
      cueStyle: 'Bajo cinematográfico profundo de tráiler, resonancia de pecho y pausas dramáticas',
    },
    youtube: {
      name: 'Narración para YouTube y Canales',
      shortName: 'Narrador',
      description: 'Claridad conversacional basada en ganchos, cadencia rítmica y proximidad de micro.',
      cueStyle: 'Narrador de documental para YouTube, énfasis en el gancho y ritmo ágil',
    },
    commercial: {
      name: 'Comerciales y Anuncios Enérgicos',
      shortName: 'Comercial',
      description: 'Brillo en la sonrisa vocal, compresión temporal de 15s/30s y picos persuasivos.',
      cueStyle: 'Locución publicitaria alegre y persuasiva, articulación con sonrisa y remate limpio',
    },
    documentary: {
      name: 'Documental y Explicaciones',
      shortName: 'Documental',
      description: 'Autoridad cálida y confiable, soporte de respiración equilibrado y calma informativa.',
      cueStyle: 'Narrador de documental cálido, autoridad tranquila y cadencia natural',
    },
    audiobook: {
      name: 'Audiolibro y Suspenso/Terror',
      shortName: 'Suspenso',
      description: 'Dinámica íntima de susurro a crescendo, quietud de sala y tensión escalofriante.',
      cueStyle: 'Barítono íntimo de suspenso, susurro controlado y pausas tensas',
    },
    gaming: {
      name: 'Comentarista de Gaming y Esports',
      shortName: 'Esports',
      description: 'Proyección rápida jugada a jugada, recuperación de aire a velocidad y hype total.',
      cueStyle: 'Caster de esports enérgico, dicción rápida y limpia y llamada explosiva',
    },
  },
  japanese: {
    anime: {
      name: 'アニメ＆キャラクター吹き替え',
      shortName: 'アニメ吹替',
      description: '高ダイナミックな感情表現、シャープな子音アタック、厳格なADRタイミング。',
      cueStyle: '熱血系アニメ主人公、感情の高揚、鋭い息の吸い込み',
    },
    mimicry: {
      name: '有名人・キャラクター声真似＆インプレッション',
      shortName: '声真似',
      description: '声道の配置、特徴的なリズム固定、シグネチャーの抑揚パターン。',
      cueStyle: '特徴的なキャラクターの癖、意図的な間合いと象徴的なアクセント',
    },
    trailer: {
      name: '重低音映画予告編ボイス',
      shortName: '予告低音',
      description: '胸腔下部の深い響き、ゆったりとした威厳、映画的な劇的休止符。',
      cueStyle: '映画予告編の深い重低音、威厳ある胸声共鳴、ドラマチックな間合い',
    },
    youtube: {
      name: 'YouTube・解説系ストーリーテリング',
      shortName: '語り手',
      description: 'フックを意識した会話調の明瞭さ、好奇心をそそるリズム、近接マイク感。',
      cueStyle: '引き込まれるドキュメンタリー語り、フックの強調、小気味よいテンポ',
    },
    commercial: {
      name: 'CM＆エネルギッシュな広告ナレーション',
      shortName: 'CM',
      description: '笑顔の明るい共鳴、15秒・30秒のタイム感、説得力あるハイライト。',
      cueStyle: '明るく説得力のあるCMナレーション、笑顔の明瞭な発音、歯切れよい締めくくり',
    },
    documentary: {
      name: 'ドキュメンタリー＆解説ナレーション',
      shortName: '解説',
      description: '温かく信頼感ある重厚さ、均一なブレスコントロール、落ち着いた情報伝達。',
      cueStyle: '温かみのある自然ドキュメンタリー語り、落ち着いた知性、無理のない姿勢',
    },
    audiobook: {
      name: 'オーディオブック＆ホラー・サスペンス',
      shortName: 'サスペンス',
      description: '親密な囁きから盛り上がりへのダイナミクス、静寂の余韻、緊迫した抑制。',
      cueStyle: '緊迫感あるオーディオブックの囁きバリトン、緊張を高める静かな間',
    },
    gaming: {
      name: 'ゲーム＆eスポーツ実況解説',
      shortName: 'eスポーツ',
      description: 'ハイスピードな実況投影、高速下でのブレス回復、クラッチ時の爆発的ハイプ。',
      cueStyle: 'ハイテンションなeスポーツキャスター、高速でクリアな滑舌、爆発的コール',
    },
  },
  russian: {
    anime: {
      name: 'Аниме и характерный дубляж',
      shortName: 'Аниме-дубляж',
      description: 'Высокая эмоциональная динамика, четкая атака согласных и строгий тайминг лип-синка.',
      cueStyle: 'Экспрессивный аниме-герой, резкий эмоциональный подъем, короткий вдох',
    },
    mimicry: {
      name: 'Пародии и голосовое подражание',
      shortName: 'Подражание',
      description: 'Позиция голосового тракта, фирменный ритм речи и узнаваемая интонация.',
      cueStyle: 'Узнаваемый образ персонажа, выверенный темпоритм и характерные акценты',
    },
    trailer: {
      name: 'Глубокий бас / Голос кинотрейлера',
      shortName: 'Трейлерный бас',
      description: 'Грудной бархатный резонатор, неторопливая весомость и драматические кино-паузы.',
      cueStyle: 'Глубокий трейлерный бас, авторитетная грудная опора, кинематографичные паузы',
    },
    youtube: {
      name: 'YouTube и закадровый сторителлинг',
      shortName: 'Сторителлинг',
      description: 'Удерживающие внимание хуки, любопытство в интонациях и чистая близость к микрофону.',
      cueStyle: 'Увлекательный YouTube-нарратор, акцент на открывающем хуке, четкий ритм',
    },
    commercial: {
      name: 'Реклама и энергичные промо',
      shortName: 'Реклама',
      description: 'Улыбка в голосе, плотный хронометраж 15/30 секунд и убедительная подача.',
      cueStyle: 'Бодрый рекламный голос, улыбающаяся дикция, эффектная концовка',
    },
    documentary: {
      name: 'Документалистика и эксплейнеры',
      shortName: 'Документалка',
      description: 'Теплый авторитетный тембр, ровное дыхание и спокойная познавательная подача.',
      cueStyle: 'Спокойный документальный рассказчик, глубокая уверенность, свободная подача',
    },
    audiobook: {
      name: 'Аудиокниги и саспенс / триллеры',
      shortName: 'Саспенс',
      description: 'Интимный шепот, тишина паузы и леденящая кровь сдержанность.',
      cueStyle: 'Напряженный полушепот-баритон для аудиокниг, тревожные долгие паузы',
    },
    gaming: {
      name: 'Игровой стриминг и киберспорт',
      shortName: 'Киберспорт',
      description: 'Скоростной плей-бай-плей, дыхание на высоких скоростях и взрывной хайп.',
      cueStyle: 'Взрывной комментатор киберспорта, молниеносная дикция, кульминационный крик',
    },
  },
};

/**
 * Returns localized Archetype Presets based on the user's active UI language.
 * Ensures that card titles, mimicTargets, summaries, and sampleLines never remain in static English
 * when a supported language like Hindi, Hinglish, Spanish, Japanese, Russian, etc. is active.
 */
export function getLocalizedArchetypePresets(language: string): ArchetypePreset[] {
  const langKey = (language || 'English').trim().toLowerCase();

  // If English, return original presets
  if (langKey === 'english') {
    return ARCHETYPE_PRESETS;
  }

  const overrides = LOCALIZED_PRESETS_MAP[langKey];
  if (overrides) {
    return ARCHETYPE_PRESETS.map((p) => {
      const o = overrides[p.id];
      if (!o) return p;
      return {
        ...p,
        title: o.title,
        mimicTarget: o.mimicTarget,
        summary: o.summary,
        sampleLine: o.sampleLine,
      };
    });
  }

  // Fallback for other supported languages: if Hindi or Hinglish or similar region is related
  return ARCHETYPE_PRESETS;
}

/**
 * Returns localized Voice Genres based on the user's active UI language.
 */
export function getLocalizedVoiceGenres(language: string): VoiceGenre[] {
  const langKey = (language || 'English').trim().toLowerCase();

  if (langKey === 'english') {
    return VOICE_GENRES;
  }

  const overrides = LOCALIZED_GENRES_MAP[langKey];
  if (overrides) {
    return VOICE_GENRES.map((g) => {
      const o = overrides[g.id];
      if (!o) return g;
      return {
        ...g,
        name: o.name,
        shortName: o.shortName,
        description: o.description,
        cueStyle: o.cueStyle,
      };
    });
  }

  return VOICE_GENRES;
}

export function getLocalizedGenreById(id: string, language: string): VoiceGenre {
  const genres = getLocalizedVoiceGenres(language);
  return genres.find((g) => g.id === id) || genres[2] || VOICE_GENRES[2];
}
