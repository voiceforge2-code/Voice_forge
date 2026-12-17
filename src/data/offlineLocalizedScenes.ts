import {DEFAULT_DRILL_SCENES, type DrillScene} from './voiceCatalog';

interface LocalizedSceneOverride {
  title: string;
  genreName: string;
  sceneSummary: string;
  directorBrief: string;
  lines: Array<{
    id: string;
    speaker: string;
    text: string;
    emotionCue: string;
  }>;
}

const OFFLINE_SCENE_MAP: Record<string, Record<string, LocalizedSceneOverride>> = {
  'scene-trailer-default': {
    russian: {
      title: 'Последняя частота',
      genreName: 'Глубокий бас / Кинотрейлер',
      sceneSummary: 'Залитый дождём мегаполис замирает, когда пробуждается подземный радиомаяк.',
      directorBrief: 'Держите опору на грудном резонансе. Не торопите паузы — дайте тишине прозвучать.',
      lines: [
        {
          id: 'l1',
          speaker: 'ДИКТОР',
          text: 'Нам говорили, что сигнал мёртв... погребён под десятилетием помех.',
          emotionCue: 'Низкий грудной тембр, неторопливо',
        },
        {
          id: 'l2',
          speaker: 'ДИКТОР',
          text: 'Этой ночью каждый приёмник в городе снова слушает эфир.',
          emotionCue: 'Уверенное крещендо, чёткие согласные',
        },
        {
          id: 'l3',
          speaker: 'ДИКТОР',
          text: 'Этой зимой — услышьте правду.',
          emotionCue: 'Глубокий басовый акцент на последних словах',
        },
      ],
    },
    hindi: {
      title: 'आख़िरी फ़्रीक्वेंसी',
      genreName: 'डीप बास / मूवी ट्रेलर वॉइस',
      sceneSummary: 'बारिश में भीगा महानगर तब ठहर जाता है जब एक भूमिगत रेडियो सिग्नल जाग उठता है।',
      directorBrief: 'साँस को छाती में गहरा रखें। विराम को जल्दी न काटें—ख़ामोशी को गूँजने दें।',
      lines: [
        {
          id: 'l1',
          speaker: 'सूत्रधार',
          text: 'उन्होंने कहा था सिग्नल मर चुका है... एक दशक के शोर के नीचे दफन।',
          emotionCue: 'धीमा और गहरा वज़नदार स्वर',
        },
        {
          id: 'l2',
          speaker: 'सूत्रधार',
          text: 'आज रात, शहर का हर रिसीवर फिर से सुन रहा है।',
          emotionCue: 'संतुलित उभार और साफ़ उच्चारण',
        },
        {
          id: 'l3',
          speaker: 'सूत्रधार',
          text: 'इस सर्दी—सच सुनिए।',
          emotionCue: 'अंतिम शब्दों पर गहरी बास पकड़',
        },
      ],
    },
    hinglish: {
      title: 'The Last Frequency',
      genreName: 'Deep Bass / Movie Trailer Voice',
      sceneSummary: 'Rain-drenched metropolis wait kar rahi hai jab underground radio beacon achanak awaken hota hai.',
      directorBrief: 'Sternum mein airflow anchor karein. Ellipsis ko rush mat karein—silence ko goonjne dein.',
      lines: [
        {
          id: 'l1',
          speaker: 'NARRATOR',
          text: 'Humein bola gaya tha ki signal dead hai... 10 saal ke noise ke neeche buried.',
          emotionCue: 'Deep low-chest gravel, unhurried',
        },
        {
          id: 'l2',
          speaker: 'NARRATOR',
          text: 'Aaj raat, city ka har receiver fir se sun raha hai.',
          emotionCue: 'Controlled swell, crisp consonants',
        },
        {
          id: 'l3',
          speaker: 'NARRATOR',
          text: 'This winter—hear the truth.',
          emotionCue: 'Sub-bass drop on final words',
        },
      ],
    },
    spanish: {
      title: 'La Última Frecuencia',
      genreName: 'Voz Grave / Tráiler de Cine',
      sceneSummary: 'Una metrópolis bajo la lluvia espera mientras despierta una baliza de radio subterránea.',
      directorBrief: 'Ancla el aire en el pecho. Nunca apresures la elipsis: deja que el silencio resuene.',
      lines: [
        {
          id: 'l1',
          speaker: 'NARRADOR',
          text: 'Nos dijeron que la señal había muerto... enterrada bajo una década de estática.',
          emotionCue: 'Tono grave de pecho, sin prisa',
        },
        {
          id: 'l2',
          speaker: 'NARRADOR',
          text: 'Esta noche, cada receptor de la ciudad vuelve a escuchar.',
          emotionCue: 'Crescendo controlado, consonantes firmes',
        },
        {
          id: 'l3',
          speaker: 'NARRADOR',
          text: 'Este invierno—escucha la verdad.',
          emotionCue: 'Caída subgrave en las dos últimas palabras',
        },
      ],
    },
    japanese: {
      title: '最後の周波数',
      genreName: '重低音 / 映画予告編ボイス',
      sceneSummary: '雨に濡れた巨大都市で、地下の無線ビーコンが静かに目を覚ます。',
      directorBrief: '胸の響きを保ち、無音の「間」を恐れず重厚に語りかけてください。',
      lines: [
        {
          id: 'l1',
          speaker: 'ナレーター',
          text: '信号は死んだと誰もが言った…十年のノイズの底に埋もれたまま。',
          emotionCue: '低い胸声、落ち着いた間合い',
        },
        {
          id: 'l2',
          speaker: 'ナレーター',
          text: '今夜、街中のすべての受信機が再び耳を澄ます。',
          emotionCue: '抑えた高揚感、明瞭な子音',
        },
        {
          id: 'l3',
          speaker: 'ナレーター',
          text: 'この冬——真実を聴け。',
          emotionCue: '最後の言葉で重低音を落とす',
        },
      ],
    },
    korean: {
      title: '마지막 주파수',
      genreName: '중저음 / 영화 예고편 보이스',
      sceneSummary: '비에 젖은 거대 도시 속에서 지하 라디오 신호가 깨어난다.',
      directorBrief: '가슴 울림에 호흡을 고정하고, 침묵의 여운을 서두르지 마세요.',
      lines: [
        {
          id: 'l1',
          speaker: '내레이터',
          text: '모두가 신호는 끊겼다고 말했다... 10년의 잡음 아래 묻혔다고.',
          emotionCue: '낮고 묵직한 흉성',
        },
        {
          id: 'l2',
          speaker: '내레이터',
          text: '오늘 밤, 도시의 모든 수신기가 다시 귀를 기울인다.',
          emotionCue: '절제된 고조, 또렷한 발음',
        },
        {
          id: 'l3',
          speaker: '내레이터',
          text: '올겨울—진실을 들어라.',
          emotionCue: '마지막 단어에 깊은 저음',
        },
      ],
    },
    french: {
      title: 'La Dernière Fréquence',
      genreName: 'Basse Profonde / Bande-Annonce',
      sceneSummary: 'Une métropole sous la pluie retient son souffle alors qu’une balise souterraine se réveille.',
      directorBrief: 'Ancrez le souffle dans la poitrine. Ne précipitez jamais les silences.',
      lines: [
        {
          id: 'l1',
          speaker: 'NARRATEUR',
          text: 'On nous disait le signal éteint... enfoui sous dix ans de parasites.',
          emotionCue: 'Grave maîtrisé, posé',
        },
        {
          id: 'l2',
          speaker: 'NARRATEUR',
          text: 'Ce soir, chaque récepteur de la ville écoute à nouveau.',
          emotionCue: 'Montée contenue, consonnes nettes',
        },
        {
          id: 'l3',
          speaker: 'NARRATEUR',
          text: 'Cet hiver — écoutez la vérité.',
          emotionCue: 'Descente grave sur la chute',
        },
      ],
    },
    german: {
      title: 'Die letzte Frequenz',
      genreName: 'Tiefer Bass / Kinotrailer-Stimme',
      sceneSummary: 'Eine verregnete Metropole wartet, als ein unterirdisches Funksignal erwacht.',
      directorBrief: 'Halten Sie die Brustresonanz ruhig. Lassen Sie jede Pause nachklingen.',
      lines: [
        {
          id: 'l1',
          speaker: 'ERZÄHLER',
          text: 'Sie sagten, das Signal sei tot... begraben unter einem Jahrzehnt aus Rauschen.',
          emotionCue: 'Tiefe Bruststimme, ruhig',
        },
        {
          id: 'l2',
          speaker: 'ERZÄHLER',
          text: 'Heute Nacht empfängt jedes Gerät der Stadt wieder.',
          emotionCue: 'Kontrollierte Steigerung',
        },
        {
          id: 'l3',
          speaker: 'ERZÄHLER',
          text: 'Diesen Winter – höre die Wahrheit.',
          emotionCue: 'Tiefer Bassdruck am Schluss',
        },
      ],
    },
    arabic: {
      title: 'التردد الأخير',
      genreName: 'صوت رخيم عميق / إعلان سينمائي',
      sceneSummary: 'مدينة غارقة في المطر تنتظر لحظة انبعاث إشارة راديو سرية من تحت الأرض.',
      directorBrief: 'ثبّت النفس في الصدر ولا تتعجل الصمت بين الجمل.',
      lines: [
        {
          id: 'l1',
          speaker: 'الراوي',
          text: 'أخبرونا أن الإشارة قد ماتت... مدفونة تحت عقد كامل من التشويش.',
          emotionCue: 'نبرة صدرية عميقة وهادئة',
        },
        {
          id: 'l2',
          speaker: 'الراوي',
          text: 'الليلة، كل جهاز استقبال في المدينة يصغي من جديد.',
          emotionCue: 'تصاعد متزن ومخارج حروف واضحة',
        },
        {
          id: 'l3',
          speaker: 'الراوي',
          text: 'هذا الشتاء — اسمع الحقيقة.',
          emotionCue: 'هبوط صوتي عميق في الختام',
        },
      ],
    },
    portuguese: {
      title: 'A Última Frequência',
      genreName: 'Grave Profundo / Voz de Trailer',
      sceneSummary: 'Uma metrópole sob a chuva aguarda enquanto um farol de rádio subterrâneo desperta.',
      directorBrief: 'Sustente o ar no peito e deixe o silêncio das pausas ganhar peso.',
      lines: [
        {
          id: 'l1',
          speaker: 'NARRADOR',
          text: 'Disseram que o sinal estava morto... enterrado sob uma década de estática.',
          emotionCue: 'Grave de peito, sem pressa',
        },
        {
          id: 'l2',
          speaker: 'NARRADOR',
          text: 'Esta noite, cada receptor da cidade está ouvindo outra vez.',
          emotionCue: 'Crescente firme, dicção limpa',
        },
        {
          id: 'l3',
          speaker: 'NARRADOR',
          text: 'Neste inverno — ouça a verdade.',
          emotionCue: 'Queda grave nas palavras finais',
        },
      ],
    },
    'mandarin chinese': {
      title: '最后的频率',
      genreName: '低沉电影预告片旁白',
      sceneSummary: '暴雨笼罩的大都市正屏息等待，地底深处的无线电信号悄然苏醒。',
      directorBrief: '保持胸腔共鸣，不要急着跳过停顿，让沉默制造张力。',
      lines: [
        {
          id: 'l1',
          speaker: '旁白',
          text: '他们曾说信号已经消失……被十年的杂音彻底掩埋。',
          emotionCue: '低沉胸腔共鸣，从容不迫',
        },
        {
          id: 'l2',
          speaker: '旁白',
          text: '今晚，整座城市的接收器都在重新倾听。',
          emotionCue: '克制上扬，咬字清晰',
        },
        {
          id: 'l3',
          speaker: '旁白',
          text: '这个冬天——倾听真相。',
          emotionCue: '结尾沉稳落音',
        },
      ],
    },
    gujarati: {
      title: 'અંતિમ ફ્રીક્વન્સી',
      genreName: 'ડીપ બાસ / મૂવી ટ્રેલર વૉઇસ',
      sceneSummary: 'વરસાદમાં ભીંજાયેલું મહાનગર ત્યારે થંભી જાય છે જ્યારે ભૂગર્ભ રેડિયો સિગ્નલ જાગી ઊઠે છે.',
      directorBrief: 'શ્વાસને છાતીમાં ઊંડો રાખો. વિરામને ઉતાવળથી કાપશો નહીં—મૌનને ગુંજવા દો.',
      lines: [
        {
          id: 'l1',
          speaker: 'સૂત્રધાર',
          text: 'તેમણે કહ્યું હતું કે સિગ્નલ મરી ગયો છે... એક દાયકાના શોર નીચે દફન.',
          emotionCue: 'ઊંડો અને ધીમો ગંભીર સ્વર',
        },
        {
          id: 'l2',
          speaker: 'સૂત્રધાર',
          text: 'આજ રાત્રે, શહેરનું દરેક રિસીવર ફરીથી સાંભળી રહ્યું છે.',
          emotionCue: 'નિયંત્રિત ઉછાળો અને સ્પષ્ટ ઉચ્ચાર',
        },
        {
          id: 'l3',
          speaker: 'સૂત્રધાર',
          text: 'આ શિયાળે—સત્ય સાંભળો.',
          emotionCue: 'અંતિમ શબ્દો પર ઊંડો બાસ',
        },
      ],
    },
    tamil: {
      title: 'கடைசி அலைவரிசை',
      genreName: 'ஆழமான பாஸ் / திரைப்பட டிரெய்லர் குரல்',
      sceneSummary: 'மழையில் நனைந்த பெருநகரம் ஒரு நிலத்தடி ரேடியோ சிக்னல் விழித்தெழும்போது உறைகிறது.',
      directorBrief: 'மூச்சை மார்பில் ஆழமாக நிலைநிறுத்துங்கள். இடைவெளிகளை அவசரப்படாமல் அமைதியாகப் பேசுங்கள்.',
      lines: [
        {
          id: 'l1',
          speaker: 'கதைசொல்லி',
          text: 'சிக்னல் அழிந்துவிட்டது என்றார்கள்... பத்தாண்டு கால இரைச்சலுக்கு அடியில் புதைந்துவிட்டது என்று.',
          emotionCue: 'ஆழமான மார்புக் குரல், நிதானம்',
        },
        {
          id: 'l2',
          speaker: 'கதைசொல்லி',
          text: 'இன்றிரவு, நகரத்தின் ஒவ்வொரு ரிசீவரும் மீண்டும் கேட்கத் தொடங்கியுள்ளது.',
          emotionCue: 'கட்டுப்படுத்தப்பட்ட எழுச்சி',
        },
        {
          id: 'l3',
          speaker: 'கதைசொல்லி',
          text: 'இந்த குளிர்காலத்தில்—உண்மையைக் கேளுங்கள்.',
          emotionCue: 'இறுதிச் சொற்களில் அழுத்தமான பாஸ்',
        },
      ],
    },
    telugu: {
      title: 'చివరి ఫ్రీక్వెన్సీ',
      genreName: 'డీప్ బాస్ / మూవీ ట్రైలర్ వాయిస్',
      sceneSummary: 'భూగర్భ రేడియో సిగ్నల్ మేల్కొన్నప్పుడు వర్షంలో తడిసిన మహానగరం ఒక్కసారిగా ఆగిపోతుంది.',
      directorBrief: 'శ్వాసను ఛాతీలో లోతుగా ఉంచండి. విరామాలను త్వరగా దాటకండి—నిశ్శబ్దాన్ని వినిపించండి.',
      lines: [
        {
          id: 'l1',
          speaker: 'వ్యాఖ్యాత',
          text: 'ఆ సిగ్నల్ చనిపోయిందన్నారు... దశాబ్దపు నిశ్శబ్దం కింద సమాధి అయ్యిందని.',
          emotionCue: 'లోతైన గంభీరమైన స్వరం',
        },
        {
          id: 'l2',
          speaker: 'వ్యాఖ్యాత',
          text: 'ఈ రాత్రి, నగరంలోని ప్రతి రిసీవర్ మళ్లీ వింటోంది.',
          emotionCue: 'నియంత్రిత ఉత్సాహం, స్పష్టమైన ఉచ్చారణ',
        },
        {
          id: 'l3',
          speaker: 'వ్యాఖ్యాత',
          text: 'ఈ శీతాకాలం—నిజాన్ని వినండి.',
          emotionCue: 'చివరి పదాలపై లోతైన బాస్',
        },
      ],
    },
    bengali: {
      title: 'শেষ ফ্রিকোয়েন্সি',
      genreName: 'ডিপ বাস / মুভি ট্রেলার ভয়েস',
      sceneSummary: 'বৃষ্টিভেজা মহানগরী থমকে দাঁড়ায় যখন মাটির নিচের এক রেডিও সিগন্যাল জেগে ওঠে।',
      directorBrief: 'শ্বাস বুকের গভীরে ধরে রাখুন। বিরতিগুলো তাড়াহুড়ো করবেন না—নীরবতাকে কথা বলতে দিন।',
      lines: [
        {
          id: 'l1',
          speaker: 'কথক',
          text: 'তারা বলেছিল সিগন্যাল মরে গেছে... এক দশকের কোলাহলের নিচে চাপা পড়েছে।',
          emotionCue: 'গভীর ও ধীর কণ্ঠস্বর',
        },
        {
          id: 'l2',
          speaker: 'কথক',
          text: 'আজ রাতে শহরের প্রতিটি রিসিভার আবার শুনতে শুরু করেছে।',
          emotionCue: 'সংযত উত্তেজনা, স্পষ্ট উচ্চারণ',
        },
        {
          id: 'l3',
          speaker: 'কথক',
          text: 'এই শীতে—সত্যটা শুনুন।',
          emotionCue: 'শেষ শব্দে গভীর বাস',
        },
      ],
    },
    marathi: {
      title: 'शेवटची फ्रिक्वेन्सी',
      genreName: 'डीप बास / मूव्ही ट्रेलर व्हॉइस',
      sceneSummary: 'पावसात भिजलेले महानगर थबकते जेव्हा जमिनीखालचा रेडिओ सिग्नल जागा होतो.',
      directorBrief: 'श्वास छातीत खोलवर स्थिर ठेवा. विराम घाईघाईत संपवू नका—शांतता जाणवू द्या.',
      lines: [
        {
          id: 'l1',
          speaker: 'निवेदक',
          text: 'ते म्हणाले सिग्नल संपला आहे... एका दशकाच्या गोंगाटाखाली गाडला गेला आहे.',
          emotionCue: 'खोल आणि संथ गंभीर आवाज',
        },
        {
          id: 'l2',
          speaker: 'निवेदक',
          text: 'आज रात्री, शहरातील प्रत्येक रिसीव्हर पुन्हा ऐकत आहे.',
          emotionCue: 'नियंत्रित चढ-उतार, स्पष्ट उच्चार',
        },
        {
          id: 'l3',
          speaker: 'निवेदक',
          text: 'या हिवाळ्यात—सत्य ऐका.',
          emotionCue: 'शेवटच्या शब्दांवर खोल बास',
        },
      ],
    },
    punjabi: {
      title: 'ਆਖਰੀ ਫ੍ਰੀਕੁਐਂਸੀ',
      genreName: 'ਡੀਪ ਬਾਸ / ਮੂਵੀ ਟ੍ਰੇਲਰ ਵੌਇਸ',
      sceneSummary: 'ਮੀਂਹ ਨਾਲ ਭਿੱਜਿਆ ਸ਼ਹਿਰ ਉਸ ਵੇਲੇ ਰੁਕ ਜਾਂਦਾ ਹੈ ਜਦੋਂ ਜ਼ਮੀਨ ਹੇਠਲਾ ਰੇਡੀਓ ਸਿਗਨਲ ਜਾਗਦਾ ਹੈ।',
      directorBrief: 'ਸਾਹ ਨੂੰ ਛਾਤੀ ਵਿੱਚ ਡੂੰਘਾ ਰੱਖੋ। ਵਿਰਾਮ ਨੂੰ ਕਾਹਲੀ ਨਾਲ ਨਾ ਕੱਟੋ।',
      lines: [
        {
          id: 'l1',
          speaker: 'ਕਥਾਕਾਰ',
          text: 'ਉਨ੍ਹਾਂ ਨੇ ਕਿਹਾ ਸੀ ਸਿਗਨਲ ਮਰ ਚੁੱਕਾ ਹੈ... ਦਸ ਸਾਲਾਂ ਦੇ ਸ਼ੋਰ ਹੇਠ ਦੱਬਿਆ ਹੋਇਆ।',
          emotionCue: 'ਭਾਰੀ ਅਤੇ ਧੀਮੀ ਆਵਾਜ਼',
        },
        {
          id: 'l2',
          speaker: 'ਕਥਾਕਾਰ',
          text: 'ਅੱਜ ਰਾਤ, ਸ਼ਹਿਰ ਦਾ ਹਰ ਰਸੀਵਰ ਫਿਰ ਸੁਣ ਰਿਹਾ ਹੈ।',
          emotionCue: 'ਸੰਤੁਲਿਤ ਉਭਾਰ, ਸਾਫ਼ ਉਚਾਰਣ',
        },
        {
          id: 'l3',
          speaker: 'ਕਥਾਕਾਰ',
          text: 'ਇਸ ਸਰਦੀ—ਸੱਚ ਸੁਣੋ।',
          emotionCue: 'ਆਖਰੀ ਸ਼ਬਦਾਂ ਤੇ ਡੂੰਘਾ ਬਾਸ',
        },
      ],
    },
    urdu: {
      title: 'آخری فریکوئنسی',
      genreName: 'گہری باس / مووی ٹریلر آواز',
      sceneSummary: 'بارش میں بھیگا شہر اُس لمحے تھم جاتا ہے جب زیرِ زمین ریڈیو سگنل بیدار ہوتا ہے۔',
      directorBrief: 'سانس کو سینے میں گہرا رکھیں اور وقفوں میں جلدی نہ کریں۔',
      lines: [
        {
          id: 'l1',
          speaker: 'راوی',
          text: 'انھوں نے کہا تھا سگنل مر چکا ہے... ایک دہائی کے شور کے نیچے دفن۔',
          emotionCue: 'گہرا اور پُرسکون لہجہ',
        },
        {
          id: 'l2',
          speaker: 'راوی',
          text: 'آج رات، شہر کا ہر رسیور دوبارہ سن رہا ہے۔',
          emotionCue: 'متوازن ابھار اور واضح تلفظ',
        },
        {
          id: 'l3',
          speaker: 'راوی',
          text: 'اس سردی میں—سچ سنیے۔',
          emotionCue: 'آخری الفاظ پر گہرا باس',
        },
      ],
    },
  },
  'scene-anime-default': {
    russian: {
      title: 'Вершина Изумрудной Бури',
      genreName: 'Аниме и озвучка персонажей',
      sceneSummary: 'Двое соперников стоят на ветреном краю скалы, пока над долиной сгущается гроза.',
      directorBrief: 'Возьмите резкий старт с первого вдоха, нарастите драйв ко второй фразе и ударьте в финале.',
      lines: [
        {
          id: 'a1',
          speaker: 'РЕН',
          text: 'Ты правда решил, что этого барьера хватит, чтобы меня остановить?!',
          emotionCue: 'Резкий вызов, яркая атака',
        },
        {
          id: 'a2',
          speaker: 'РЕН',
          text: 'Каждый шрам на этом клинке — клятва, которую я не посмею нарушить!',
          emotionCue: 'Нарастающий напор, плотный выдох',
        },
        {
          id: 'a3',
          speaker: 'РЕН',
          text: 'Смотри же — я прорвусь насквозь!',
          emotionCue: 'Взрывная кульминация',
        },
      ],
    },
    hindi: {
      title: 'नीलम तूफ़ान का शिखर',
      genreName: 'एनीमे और कैरेक्टर डबिंग',
      sceneSummary: 'तेज़ हवाओं वाली चट्टान के किनारे दो प्रतिद्वंद्वी खड़े हैं और घाटी में बिजली गरज रही है।',
      directorBrief: 'पहली लाइन से ऊर्जा ऊपर रखें, दूसरी में गति बढ़ाएँ और तीसरी पर विस्फोटक अंत दें।',
      lines: [
        {
          id: 'a1',
          speaker: 'रेन',
          text: 'क्या तुम्हें सच में लगा कि यह दीवार मुझे रोक पाएगी?!',
          emotionCue: 'तीखी चुनौती, तेज़ प्रहार',
        },
        {
          id: 'a2',
          speaker: 'रेन',
          text: 'इस तलवार का हर निशान मेरा वो वादा है जिसे मैं कभी नहीं तोड़ूँगा!',
          emotionCue: 'बढ़ता जोश, साँस पर नियंत्रण',
        },
        {
          id: 'a3',
          speaker: 'रेन',
          text: 'अब देखो—मैं इसे चीर कर आगे बढ़ रहा हूँ!',
          emotionCue: 'चरम ऊर्जा और गर्जना',
        },
      ],
    },
    hinglish: {
      title: 'Emerald Storm Summit',
      genreName: 'Anime & Character Dubbing',
      sceneSummary: 'Do rivals windswept cliff edge par khade hain jab valley ke upar thunder gather ho raha hai.',
      directorBrief: 'Opening breath hit karein, energy ko upward drive karein aur final line par snap karein.',
      lines: [
        {
          id: 'a1',
          speaker: 'REN',
          text: 'Tumhe sach mein laga ki ye barrier mujhe rok sakta hai?!',
          emotionCue: 'Sharp challenge, forward mask resonance',
        },
        {
          id: 'a2',
          speaker: 'REN',
          text: 'Iss blade ka har scar ek promise hai jo maine break nahi kiya!',
          emotionCue: 'Rising intensity, tight breath control',
        },
        {
          id: 'a3',
          speaker: 'REN',
          text: 'Ab dekho—main straight through break kar raha hoon!',
          emotionCue: 'Explosive clutch climax',
        },
      ],
    },
    spanish: {
      title: 'La Cumbre de la Tormenta Esmeralda',
      genreName: 'Doblaje de Anime y Personajes',
      sceneSummary: 'Dos rivales se enfrentan al borde del acantilado mientras los truenos cubren el valle.',
      directorBrief: 'Golpea desde la primera respiración, eleva la intensidad en la línea 2 y remata en la 3.',
      lines: [
        {
          id: 'a1',
          speaker: 'REN',
          text: '¿De verdad creíste que esa barrera bastaría para detenerme?!',
          emotionCue: 'Desafío agudo, proyección frontal',
        },
        {
          id: 'a2',
          speaker: 'REN',
          text: '¡Cada cicatriz en esta hoja es una promesa que me negué a romper!',
          emotionCue: 'Intensidad ascendente',
        },
        {
          id: 'a3',
          speaker: 'REN',
          text: '¡Ahora mira cómo la atravieso por completo!',
          emotionCue: 'Clímax explosivo',
        },
      ],
    },
    japanese: {
      title: '翠嵐の頂',
      genreName: 'アニメ＆キャラクターアフレコ',
      sceneSummary: '谷に雷鳴が轟く中、風の吹き荒れる崖縁で二人のライバルが対峙する。',
      directorBrief: '最初の一息から鋭く入り、2行目で熱量を上げ、3行目で一気に決め切ってください。',
      lines: [
        {
          id: 'a1',
          speaker: 'レン',
          text: '本気で、その程度の結界で俺を止められると思ったのか？！',
          emotionCue: '鋭い挑発、前向きの張り',
        },
        {
          id: 'a2',
          speaker: 'レン',
          text: 'この刃に刻まれた傷の一つひとつが、俺の折れない誓いなんだ！',
          emotionCue: '高まる激情、息のコントロール',
        },
        {
          id: 'a3',
          speaker: 'レン',
          text: '見ていろ——今ここで突き破ってやる！',
          emotionCue: '全力のクライマックス',
        },
      ],
    },
    gujarati: {
      title: 'નીલમ વાવાઝોડાનું શિખર',
      genreName: 'એનિમે અને કેરેક્ટર ડબિંગ',
      sceneSummary: 'પવન ફૂંકાતી ટેકરીની ધાર પર બે હરીફો ઊભા છે અને ખીણમાં વીજળી ગરજી રહી છે.',
      directorBrief: 'પહેલા શ્વાસથી જ ઊર્જા ઊંચી રાખો, બીજી લાઇનમાં જોશ વધારો અને ત્રીજી લાઇન પર દમદાર અંત આપો.',
      lines: [
        {
          id: 'a1',
          speaker: 'રેન',
          text: 'શું તને ખરેખર લાગ્યું કે આ દીવાલ મને રોકી શકશે?!',
          emotionCue: 'તીક્ષ્ણ પડકાર, ઝડપી પ્રહાર',
        },
        {
          id: 'a2',
          speaker: 'રેન',
          text: 'આ તલવાર પરનો દરેક ઘા મારું એ વચન છે જે હું ક્યારેય નહીં તોડું!',
          emotionCue: 'વધતો જોશ, શ્વાસ પર કાબૂ',
        },
        {
          id: 'a3',
          speaker: 'રેન',
          text: 'હવે જો—હું આને ચીરીને આગળ વધી રહ્યો છું!',
          emotionCue: 'ચરમ ઊર્જા અને ગર્જના',
        },
      ],
    },
    tamil: {
      title: 'மரகதப் புயலின் சிகரம்',
      genreName: 'அனிமே & கதாபாத்திர டப்பிங்',
      sceneSummary: 'பள்ளத்தாக்கில் இடி முழங்கும் வேளையில் காற்று வீசும் பாறை விளிம்பில் இரு போட்டியாளர்கள் நிற்கிறார்கள்.',
      directorBrief: 'முதல் மூச்சிலிருந்தே கூர்மையாகத் தொடங்கி, இரண்டாவது வரியில் வேகத்தைக் கூட்டி, மூன்றாவது வரியில் வெடிக்கவும்.',
      lines: [
        {
          id: 'a1',
          speaker: 'ரென்',
          text: 'இந்தத் தடையால் என்னைத் தடுத்து நிறுத்த முடியும் என்று உண்மையிலேயே நினைத்தாயா?!',
          emotionCue: 'கூர்மையான சவால்',
        },
        {
          id: 'a2',
          speaker: 'ரென்',
          text: 'இந்த வாளில் உள்ள ஒவ்வொரு தழும்பும் நான் மீற மறுத்த சத்தியம்!',
          emotionCue: 'உயரும் ஆவேசம்',
        },
        {
          id: 'a3',
          speaker: 'ரென்',
          text: 'இதோ பார்—நான் இதைப் பிளந்து கொண்டு முன்னேறுகிறேன்!',
          emotionCue: 'உச்சக்கட்ட முழக்கம்',
        },
      ],
    },
    telugu: {
      title: 'మరకత తుఫాను శిఖరం',
      genreName: 'యానిమే & క్యారెక్టర్ డబ్బింగ్',
      sceneSummary: 'లోయలో ఉరుములు గర్జిస్తుండగా గాలి వీచే కొండ అంచున ఇద్దరు ప్రత్యర్థులు నిలబడి ఉన్నారు.',
      directorBrief: 'మొదటి శ్వాస నుండే శక్తిని పెంచి, రెండో లైన్‌లో ఉధృతిని పెంచి, మూడో లైన్‌లో బలంగా ముగించండి.',
      lines: [
        {
          id: 'a1',
          speaker: 'రెన్',
          text: 'ఆ అడ్డుగోడ నన్ను ఆపగలదని నిజంగా అనుకున్నావా?!',
          emotionCue: 'పదునైన సవాల్',
        },
        {
          id: 'a2',
          speaker: 'రెన్',
          text: 'ఈ కత్తిపై ఉన్న ప్రతి గాయం నేను ఎప్పటికీ మరువని ప్రమాణం!',
          emotionCue: 'పెరుగుతున్న ఉద్రేకం',
        },
        {
          id: 'a3',
          speaker: 'రెన్',
          text: 'ఇప్పుడు చూడు—దీన్ని చీల్చుకుని ముందుకు వెళ్తున్నాను!',
          emotionCue: 'పరాకాష్ఠ గర్జన',
        },
      ],
    },
    bengali: {
      title: 'মরকত ঝড়ের শিখর',
      genreName: 'অ্যানিমে ও ক্যারেক্টার ডাবিং',
      sceneSummary: 'উপত্যকায় বজ্রগর্জনের মাঝে ঝড়ো পাহাড়ের কিনারায় দুই প্রতিদ্বন্দ্বী মুখোমুখি দাঁড়িয়ে আছে।',
      directorBrief: 'প্রথম শ্বাস থেকেই তীক্ষ্ণ আক্রমণ ধরুন, দ্বিতীয় লাইনে তেজ বাড়ান এবং শেষ লাইনে জোরালো সমাপ্তি দিন।',
      lines: [
        {
          id: 'a1',
          speaker: 'রেন',
          text: 'তুমি কি সত্যিই ভেবেছিলে ওই বাঁধ আমাকে থামাতে পারবে?!',
          emotionCue: 'তীক্ষ্ণ চ্যালেঞ্জ',
        },
        {
          id: 'a2',
          speaker: 'রেন',
          text: 'এই তরবারির প্রতিটি দাগ আমার এক-একটি অটল প্রতিজ্ঞা!',
          emotionCue: 'ক্রমবর্ধমান আবেগ',
        },
        {
          id: 'a3',
          speaker: 'রেন',
          text: 'এবার দেখো—আমি সব বাধা ভেঙে এগিয়ে যাচ্ছি!',
          emotionCue: 'চরম গর্জন',
        },
      ],
    },
    marathi: {
      title: 'पाचूच्या वादळाचे शिखर',
      genreName: 'अ‍ॅनिमे आणि कॅरेक्टर डबिंग',
      sceneSummary: 'दरीवर मेघगर्जना होत असताना वेगवान वाऱ्याच्या कड्यावर दोन प्रतिस्पर्धी उभे आहेत.',
      directorBrief: 'पहिल्या श्वासापासूनच धारदार सुरुवात करा, दुसऱ्या ओळीत जोर वाढवा आणि तिसऱ्या ओळीवर जबरदस्त शेवट करा.',
      lines: [
        {
          id: 'a1',
          speaker: 'रेन',
          text: 'तुला खरंच वाटलं का ही भिंत मला थांबवू शकेल?!',
          emotionCue: 'तीक्ष्ण आव्हान',
        },
        {
          id: 'a2',
          speaker: 'रेन',
          text: 'या तलवारीवरचा प्रत्येक वार म्हणजे माझी कधीही न मोडलेली शपथ आहे!',
          emotionCue: 'वाढता जोश',
        },
        {
          id: 'a3',
          speaker: 'रेन',
          text: 'आता बघ—मी हे भेदून पुढे झेपावतोय!',
          emotionCue: 'विस्फोटक कळस',
        },
      ],
    },
    punjabi: {
      title: 'ਪੰਨੇ ਦੇ ਤੂਫ਼ਾਨ ਦੀ ਚੋਟੀ',
      genreName: 'ਐਨੀਮੇ ਅਤੇ ਕੈਰੈਕਟਰ ਡਬਿੰਗ',
      sceneSummary: 'ਘਾਟੀ ਵਿੱਚ ਬਿਜਲੀ ਗਰਜਣ ਦੌਰਾਨ ਤੇਜ਼ ਹਵਾਵਾਂ ਵਾਲੀ ਚੱਟਾਨ ਦੇ ਕਿਨਾਰੇ ਦੋ ਵਿਰੋਧੀ ਖੜ੍ਹੇ ਹਨ।',
      directorBrief: 'ਪਹਿਲੇ ਸਾਹ ਤੋਂ ਤਿੱਖੀ ਊਰਜਾ ਰੱਖੋ, ਦੂਜੀ ਲਾਈਨ ਵਿੱਚ ਜੋਸ਼ ਵਧਾਓ ਅਤੇ ਤੀਜੀ ਤੇ ਦਮਦਾਰ ਅੰਤ ਕਰੋ।',
      lines: [
        {
          id: 'a1',
          speaker: 'ਰੇਨ',
          text: 'ਕੀ ਤੈਨੂੰ ਸੱਚਮੁੱਚ ਲੱਗਿਆ ਕਿ ਇਹ ਦੀਵਾਰ ਮੈਨੂੰ ਰੋਕ ਲਵੇਗੀ?!',
          emotionCue: 'ਤਿੱਖੀ ਚੁਣੌਤੀ',
        },
        {
          id: 'a2',
          speaker: 'ਰੇਨ',
          text: 'ਇਸ ਤਲਵਾਰ ਦਾ ਹਰ ਨਿਸ਼ਾਨ ਮੇਰਾ ਉਹ ਵਾਅਦਾ ਹੈ ਜੋ ਮੈਂ ਕਦੇ ਨਹੀਂ ਤੋੜਾਂਗਾ!',
          emotionCue: 'ਵਧਦਾ ਜੋਸ਼',
        },
        {
          id: 'a3',
          speaker: 'ਰੇਨ',
          text: 'ਹੁਣ ਦੇਖ—ਮੈਂ ਇਸਨੂੰ ਚੀਰ ਕੇ ਅੱਗੇ ਵਧ ਰਿਹਾ ਹਾਂ!',
          emotionCue: 'ਸਿਖ਼ਰ ਦੀ ਗਰਜ',
        },
      ],
    },
    urdu: {
      title: 'زمرد طوفان کی چوٹی',
      genreName: 'اینیمی اور کریکٹر ڈبنگ',
      sceneSummary: 'وادی میں گرج چمک کے درمیان تیز ہوا والی چٹان کے کنارے دو حریف آمنے سامنے کھڑے ہیں۔',
      directorBrief: 'پہلی سانس سے ہی توانائی بلند رکھیں، دوسری سطر میں شدت بڑھائیں اور تیسری پر دھماکہ خیز اختتام کریں۔',
      lines: [
        {
          id: 'a1',
          speaker: 'رین',
          text: 'کیا تم نے واقعی سوچا کہ یہ رکاوٹ مجھے روک سکے گی؟!',
          emotionCue: 'تیز للکار',
        },
        {
          id: 'a2',
          speaker: 'رین',
          text: 'اس تلوار کا ہر زخم میرا وہ عہد ہے جسے میں کبھی نہیں توڑوں گا!',
          emotionCue: 'بڑھتا ہوا جوش',
        },
        {
          id: 'a3',
          speaker: 'رین',
          text: 'اب دیکھو—میں اسے چیر کر آگے بڑھ رہا ہوں!',
          emotionCue: 'عروج کی گرج',
        },
      ],
    },
    french: {
      title: 'Le Sommet de la Tempête d’Émeraude',
      genreName: 'Doublage Anime & Personnages',
      sceneSummary: 'Deux rivaux s’affrontent au bord de la falaise balayée par le vent sous l’orage.',
      directorBrief: 'Attaquez dès le premier souffle, montez en intensité sur la ligne 2 et concluez avec impact.',
      lines: [
        {
          id: 'a1',
          speaker: 'REN',
          text: 'Tu pensais vraiment que cette barrière suffirait à m’arrêter ?!',
          emotionCue: 'Défi tranchant, projection avant',
        },
        {
          id: 'a2',
          speaker: 'REN',
          text: 'Chaque entaille sur cette lame est un serment que je refuse de trahir !',
          emotionCue: 'Intensité croissante',
        },
        {
          id: 'a3',
          speaker: 'REN',
          text: 'Regarde bien — je vais tout briser sur mon passage !',
          emotionCue: 'Point culminant explosif',
        },
      ],
    },
    german: {
      title: 'Gipfel des Smaragdsturms',
      genreName: 'Anime & Charakter-Synchron',
      sceneSummary: 'Zwei Rivalen stehen an der windumtosten Klippe, während über dem Tal Donner grollt.',
      directorBrief: 'Setzen Sie ab dem ersten Atemzug scharf an, steigern Sie Zeile 2 und brechen Sie in Zeile 3 durch.',
      lines: [
        {
          id: 'a1',
          speaker: 'REN',
          text: 'Hast du wirklich geglaubt, diese Barriere könnte mich aufhalten?!',
          emotionCue: 'Scharfe Herausforderung',
        },
        {
          id: 'a2',
          speaker: 'REN',
          text: 'Jede Kerbe in dieser Klinge ist ein Schwur, den ich niemals brechen werde!',
          emotionCue: 'Steigende Entschlossenheit',
        },
        {
          id: 'a3',
          speaker: 'REN',
          text: 'Sieh genau hin – ich durchbreche sie jetzt!',
          emotionCue: 'Explosiver Höhepunkt',
        },
      ],
    },
    korean: {
      title: '에메랄드 폭풍의 정상',
      genreName: '애니메이션 & 캐릭터 더빙',
      sceneSummary: '계곡 위로 천둥이 몰아치는 가운데 바람 부는 절벽 끝에 두 라이벌이 마주 선다.',
      directorBrief: '첫 호흡부터 날카롭게 치고 나가고, 두 번째 줄에서 열기를 끌어올린 뒤 마지막 줄을 터뜨리세요.',
      lines: [
        {
          id: 'a1',
          speaker: '렌',
          text: '정말 그 정도 결계로 나를 막을 수 있다고 생각했나?!',
          emotionCue: '날카로운 도발',
        },
        {
          id: 'a2',
          speaker: '렌',
          text: '이 검에 새겨진 상처 하나하나가 내가 끝내 지킬 맹세다!',
          emotionCue: '고조되는 투지',
        },
        {
          id: 'a3',
          speaker: '렌',
          text: '똑똑히 봐—지금 바로 뚫고 나간다!',
          emotionCue: '폭발적인 클라이맥스',
        },
      ],
    },
    portuguese: {
      title: 'O Pico da Tempestade Esmeralda',
      genreName: 'Dublagem de Anime e Personagens',
      sceneSummary: 'Dois rivais se encaram à beira do penhasco enquanto trovões ecoam pelo vale.',
      directorBrief: 'Ataque firme na primeira respiração, eleve a intensidade na linha 2 e finalize com força.',
      lines: [
        {
          id: 'a1',
          speaker: 'REN',
          text: 'Você achou mesmo que essa barreira bastaria para me deter?!',
          emotionCue: 'Desafio firme e direto',
        },
        {
          id: 'a2',
          speaker: 'REN',
          text: 'Cada marca nesta lâmina é uma promessa que eu jamais vou quebrar!',
          emotionCue: 'Energia crescente',
        },
        {
          id: 'a3',
          speaker: 'REN',
          text: 'Agora veja — eu vou atravessar tudo isso!',
          emotionCue: 'Clímax explosivo',
        },
      ],
    },
    arabic: {
      title: 'قمة العاصفة الزمردية',
      genreName: 'دبلجة الأنمي والشخصيات',
      sceneSummary: 'يقف خصمان على حافة الجرف العاصف بينما يدوي الرعد فوق الوادي.',
      directorBrief: 'ابدأ بقوة منذ النفس الأول، وارفع الحماسة في السطر الثاني، وأنهِ بذروة مدوية.',
      lines: [
        {
          id: 'a1',
          speaker: 'رين',
          text: 'هل ظننتَ حقاً أن هذا الحاجز يكفي لإيقافي؟!',
          emotionCue: 'تحدٍّ حاد وحضور قوي',
        },
        {
          id: 'a2',
          speaker: 'رين',
          text: 'كل خدش على هذا النصل هو عهدٌ لن أخونه أبداً!',
          emotionCue: 'تصاعد حماسي واثق',
        },
        {
          id: 'a3',
          speaker: 'رين',
          text: 'انظر الآن — سأخترق كل شيء أمامي!',
          emotionCue: 'ذروة انفجارية',
        },
      ],
    },
    'mandarin chinese': {
      title: '翠岚之巅',
      genreName: '动漫与角色配音',
      sceneSummary: '山谷雷声滚滚，两位宿敌立于狂风呼啸的悬崖边缘对峙。',
      directorBrief: '从第一口气就果断起势，第二句推进爆发力，第三句干净收束。',
      lines: [
        {
          id: 'a1',
          speaker: '莲',
          text: '你真以为那道结界就能拦住我吗？！',
          emotionCue: '犀利挑衅，爆发力强',
        },
        {
          id: 'a2',
          speaker: '莲',
          text: '这把剑上的每一道伤痕，都是我绝不违背的誓言！',
          emotionCue: '情绪层层推进',
        },
        {
          id: 'a3',
          speaker: '莲',
          text: '看好了——我现在就冲破它！',
          emotionCue: '全力嘶吼收尾',
        },
      ],
    },
  },
  'scene-doc-default': {
    russian: {
      title: 'Край Северного Фьорда',
      genreName: 'Документалистика и закадровый текст',
      sceneSummary: 'Плавный облёт древних скандинавских скал, где ледниковые воды встречаются с Атлантикой.',
      directorBrief: 'Ровное тёплое дыхание. Интонация спокойного удивления и уверенности.',
      lines: [
        {
          id: 'd1',
          speaker: 'ВЕДУЩИЙ',
          text: 'На далёком северном краю Атлантики отвесные гранитные скалы поднимаются прямо из тумана.',
          emotionCue: 'Спокойное восхищение, открытые гласные',
        },
        {
          id: 'd2',
          speaker: 'ВЕДУЩИЙ',
          text: 'Десять тысяч зим солёный ветер и талые ледники вытачивали эти безмолвные коридоры.',
          emotionCue: 'Размеренный ритм, чёткая дикция',
        },
        {
          id: 'd3',
          speaker: 'ВЕДУЩИЙ',
          text: 'И всё же под самой поверхностью воды жизнь кипит в поразительном изобилии.',
          emotionCue: 'Мягкий подъём в финале',
        },
      ],
    },
    hindi: {
      title: 'उत्तरी फियोर्ड का छोर',
      genreName: 'डॉक्यूमेंट्री और एक्सप्लेनर',
      sceneSummary: 'प्राचीन नॉर्डिक समुद्री चट्टानों के ऊपर से एक शांत उड़ान जहाँ हिमनद अटलांटिक से मिलते हैं।',
      directorBrief: 'साँस को सहज और संतुलित रखें। आवाज़ में जिज्ञासा और शांत गरिमा बनाए रखें।',
      lines: [
        {
          id: 'd1',
          speaker: 'प्रस्तोता',
          text: 'अटलांटिक के सुदूर उत्तरी छोर पर, खड़ी ग्रेनाइट की चट्टानें धुंध से सीधी ऊपर उठती हैं।',
          emotionCue: 'शांत विस्मय, स्पष्ट स्वर',
        },
        {
          id: 'd2',
          speaker: 'प्रस्तोता',
          text: 'दस हज़ार सर्दियों से नमकीन हवा और पिघलते ग्लेशियरों ने इन खामोश घाटियों को तराशा है।',
          emotionCue: 'संतुलित गति, साफ़ उच्चारण',
        },
        {
          id: 'd3',
          speaker: 'प्रस्तोता',
          text: 'और फिर भी, सतह के ठीक नीचे जीवन अद्भुत विविधता के साथ फलता-फूलता है।',
          emotionCue: 'अंतिम वाक्यांश पर हल्का उभार',
        },
      ],
    },
    hinglish: {
      title: 'Northern Fjord Edge',
      genreName: 'Documentary & Explainer',
      sceneSummary: 'Aerial sweep ancient Nordic sea cliffs ke upar jahan glacial water Atlantic se milta hai.',
      directorBrief: 'Warm, even breath flow. Inflection ko curious aur grounded rakhein.',
      lines: [
        {
          id: 'd1',
          speaker: 'HOST',
          text: 'Atlantic ke far northern edge par, granite cliffs mist se seedha rise karti hain.',
          emotionCue: 'Calm wonder, open vowels',
        },
        {
          id: 'd2',
          speaker: 'HOST',
          text: 'Ten thousand winters se, salt wind aur glacial melt ne in corridors ko carve kiya hai.',
          emotionCue: 'Measured cadence, crisp diction',
        },
        {
          id: 'd3',
          speaker: 'HOST',
          text: 'Aur phir bhi, surface ke neeche, life astonishing abundance mein thrive karti hai.',
          emotionCue: 'Gentle lift on final clause',
        },
      ],
    },
    spanish: {
      title: 'Al Borde del Fiordo del Norte',
      genreName: 'Documental y Narración',
      sceneSummary: 'Toma aérea sobre los antiguos acantilados nórdicos donde el agua glacial se une al Atlántico.',
      directorBrief: 'Flujo de aire cálido y parejo. Mantén una curiosidad serena.',
      lines: [
        {
          id: 'd1',
          speaker: 'NARRADOR',
          text: 'En el extremo norte del Atlántico, imponentes acantilados de granito emergen entre la niebla.',
          emotionCue: 'Asombro sereno, vocales abiertas',
        },
        {
          id: 'd2',
          speaker: 'NARRADOR',
          text: 'Durante diez mil inviernos, el viento salino y el deshielo han tallado estos silenciosos corredores.',
          emotionCue: 'Cadencia medida, dicción nítida',
        },
        {
          id: 'd3',
          speaker: 'NARRADOR',
          text: 'Y sin embargo, bajo la superficie, la vida prospera con sorprendente abundancia.',
          emotionCue: 'Ligero realce en la cláusula final',
        },
      ],
    },
    japanese: {
      title: '北のフィヨルドの果て',
      genreName: 'ドキュメンタリー・解説ナレーション',
      sceneSummary: '氷河の水が大西洋と交わる古代北欧の断崖を上空から望む。',
      directorBrief: '温かく均一な息遣いで、落ち着いた知的好奇心を込めて語りかけてください。',
      lines: [
        {
          id: 'd1',
          speaker: 'ナレーター',
          text: '北大西洋の遥か北端、切り立った花崗岩の絶壁が霧の中からそびえ立ちます。',
          emotionCue: '静かな驚き、開いた母音',
        },
        {
          id: 'd2',
          speaker: 'ナレーター',
          text: '一万回の冬を越え、潮風と氷河の雪解け水がこの静寂の回廊を削り出しました。',
          emotionCue: '落ち着いたテンポ、明瞭な発音',
        },
        {
          id: 'd3',
          speaker: 'ナレーター',
          text: 'それでも水面の下では、驚くほど豊かな命が息づいています。',
          emotionCue: '語尾をやわらかく上げる',
        },
      ],
    },
    gujarati: {
      title: 'ઉત્તરી ફ્યોર્ડની ધાર',
      genreName: 'ડોક્યુમેન્ટરી અને એક્સપ્લેનર',
      sceneSummary: 'પ્રાચીન નોર્ડિક સમુદ્રી ખડકો પરથી શાંત ઉડાન જ્યાં હિમનદીનું પાણી એટલાન્ટિકને મળે છે.',
      directorBrief: 'શ્વાસ શાંત અને સમાન રાખો. અવાજમાં સૌમ્ય વિસ્મય અને આત્મવિશ્વાસ જાળવો.',
      lines: [
        {
          id: 'd1',
          speaker: 'પ્રસ્તુતકર્તા',
          text: 'ઉત્તર એટલાન્ટિકના દૂરના છેડે, ઊંચા ગ્રેનાઇટ ખડકો ધુમ્મસમાંથી સીધા ઉપર ઊઠે છે.',
          emotionCue: 'શાંત વિસ્મય, ખુલ્લા સ્વરો',
        },
        {
          id: 'd2',
          speaker: 'પ્રસ્તુતકર્તા',
          text: 'દસ હજાર શિયાળાઓથી ખારા પવન અને ઓગળતા ગ્લેશિયરોએ આ શાંત ખીણો કોતરી છે.',
          emotionCue: 'સંતુલિત લય, સ્પષ્ટ ઉચ્ચાર',
        },
        {
          id: 'd3',
          speaker: 'પ્રસ્તુતકર્તા',
          text: 'અને છતાં સપાટીની નીચે જીવન અદ્ભુત વૈવિધ્ય સાથે ખીલી ઊઠે છે.',
          emotionCue: 'અંતમાં હળવો ઊઠાવ',
        },
      ],
    },
  },
};

