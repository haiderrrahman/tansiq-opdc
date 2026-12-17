/**
 * توليد أسماء مستخدمين إنجليزية نظيفة ومفصولة بنقطة (مثل: samer.abdulamir)
 * من الأسماء العربية عند إضافة موظف جديد في جدول الملاك، مع ضمان عدم التكرار.
 */

const COMMON_NAMES: Record<string, string> = {
  // ذكور
  محمد: 'mohammed', احمد: 'ahmed', علي: 'ali', حسين: 'hussein', حسن: 'hassan',
  حيدر: 'haider', عباس: 'abbas', جعفر: 'jaafar', كاظم: 'kadhim', مصطفى: 'mustafa',
  مرتضى: 'murtadha', كرار: 'karar', سجاد: 'sajjad', يوسف: 'yousef', ابراهيم: 'ibrahim',
  اسماعيل: 'ismail', اسحق: 'ishaq', يعقوب: 'yaqoub', عيسى: 'issa', موسى: 'mousa',
  داود: 'dawood', داوود: 'dawood', سليمان: 'sulaiman', خالد: 'khalid', طارق: 'tariq',
  رعد: 'raad', عمر: 'omar', عثمان: 'othman', بكر: 'bakr', سعد: 'saad',
  سعيد: 'saeed', صالح: 'saleh', صلاح: 'salah', صباح: 'sabah', صادق: 'sadiq',
  كريم: 'kareem', رحيم: 'raheem', رحمن: 'rahman', جاسم: 'jasim', قاسم: 'qasim',
  فاضل: 'fadhil', وليد: 'waleed', ياسر: 'yasser', انس: 'anas', ايمن: 'ayman',
  باسل: 'basil', بشار: 'bashar', بلال: 'bilal', ماهر: 'maher', ماجد: 'majid',
  عادل: 'adel', فلاح: 'falah', ضياء: 'dhiyaa', صفاء: 'safaa', علاء: 'alaa',
  عماد: 'imad', قصي: 'qusay', لؤي: 'luay', مهند: 'mohannad', مهيمن: 'muhaymin',
  نجم: 'najm', نزار: 'nizar', هيثم: 'haitham', وسام: 'wisam', واثق: 'wathiq',
  ميثم: 'maitham', قتادة: 'qatada', قتاده: 'qatada', قيس: 'qais', سالم: 'salim',
  سلمان: 'salman', سيف: 'saif', طالب: 'talib', طلال: 'talal', عامر: 'amer',
  عصام: 'issam', عقيل: 'aqeel', غسان: 'ghassan', فراس: 'firas', فهد: 'fahad',
  فيصل: 'faisal', كمال: 'kamal', ليث: 'laith', مثنى: 'muthanna', منذر: 'munther',
  منير: 'muneer', مؤيد: 'muayad', نادر: 'nader', ناصر: 'nasser', نبيل: 'nabeel',
  هشام: 'hisham', وائل: 'wael', يحيى: 'yahya', يونس: 'younis', سمير: 'samer',
  سامر: 'samer', سامي: 'sami', ثامر: 'thamer', تامر: 'tamer', محسن: 'mohsin',
  محمود: 'mahmoud', حامد: 'hamed', حميد: 'hameed', حمزة: 'hamza', حمزه: 'hamza',
  مكي: 'makki', هادي: 'hadi', مهدي: 'mahdi', باقر: 'baqer', رضا: 'ridha',
  رضى: 'ridha', زيد: 'zaid', زياد: 'ziad', طه: 'taha', ياسين: 'yassin',
  نوري: 'noori', خضير: 'khudair', خضر: 'khidhir', خليف: 'khlaif', خلف: 'khalaf',
  مجيد: 'majeed', رشيد: 'rasheed', قحطان: 'qahtan', راسم: 'rasim', غانم: 'ghanim',
  مروان: 'marwan', حسام: 'hussam', بسام: 'bassam', مهندس: 'muhand', رباح: 'rabah',
  عاشور: 'ashour', عدي: 'oday', اركان: 'arkan', نعمة: 'niema', نعمه: 'niema',
  انور: 'anwar', بهاء: 'bahaa', جبار: 'jabbar', جليل: 'jalil', هاشم: 'hashim',
  حافظ: 'hafidh', طاهر: 'tahir', رياض: 'riyadh', امير: 'amir',
  // إناث
  زينب: 'zainab', فاطمة: 'fatima', فاطمه: 'fatima', زهراء: 'zahraa', نور: 'noor',
  نورالله: 'noorallah', مريم: 'mariam', مروة: 'marwa', مروه: 'marwa', سارة: 'sara',
  ساره: 'sara', سراء: 'saraa', حنان: 'hanan', هدى: 'huda', هند: 'hind',
  ندى: 'nada', نهى: 'nuha', منى: 'mona', مها: 'maha', رنا: 'rana',
  رشا: 'rasha', ريم: 'reem', روان: 'rawan', داليا: 'dalia', دينا: 'dina',
  دعاء: 'duaa', اسراء: 'israa', اسماء: 'asmaa', ايات: 'ayat', ايه: 'aya',
  آية: 'aya', امل: 'amal', ايمان: 'iman', امال: 'amal', بان: 'ban',
  بشرى: 'bushra', بنين: 'baneen', تبارك: 'tabarak', تقى: 'tuqa', خنساء: 'khansaa',
  رسل: 'rusul', رقيه: 'ruqaya', رقية: 'ruqaya', رفل: 'rafal', رحاب: 'rehab',
  سجى: 'saja', سمر: 'samar', سهاد: 'suhad', سهام: 'siham', شهد: 'shahad',
  شيماء: 'shaimaa', صفا: 'safa', ضحى: 'duha', طيبة: 'taiba', طيبه: 'taiba',
  عبير: 'abeer', علا: 'ola', علياء: 'aliaa', عهود: 'ohoud', غادة: 'ghada',
  غفران: 'ghufran', فرح: 'farah', قمر: 'qamar', كوثر: 'kawthar', لمى: 'lama',
  لمياء: 'lamiaa', ليلى: 'laila', ميس: 'mais', ميسون: 'maisoon', مينا: 'mina',
  منال: 'manal', نادية: 'nadia', ناديه: 'nadia', نرجس: 'narjis', نسرين: 'nisreen',
  نغم: 'nagham', هالة: 'hala', هبة: 'hiba', هبه: 'hiba', وداد: 'widad',
  وردة: 'warda', يسرى: 'yusra', يقين: 'yaqeen', حوراء: 'hawraa', سرور: 'suroor',
  سليمة: 'salima', سليمه: 'salima', زينة: 'zina', زينه: 'zina', زهير: 'zuhair',
  زهور: 'zuhoor', غازي: 'ghazi', عمار: 'ammar', حارث: 'harith',
};

