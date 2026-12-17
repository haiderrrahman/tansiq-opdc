export interface StaffMember {
  id: string;
  username?: string;
  name: string;
  jobTitle: string;
  position: string;
  education: string;
  department: string;
  unit: string;
  role: string;
  permissions?: Record<string, string>;
  employmentType?: string;
  isActive?: boolean;
  employmentStatus?: 'مستمر' | 'متقاعد' | 'منقول' | 'منفصل' | string;
  isTransferred?: boolean;
  isDeleted?: boolean;
  notes?: string;
  status?: string;
  statusReason?: string;
  statusOrderNumber?: string;
  statusDate?: string;
  statusNotes?: string;
  grade?: string;
  stage?: string;
  bonusDate?: string;
  neededCourses?: string;
}

const STAFF_AUTH_USERNAME_OVERRIDES: Record<string, string> = {
  wisam_hamdi: 'wasim.hamd',
  'wisam.hamdi': 'wasim.hamd',
  'wasim_hamd': 'wasim.hamd',
};

export function getOfficialStaffUsername(memberOrId: StaffMember | string | any): string {
  if (!memberOrId) return '';
  if (typeof memberOrId === 'object' && memberOrId.username && !/[\u0600-\u06FF]/.test(String(memberOrId.username))) {
    const u = String(memberOrId.username).trim().toLowerCase();
    if (STAFF_AUTH_USERNAME_OVERRIDES[u]) return STAFF_AUTH_USERNAME_OVERRIDES[u];
    if (u.includes('.')) return u;
  }
  const rawId = typeof memberOrId === 'string'
    ? memberOrId
    : String(memberOrId.officialId || memberOrId.id || memberOrId.username || '');
  const clean = rawId.trim().toLowerCase();
  if (STAFF_AUTH_USERNAME_OVERRIDES[clean]) return STAFF_AUTH_USERNAME_OVERRIDES[clean];
  return clean.replace(/_/g, '.');
}