export function localizeDefaultSceneIfKnown(
  scene: DrillScene,
  targetLanguage: string,
): {scene: DrillScene; translatedOffline: boolean} {
  const cleanLang = (targetLanguage || 'English').trim();
  const langKey = cleanLang.toLowerCase();

  if (langKey === 'english') {
    const baseScene = Object.values(DEFAULT_DRILL_SCENES).find((s) => s.id === scene.id);
    if (baseScene) {
      return {
        scene: {
          ...baseScene,
          lines: baseScene.lines.map((l) => ({...l})),
        },
        translatedOffline: true,
      };
    }
    return {scene, translatedOffline: false};
  }

  const sceneVariants = OFFLINE_SCENE_MAP[scene.id];
  const override = sceneVariants?.[langKey];
  if (!override) {
    return {scene, translatedOffline: false};
  }

  const baseScene =
    Object.values(DEFAULT_DRILL_SCENES).find((s) => s.id === scene.id) || scene;

  return {
    translatedOffline: true,
    scene: {
      ...baseScene,
      language: cleanLang,
      title: override.title,
      genreName: override.genreName,
      sceneSummary: override.sceneSummary,
      directorBrief: override.directorBrief,
      lines: baseScene.lines.map((orig, idx) => {
        const localizedLine = override.lines.find((l) => l.id === orig.id) || override.lines[idx];
        return localizedLine
          ? {
              ...orig,
              speaker: localizedLine.speaker,
              text: localizedLine.text,
              emotionCue: localizedLine.emotionCue,
            }
          : orig;
      }),
    },
  };
}