const CHAR_MAP: Record<string, string> = {
  ا: 'a', أ: 'a', إ: 'a', آ: 'a', ٱ: 'a', ى: 'a',
  ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'h', خ: 'kh',
  د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh',
  ص: 's', ض: 'd', ط: 't', ظ: 'dh', ع: 'a', غ: 'gh',
  ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n',
  ه: 'h', ة: 'a', و: 'w', ؤ: 'o', ي: 'y', ئ: 'e', ء: '',
};

function normalizeArToken(raw: string): string {
  return String(raw || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .trim();
}

function transliterateToken(token: string): string {
  const norm = normalizeArToken(token);
  if (!norm) return '';
  if (/^[a-zA-Z0-9]+$/.test(norm)) return norm.toLowerCase();

  // Direct dictionary match (and check ة -> ه / ا)
  if (COMMON_NAMES[norm]) return COMMON_NAMES[norm];
  const noAl = norm.startsWith('ال') && norm.length > 3 ? norm.slice(2) : norm;
  if (COMMON_NAMES[noAl]) return COMMON_NAMES[noAl];

  let out = '';
  for (let i = 0; i < noAl.length; i++) {
    const ch = noAl[i];
    out += CHAR_MAP[ch] ?? (/[a-zA-Z0-9]/.test(ch) ? ch.toLowerCase() : '');
  }
  return out.replace(/(.)\1{2,}/g, '$1$1').toLowerCase();
}

function splitNameParts(arabicName: string): string[] {
  const rawTokens = String(arabicName || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\/\\\-_،,().]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  // إزالة الألقاب التمهيدية
  const skipTitles = new Set(['السيد', 'السيدة', 'السيده', 'الست', 'الدكتور', 'الدكتورة', 'المهندس', 'المهندسة']);
  const tokens = rawTokens.filter((t, i) => !(i === 0 && skipTitles.has(normalizeArToken(t))));

  // دمج الأسماء المركبة الشائعة مثل (عبد الامير، عبد الله، نور الله، ابو بكر)
  const merged: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const cur = normalizeArToken(tokens[i]);
    const next = i + 1 < tokens.length ? normalizeArToken(tokens[i + 1]) : '';
    if (cur === 'عبد' && next) {
      const second = transliterateToken(next);
      merged.push(`abdul${second}`);
      i += 2;
      continue;
    }
    if (cur === 'نور' && (next === 'الله' || next === 'الهدى' || next === 'الدين')) {
      merged.push(`noor${next === 'الله' ? 'allah' : next === 'الهدى' ? 'alhuda' : 'aldeen'}`);
      i += 2;
      continue;
    }
    if ((cur === 'ابو' || cur === 'أم' || cur === 'ام') && next) {
      merged.push(`${cur === 'ابو' ? 'abu' : 'um'}${transliterateToken(next)}`);
      i += 2;
      continue;
    }
    if (next === 'الله' || next === 'الدين') {
      merged.push(`${transliterateToken(cur)}${next === 'الله' ? 'allah' : 'aldeen'}`);
      i += 2;
      continue;
    }
    const lat = transliterateToken(tokens[i]);
    if (lat) merged.push(lat);
    i += 1;
  }
  return merged.filter((p) => /^[a-z0-9]+$/.test(p));
}