export const STAFF_DATA: StaffMember[] = [
  // 1. مكتب مدير القسم
  { id: "ali_sabah", name: "علي صباح حسن", jobTitle: "رئيس مهندسين اقدم", position: "مدير قسم التنسيق والمتابعة المركزي", education: "بكالوريوس", department: "مكتب مدير القسم", unit: "", role: "department_manager" },
  { id: "mahmoud_turki", name: "محمود تركي دباش", jobTitle: "مدير", position: "", education: "دبلوم", department: "مكتب مدير القسم", unit: "", role: "employee" },
  { id: "qais_riyadh", name: "قيس رياض حسن", jobTitle: "محاسب", position: "", education: "بكالوريوس", department: "مكتب مدير القسم", unit: "", role: "employee" },
  { id: "nazar_sabar", name: "نزار صبار غالي", jobTitle: "رئيس ملاحظين", position: "", education: "دبلوم", department: "مكتب مدير القسم", unit: "", role: "employee" },

  // 2. شعبة الادارة والحاسبة
  { id: "manar_yahya", name: "منار يحيى كاظم", jobTitle: "مشاور قانوني", position: "مسؤول شعبة الادارة والحاسبة", education: "ماجستير", department: "الإدارة والحاسبة", unit: "", role: "branch_manager" },
  { id: "dhiaa_abdulali", name: "ضياء عبد علي سيد", jobTitle: "معاون رئيس مهندسين", position: "وكيل مسؤول الشعبة / مسؤول وحدة الاوراق", education: "بكالوريوس", department: "الإدارة والحاسبة", unit: "وحدة الاوراق", role: "deputy_branch_manager" },
  { id: "zainab_hattab", name: "زينب حطاب جبار", jobTitle: "معاون رئيس مهندسين", position: "", education: "ماجستير", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "mustafa_alaa", name: "مصطفى علاء عبد الكريم", jobTitle: "معاون رئيس مهندسين", position: "مسؤول وحدة البصمة", education: "بكالوريوس", department: "الإدارة والحاسبة", unit: "وحدة البصمة", role: "unit_manager" },
  { id: "khansaa_ghazi", name: "خنساء غازي شنتة", jobTitle: "معاون مدير", position: "بانتظار اصدار امر تولي مهام مسؤولية وحدة الارشفة", education: "اعدادية", department: "الإدارة والحاسبة", unit: "وحدة الارشفة", role: "unit_manager" },
  { id: "salima_khidhir", name: "سليمة خضر جسام", jobTitle: "رئيس حرفيين اقدم اول", position: "مسؤول وحدة سابق (متقاعدة)", education: "ابتدائية", department: "الإدارة والحاسبة", unit: "", role: "employee", isActive: false, employmentStatus: "متقاعد", isTransferred: true, status: "retired", notes: "محالة إلى التقاعد", isDeleted: true },
  { id: "marwa_adil", name: "مروة عادل عبدالله", jobTitle: "معاون ملاحظ", position: "", education: "بكالوريوس", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "aliaa_jalil", name: "علياء جليل علي", jobTitle: "مدير اقدم اول", position: "", education: "بكالوريوس", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "adil_abdulzahra", name: "عادل عبد الزهرة عسكر", jobTitle: "رئيس حرفيين", position: "", education: "ابتدائية", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "ashour_hathia", name: "عاشور حذية مصحب", jobTitle: "رئيس حرفيين اقدم اول", position: "", education: "ابتدائية", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "rabah_ghayib", name: "رباح غايب فياض", jobTitle: "رئيس سواق اقدم", position: "", education: "ابتدائية", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "wathiq_abduladhim", name: "واثق عبد العظيم بداي", jobTitle: "مهندس اقدم", position: "", education: "بكالوريوس", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "noorallah_ahmed", name: "نور الله احمد يونس", jobTitle: "رئيس ملاحظين", position: "اجازة امومة", education: "اعدادية", department: "الإدارة والحاسبة", unit: "", role: "employee", isActive: true, employmentStatus: "مجاز", statusNotes: "إجازة أمومة" },
  { id: "oday_hamoud", name: "عدي حمود حسن", jobTitle: "رئيس سواق اقدم", position: "اجازة مرضية ستة اشهر", education: "دون الابتدائية", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "arkan_abdulhassan", name: "اركان عبد الحسن كرم", jobTitle: "رئيس مبرمجين اقدم اول", position: "منسب الى قسم التصاريح الامنية", education: "بكالوريوس", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "manal_falah", name: "منال فلاح محمد", jobTitle: "مدير", position: "منسب الى شركة الخطوط (خارج الملاك)", education: "اعدادية", department: "الإدارة والحاسبة", unit: "", role: "employee", isActive: true, employmentStatus: "منسب", statusNotes: "منسب خارج الشركة - الخطوط الجوية العراقية" },
  { id: "qasim_yahya", name: "قاسم يحيى كاظم", jobTitle: "معاون رئيس حرفيين", position: "منسب الى قسم التصاريح الامنية", education: "متوسطة", department: "الإدارة والحاسبة", unit: "", role: "employee" },
  { id: "sajjad_mohammed", name: "سجاد محمد عبدالاله", jobTitle: "معاون رئيس حرفيين", position: "منسب الى قسم التصاريح الامنية", education: "متوسطة", department: "الإدارة والحاسبة", unit: "", role: "employee" },

  // 3. شعبة متابعة المنطقة الجنوبية وفرع واسط
  { id: "mohammed_ridha", name: "محمد رضى فاضل", jobTitle: "رئيس مهندسين اقدم", position: "مسؤول شعبة متابعة المنطقة الجنوبية وفرع واسط", education: "بكالوريوس", department: "شعبة متابعة المنطقة الجنوبية وفرع واسط", unit: "", role: "branch_manager" },
  { id: "ban_waleed", name: "بان وليد غني", jobTitle: "رئيس فيزياويين", position: "وكيل مسؤول الشعبة / مسؤول وحدة متابعة المستودعات", education: "بكالوريوس", department: "شعبة متابعة المنطقة الجنوبية وفرع واسط", unit: "وحدة متابعة المستودعات", role: "deputy_branch_manager" },
  { id: "luay_shayie", name: "لؤي شايع شبرم", jobTitle: "رئيس مهندسين", position: "مسؤول وحدة المتابعة الفنية للمنطقة الجنوبية وفرع واسط", education: "بكالوريوس", department: "شعبة متابعة المنطقة الجنوبية وفرع واسط", unit: "وحدة المتابعة الفنية", role: "unit_manager" },
  { id: "hameed_obaid", name: "حميد عبيد حمود", jobTitle: "مدير اقدم", position: "", education: "دبلوم", department: "شعبة متابعة المنطقة الجنوبية وفرع واسط", unit: "", role: "employee" },
  { id: "murtadha_niema", name: "مرتضى نعمه ناصر", jobTitle: "رئيس فيزياويين اقدم", position: "منقول خارج ملاك الشعبة", education: "بكالوريوس", department: "شعبة متابعة المنطقة الجنوبية وفرع واسط", unit: "", role: "employee", isActive: false, employmentStatus: "منقول", isTransferred: true, status: "transferred", isDeleted: true, statusNotes: "منقول خارج ملاك الشعبة" },
  { id: "ahmed_sami", name: "احمد سامي دويج", jobTitle: "مهندس اقدم", position: "", education: "بكالوريوس", department: "شعبة متابعة المنطقة الجنوبية وفرع واسط", unit: "", role: "employee" },

  // 4. شعبة متابعة فروع الفرات الاوسط
  { id: "mohammed_mohsin", name: "محمد محسن هاشم", jobTitle: "مدير", position: "وكيل مدير قسم اول / مسؤول شعبة الفرات الاوسط", education: "بكالوريوس", department: "شعبة متابعة فروع الفرات الأوسط", unit: "", role: "deputy_manager_1" },
  { id: "omar_abdulhafidh", name: "عمر عبد الحافظ جميل", jobTitle: "مهندس اقدم", position: "وكيل مسؤول الشعبة", education: "بكالوريوس", department: "شعبة متابعة فروع الفرات الأوسط", unit: "", role: "deputy_branch_manager" },
  { id: "ali_hameed", name: "علي حميد جاسم", jobTitle: "رئيس مهندسين", position: "مسؤول وحدة متابعة المستودعات", education: "بكالوريوس", department: "شعبة متابعة فروع الفرات الأوسط", unit: "وحدة متابعة المستودعات", role: "unit_manager" },
  { id: "haider_hassan", name: "حيدر حسن محمد", jobTitle: "معاون مدير", position: "مسؤول وحدة المتابعة الفنية لهيأة توزيع الفرات الاوسط", education: "اعدادية", department: "شعبة متابعة فروع الفرات الأوسط", unit: "وحدة المتابعة الفنية", role: "unit_manager" },

  // 5. شعبة متابعة الحوضيات
  { id: "mohammed_ahmed_kadhim", name: "محمد احمد كاظم", jobTitle: "معاون مهندس", position: "مسؤول شعبة متابعة الحوضيات", education: "بكالوريوس", department: "شعبة متابعة الحوضيات", unit: "", role: "branch_manager" },
  { id: "mohammed_qasim_jabr", name: "محمد قاسم جبر", jobTitle: "معاون مهندس", position: "وكيل مسؤول الشعبة / مسؤول وحدة متابعة الحوضيات (بغداد - كركوك - ديالى - واسط)", education: "بكالوريوس", department: "شعبة متابعة الحوضيات", unit: "وحدة متابعة الحوضيات بغداد", role: "deputy_branch_manager" },
  { id: "abduladhim_raheem", name: "عبد العظيم رحيم صلف", jobTitle: "رئيس مهندسين اقدم", position: "مسؤول وحدة سابق (منقول)", education: "بكالوريوس", department: "شعبة متابعة الحوضيات", unit: "", role: "employee", isActive: false, employmentStatus: "منقول", isTransferred: true, status: "transferred", notes: "منقول خارج ملاك القسم", isDeleted: true },
  { id: "ahmed_abdulrazzaq", name: "احمد عبدالرزاق عجيل", jobTitle: "معاون رئيس مهندسين", position: "مسؤول وحدة متابعة الحوضيات / المنطقة الغربية", education: "بكالوريوس", department: "شعبة متابعة الحوضيات", unit: "وحدة متابعة الحوضيات الغربية", role: "unit_manager" },
  { id: "zainab_hassan", name: "زينب حسن مجيد", jobTitle: "معاون مهندس", position: "مسؤول وحدة متابعة الحوضيات / الفرات الاوسط", education: "بكالوريوس", department: "شعبة متابعة الحوضيات", unit: "وحدة متابعة الحوضيات الفرات الاوسط", role: "unit_manager" },
  { id: "mukhallad_adnan", name: "مخلد عدنان سبع", jobTitle: "معاون قانوني", position: "مسؤول وحدة متابعة الحوضيات / المنطقة الجنوبية", education: "بكالوريوس", department: "شعبة متابعة الحوضيات", unit: "وحدة متابعة الحوضيات الجنوبية", role: "unit_manager" },
  { id: "ahmed_salah", name: "احمد صلاح احمد", jobTitle: "رئيس حرفيين اقدم", position: "", education: "متوسطة", department: "شعبة متابعة الحوضيات", unit: "", role: "employee", isActive: true, employmentStatus: "مستمر", employmentType: "ملاك", isTransferred: false },

  // 6. شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد
  { id: "hazim_aamir", name: "حازم عامر جعفر", jobTitle: "معاون رئيس مبرمجين انظمة", position: "وكيل مدير قسم ثاني / مسؤول شعبة المتابعة المركزية", education: "بكالوريوس", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "", role: "deputy_manager_2" },
  { id: "ali_jasim", name: "علي جاسم محمد", jobTitle: "رئيس مهندسين اقدم", position: "وكيل مسؤول الشعبة / مسؤول وحدة المتابعة الفنية في مقر الشركة", education: "بكالوريوس", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "وحدة المتابعة الفنية", role: "deputy_branch_manager" },
  { id: "warkaa_ali", name: "وركاء علي عبد الحسن", jobTitle: "رئيس مهندسين", position: "بانتظار اصدار امر تولي مهام مسؤولية وحدة المتابعة الفنية لهيأة توزيع بغداد", education: "بكالوريوس", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "وحدة المتابعة الفنية", role: "unit_manager" },
  { id: "wisam_hamdi", username: "wasim.hamd", name: "وسام حمدي هارون", jobTitle: "معاون مهندس", position: "مسؤول وحدة متابعة نشاط النقل الثقيل", education: "بكالوريوس", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "وحدة متابعة نشاط النقل الثقيل", role: "unit_manager" },
  { id: "ali_muayed", name: "علي مؤيد كاظم", jobTitle: "رئيس ملاحظين", position: "", education: "دبلوم", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "", role: "employee" },
  { id: "noori_sabah", name: "نوري صباح جعفر", jobTitle: "معاون مدير", position: "", education: "اعدادية", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "", role: "employee" },
  { id: "alaa_shaboot", name: "علاء شبوط كاظم", jobTitle: "معاون مدير", position: "بانتظار اصدار امر تولي مهام وحدة متابعة المستودعات والشركات الناقلة الاهلية", education: "اعدادية", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "وحدة متابعة المستودعات", role: "unit_manager" },
  { id: "rasha_fadhil", name: "رشا فاضل حريز", jobTitle: "معاون مدير", position: "مسؤول وحدة المتابعة العامة المركزية", education: "بكالوريوس", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "وحدة المتابعة الفنية", role: "unit_manager" },
  { id: "anwar_subhi", name: "انور صبحي خلف", jobTitle: "مدير تدقيق", position: "منقول خارج ملاك القسم", education: "دبلوم", department: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد", unit: "", role: "employee", isActive: false, employmentStatus: "منقول", isTransferred: true, status: "transferred", notes: "منقول خارج ملاك القسم", isDeleted: true },

  // 7. شعبة متابعة النقل الاهلي
  { id: "yasser_mahdi", name: "ياسر مهدي صادق", jobTitle: "رئيس ملاحظين", position: "مسؤول شعبة النقل الاهلي", education: "بكالوريوس", department: "شعبة متابعة النقل الأهلي", unit: "", role: "branch_manager" },
  { id: "alaa_mohsin", name: "علاء محسن علي", jobTitle: "معاون مدير", position: "وكيل مسؤول الشعبة / مسؤول وحدة متابعة مواقع التحميل", education: "دبلوم", department: "شعبة متابعة النقل الأهلي", unit: "وحدة متابعة مواقع التحميل والتفريغ", role: "deputy_branch_manager" },
  { id: "ahmed_riyadh", name: "احمد رياض قاسم", jobTitle: "مبرمج", position: "مسؤول وحدة المنع ورفع المنع", education: "بكالوريوس", department: "شعبة متابعة النقل الأهلي", unit: "وحدة المنع ورفع المنع", role: "unit_manager" },
  { id: "intisar_jabr", name: "انتصار جبر شريف", jobTitle: "مدير", position: "مسؤول وحدة الادارة", education: "دبلوم", department: "شعبة متابعة النقل الأهلي", unit: "وحدة الادارة", role: "unit_manager" },
  { id: "bahaa_qasim", name: "بهاء قاسم سعيد", jobTitle: "مهندس", position: "موظف سابق (منقول)", education: "بكالوريوس", department: "شعبة متابعة النقل الأهلي", unit: "", role: "employee", isActive: false, employmentStatus: "منقول", isTransferred: true, status: "transferred", notes: "منقول خارج ملاك القسم", isDeleted: true },
  { id: "qasim_ali", name: "قاسم علي حسن", jobTitle: "مستشار قانوني مساعد", position: "", education: "بكالوريوس", department: "شعبة متابعة النقل الأهلي", unit: "", role: "employee" },
  { id: "asaad_abdulKhadim", name: "اسعد عبد الكاظم سلطان", jobTitle: "موظف عقد", position: "مسؤول وحدة الاحصائية", education: "بكالوريوس", department: "شعبة متابعة النقل الأهلي", unit: "وحدة الاحصائية", role: "unit_manager" },
  { id: "mais_hashim", name: "ميس هاشم كاظم", jobTitle: "موظفة عقد", position: "", education: "اعدادية", department: "شعبة متابعة النقل الأهلي", unit: "", role: "employee" },
  { id: "jaafar_adil", name: "جعفر عادل فرمان", jobTitle: "موظف عقد", position: "", education: "ماجستير", department: "شعبة متابعة النقل الأهلي", unit: "", role: "employee" },
  { id: "zainab_taha", name: "زينب طه جبر", jobTitle: "موظفة عقد", position: "", education: "دبلوم", department: "شعبة متابعة النقل الأهلي", unit: "", role: "employee" },

  // 8. شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى (مطابقة 100% مع جدول ومخطط الهيكلية الرسمي)
  { id: "ali_jabbar", name: "علي جبار سلمان", jobTitle: "رئيس مهندسين", position: "مسؤول شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", education: "بكالوريوس", department: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", unit: "مقر الشعبة", role: "branch_manager" },
  { id: "sadiq_kadhim", name: "صادق كاظم حسن", jobTitle: "مدير اقدم", position: "وكيل مسؤول الشعبة / مسؤول وحدة المستودعات والشركات الناقلة الاهلية", education: "دبلوم", department: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", unit: "وحدة المستودعات والشركات الناقلة الاهلية", role: "deputy_branch_manager" },
  { id: "haider_hadi", name: "حيدر هادي طعمه", jobTitle: "معاون رئيس مهندسين", position: "مسؤول وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربيه وفرعي كركوك وديالى", education: "بكالوريوس", department: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", unit: "وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربيه وفرعي كركوك وديالى", role: "unit_manager" },
  { id: "salah_ejbari", name: "صلاح اجباري صافي", jobTitle: "رئيس مهندسين", position: "", education: "بكالوريوس", department: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", unit: "مقر الشعبة", role: "employee" },
  { id: "mohammed_sharif", name: "محمد شريف نعاس", jobTitle: "معاون مدير", position: "", education: "اعدادية", department: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", unit: "مقر الشعبة", role: "employee" },
  { id: "wisam_salih", name: "وسام صالح محسن", jobTitle: "مدير", position: "", education: "دبلوم", department: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى", unit: "مقر الشعبة", role: "employee" },

  // 9. شعبة المتابعة اللوجستية
  { id: "haider_rahman", name: "حيدر رحمن خليف", jobTitle: "معاون رئيس مهندسين", position: "مسؤول شعبة المتابعة اللوجستية", education: "بكالوريوس", department: "شعبة المتابعة اللوجستية", unit: "", role: "branch_manager" },
  { id: "raad_majeed", name: "رعد مجيد كزار", jobTitle: "مستشار قانوني مساعد", position: "وكيل مسؤول الشعبة / مسؤول وحدة متابعة اللجان التحقيقية", education: "ماجستير", department: "شعبة المتابعة اللوجستية", unit: "وحدة متابعة اللجان التحقيقية", role: "deputy_branch_manager" },
  { id: "tariq_naji", name: "طارق ناجي سعيد", jobTitle: "معاون رئيس مهندسين", position: "مسؤول وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات", education: "بكالوريوس", department: "شعبة المتابعة اللوجستية", unit: "وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات", role: "unit_manager" },
  { id: "hanan_zuhair", name: "حنان زهير جواد", jobTitle: "ملاحظ", position: "مسؤول وحدة اجابات المراسلات", education: "دبلوم", department: "شعبة المتابعة اللوجستية", unit: "وحدة متابعة اجابات المراسلات", role: "unit_manager" },
  { id: "omar_qahtan", name: "عمر قحطان رشيد", jobTitle: "معاون رئيس حرفيين", position: "", education: "ابتدائية", department: "شعبة المتابعة اللوجستية", unit: "", role: "employee" },

  // 10. وحدة الجودة وتقييم الأداء المؤسسي
  { id: "mohammed_khalid", name: "محمد خالد هلال", jobTitle: "مهندس اقدم", position: "مسؤول وحدة سابق (منقول)", education: "بكالوريوس", department: "وحدة الجودة وتقييم الأداء المؤسسي", unit: "", role: "employee", isActive: false, employmentStatus: "منقول", isTransferred: true, status: "transferred", isDeleted: true, notes: "منقول خارج القسم" },
  { id: "bushra_tahir", name: "بشرى طاهر عبدالله", jobTitle: "مدير", position: "", education: "بكالوريوس", department: "وحدة الجودة وتقييم الأداء المؤسسي", unit: "", role: "employee" },
  { id: "mohammed_rasim", name: "محمد راسم", jobTitle: "موظف", position: "", education: "بكالوريوس", department: "وحدة الجودة وتقييم الأداء المؤسسي", unit: "", role: "employee", employmentType: "ملاك", isActive: true, employmentStatus: "مستمر" },
  { 
    id: "ohoud_hafidh", 
    name: "عهود حافظ عباس", 
    jobTitle: "رئيس حرفيين اقدم اول", 
    position: "مخولة إدارة وتحديث ملاك ومنتسبي القسم", 
    education: "ابتدائية", 
    department: "وحدة الجودة وتقييم الأداء المؤسسي", 
    unit: "", 
    role: "employee",
    permissions: {
      performance_staff_directory: "edit",
      performance_quality: "edit",
      performance_org_chart: "edit"
    }
  }
];

export const OFFICIAL_EXTERNAL_ACCOUNTS: any[] = [
  {
    id: 'ruaa',
    uid: 'MWQcf9ePlGMPxI6sMJ2XG4',
    username: 'ruaa',
    officialId: 'ruaa',
    name: 'رؤى',
    email: 'ruaa@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'zainb.abd',
    uid: 'bKXi4Pk3nCePm6aFzOZTQm',
    username: 'zainb.abd',
    officialId: 'zainb.abd',
    name: 'زينب عبد',
    email: 'zainb.abd@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'moh.waled',
    uid: 'XJghF5oHkeNBBNnyNEboC7',
    username: 'moh.waled',
    officialId: 'moh.waled',
    name: 'محمد وليد',
    email: 'moh.waled@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'ali.khilf',
    uid: 'YcupuH3E9DhTo0nrapIG09A',
    username: 'ali.khilf',
    officialId: 'ali.khilf',
    name: 'علي خلف',
    email: 'ali.khilf@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'muner',
    uid: 'VcM4EnuTNwMR3oMAEJoN2',
    username: 'muner',
    officialId: 'muner',
    name: 'منير',
    email: 'muner@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'yaser.jamal',
    uid: 'Uz1yZJ0j0OfdJs7yTyJIzlEUcu',
    username: 'yaser.jamal',
    officialId: 'yaser.jamal',
    name: 'ياسر جمال',
    email: 'yaser.jamal@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'delin',
    uid: 'wBR7hWDhzuSfAzS4U9W6qC',
    username: 'delin',
    officialId: 'delin',
    name: 'ديلين',
    email: 'delin@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'branch',
    externalEntity: 'فرع كركوك',
    externalEntities: ['فرع كركوك'],
    assignedBranch: 'فرع كركوك',
    department: 'فرع كركوك',
    workplace: 'فرع كركوك',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'musab',
    uid: 'tsC2MDZk0lWSuSSCvwoKn52',
    username: 'musab',
    officialId: 'musab',
    name: 'مصعب',
    email: 'musab@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'janan.ali',
    uid: 'janan.ali',
    username: 'janan.ali',
    officialId: 'janan.ali',
    name: 'جنان علي',
    email: 'janan.ali@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون القانونية',
    externalEntities: ['هيأة الشؤون القانونية'],
    department: 'هيأة الشؤون القانونية',
    workplace: 'هيأة الشؤون القانونية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'qasim.ahmed',
    uid: 'qasim.ahmed',
    username: 'qasim.ahmed',
    officialId: 'qasim.ahmed',
    name: 'قاسم أحمد',
    email: 'qasim.ahmed@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة المواد',
    externalEntities: ['هيأة المواد'],
    department: 'هيأة المواد',
    workplace: 'هيأة المواد',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'mohamed.esa',
    uid: 'mohamed.esa',
    username: 'mohamed.esa',
    officialId: 'mohamed.esa',
    name: 'محمد عيسى',
    email: 'mohamed.esa@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة الشؤون المالية',
    externalEntities: ['هيأة الشؤون المالية'],
    department: 'هيأة الشؤون المالية',
    workplace: 'هيأة الشؤون المالية',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'faris.kadim',
    uid: 'faris.kadim',
    username: 'faris.kadim',
    officialId: 'faris.kadim',
    name: 'فارس كاظم',
    email: 'faris.kadim@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'قسم العلاقات والإعلام المركزي',
    externalEntities: ['قسم العلاقات والإعلام المركزي'],
    department: 'قسم العلاقات والإعلام المركزي',
    workplace: 'قسم العلاقات والإعلام المركزي',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'ali.yousf',
    uid: 'ali.yousf',
    username: 'ali.yousf',
    officialId: 'ali.yousf',
    name: 'علي يوسف',
    email: 'ali.yousf@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'قسم العلاقات والإعلام المركزي',
    externalEntities: ['قسم العلاقات والإعلام المركزي'],
    department: 'قسم العلاقات والإعلام المركزي',
    workplace: 'قسم العلاقات والإعلام المركزي',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'adel',
    uid: 'adel',
    username: 'adel',
    officialId: 'adel',
    name: 'عادل',
    email: 'adel@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة التجهيز',
    externalEntities: ['هيأة التجهيز'],
    department: 'هيأة التجهيز',
    workplace: 'هيأة التجهيز',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
  {
    id: 'abdalzeiz',
    uid: 'abdalzeiz',
    username: 'abdalzeiz',
    officialId: 'abdalzeiz',
    name: 'عبد العزيز',
    email: 'abdalzeiz@opdc.local',
    role: 'external_inquiry',
    accountType: 'external',
    isExternalEntity: true,
    externalType: 'commission',
    externalEntity: 'هيأة التفتيش',
    externalEntities: ['هيأة التفتيش'],
    department: 'هيأة التفتيش',
    workplace: 'هيأة التفتيش',
    isActive: true,
    permissions: {
      inquiries: 'view',
      inquiries_all: 'view',
      morning_status: 'view',
      logistics: 'view',
      performance_quality: 'view',
    },
    notifications: {},
  },
];

export function findOfficialExternalAccount(userOrKey: any): any | undefined {
  if (!userOrKey) return undefined;
  const candidates: string[] = [];
  if (typeof userOrKey === 'string') {
    candidates.push(userOrKey);
  } else if (typeof userOrKey === 'object') {
    if (userOrKey.username) candidates.push(String(userOrKey.username));
    if (userOrKey.id) candidates.push(String(userOrKey.id));
    if (userOrKey.uid) candidates.push(String(userOrKey.uid));
    if (userOrKey.officialId) candidates.push(String(userOrKey.officialId));
    if (userOrKey.email) candidates.push(String(userOrKey.email).split('@')[0]);
    if (userOrKey.name) candidates.push(String(userOrKey.name));
  }

  for (const raw of candidates) {
    const clean = String(raw || '').trim().toLowerCase().replace(/^ext_/, '');
    if (!clean) continue;
    const dot = clean.replace(/_/g, '.');
    const under = clean.replace(/\./g, '_');
    const found = OFFICIAL_EXTERNAL_ACCOUNTS.find((acc) => {
      const accUser = String(acc.username || '').toLowerCase();
      const accUid = String(acc.uid || '').toLowerCase();
      const accName = String(acc.name || '').trim();
      if (accUser === clean || accUser === dot || accUser === under) return true;
      if (accUid && clean.length >= 15 && (accUid === clean || clean.startsWith(accUid) || accUid.startsWith(clean))) return true;
      if (accName && accName === String(raw).trim()) return true;
      return false;
    });
    if (found) return found;
  }
  return undefined;
}