export function isValidEnglishUsername(u: string): boolean {
  const s = String(u || '').trim().toLowerCase();
  if (!s || s.length < 3) return false;
  if (s.startsWith('staff_') || /[\u0600-\u06FF]/.test(s)) return false;
  return /^[a-z0-9]+(\.[a-z0-9]+)*$/.test(s);
}

/**
 * يولّد اسم مستخدم إنجليزي فريد بصيغة first.second (أو first.third أو first.second2 عند التطابق)
 */
export function generateUniqueEnglishUsername(
  arabicName: string,
  existingUsernames: Iterable<string> = []
): string {
  const taken = new Set<string>();
  Array.from(existingUsernames).forEach((u) => {
    const clean = String(u || '').trim().toLowerCase();
    if (!clean) return;
    taken.add(clean);
    taken.add(clean.replace(/_/g, '.'));
    taken.add(clean.replace(/\./g, '_'));
  });

  const parts = splitNameParts(arabicName);
  const first = (parts[0] || 'user').slice(0, 18);
  const second = (parts[1] || '').slice(0, 18);
  const third = (parts[2] || '').slice(0, 18);
  const last = parts.length >= 4 ? parts[parts.length - 1].slice(0, 18) : '';

  const candidates: string[] = [];
  if (second) candidates.push(`${first}.${second}`);
  if (third && third !== second) candidates.push(`${first}.${third}`);
  if (second && third) candidates.push(`${first}.${second[0]}${third}`);
  if (last && last !== second && last !== third) candidates.push(`${first}.${last}`);
  if (!second) candidates.push(`${first}.opdc`);

  for (const cand of candidates) {
    const c = cand.replace(/\.{2,}/g, '.').replace(/^\.|\.$/g, '');
    if (c && !taken.has(c)) return c;
  }

  const base = (second ? `${first}.${second}` : first).replace(/\.{2,}/g, '.').replace(/^\.|\.$/g, '');
  let counter = 2;
  while (taken.has(`${base}${counter}`) && counter < 999) {
    counter++;
  }
  return `${base}${counter}`;
}
