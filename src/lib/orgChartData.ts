/**
 * الهيكل التنظيمي المعتمد والمصدر المركزي الموحد لمخطط هيكلية قسم التنسيق والمتابعة المركزي
 */

export interface UnitItem {
  id: string;
  name: string;
  head?: string;
  description?: string;
}

export interface BranchColumn {
  id: string;
  name: string;
  badge?: string;
  head?: string;
  description?: string;
  colorTheme: {
    headerBg: string;
    headerText: string;
    border: string;
    unitBg: string;
    unitText: string;
    lineColor: string;
  };
  units: UnitItem[];
}

export interface VerticalUnitItem {
  id: string;
  name: string;
  type?: string;
  head?: string;
  description?: string;
}

export interface OrgChartData {
  title: string;
  verticalUnit?: VerticalUnitItem;
  verticalUnits?: VerticalUnitItem[];
  branches: BranchColumn[];
  updatedAt?: string;
  updatedBy?: string;
}

// ─── تفاصيل ومسؤولو الشعب الرسميون المعتمدون ─────────────────────────────
export const DEFAULT_BRANCH_DETAILS: Record<string, { head: string; description: string }> = {
  branch_admin: {
    head: 'السيد منار يحيى كاظم',
    description: 'إدارة الشؤون الإدارية وشؤون الموظفين، الإشراف على الدوام والأنظمة الحاسوبية، إدارة منظومة البصمة، وتنظيم وأرشفة البريد الصادر والوارد وتكنولوجيا المعلومات للقسم.'
  },
  branch_central: {
    head: 'السيد حازم عامر جعفر',
    description: 'المتابعة الميدانية والمركزية للنشاطات والخطط التوزيعية في مقر الشركة وهيأة توزيع بغداد والمحطات والمستودعات ومتابعة تنفيذ التوجيهات الوزارية والإدارية.'
  },
  branch_tankers: {
    head: 'السيد محمد أحمد كاظم',
    description: 'متابعة وإدارة أسطول الحوضيات النفطية الحكومية والأهلية، ومراقبة مسارات النقل والتفريغ ومعالجة المخالفات وتطبيق قيود وضع ورفع المنع.'
  },
  branch_private_trans: {
    head: 'السيد ياسر مهدي صادق',
    description: 'تنظيم ومتابعة عمل الشركات والخطوط الأهلية المتعاقدة لنقل المشتقات النفطية، وتدقيق الاعتماديات ورخص السائقين والحوضيات وتطبيق ضوابط السلامة.'
  },
  branch_middle_euph: {
    head: 'السيد محمد محسن هاشم',
    description: 'متابعة المواقف التوزيعية والمستودعات والمحطات في محافظات الفرات الأوسط (النجف، كربلاء، بابل، الديوانية، المثنى) والتنسيق اليومي لإدارة الأزمات والزيارات الدينية المليونية.'
  },
  branch_western: {
    head: 'السيد علي جبار سلمان',
    description: 'متابعة الأنشطة التوزيعية والمستودعات ومحطات الوقود في نينوى، صلاح الدين، الأنبار، وفرعي كركوك وديالى وتأمين احتياجات المحافظات المحررة ومشاريع الإعمار.'
  },
  branch_southern: {
    head: 'السيد محمد رضى فاضل',
    description: 'متابعة الحركة التوزيعية والمستودعات ومحطات الوقود في البصرة، ميسان، ذي قار، وفرع واسط والمنافذ الحدودية وموانئ التصدير والاستيراد وحركة الأنابيب.'
  },
  branch_logistics: {
    head: 'السيد حيدر رحمن خليف',
    description: 'المتابعة اللوجستية المتكاملة، التحول الرقمي والأنظمة الإلكترونية، متابعة اللجان التحقيقية، إدارة البريد والمراسلات، والتنسيق اللوجستي لمشاريع القسم ومبادرات التطوير.'
  }
};

// ─── تفاصيل ومسؤولو الوحدات الرسميون المعتمدون حسب جدول الملاك ─────────────
export const DEFAULT_UNIT_DETAILS: Record<string, { head: string; description: string }> = {
  // شعبة الإدارة والحاسبة
  u_fingerprint: { 
    head: 'السيد مصطفى علاء عبد الكريم', 
    description: 'متابعة أجهزة البصمة الإلكترونية، تدقيق سجلات الحضور والانصراف اليومية، وإدارة رصيد الإجازات والزمنيات والإيفادات لكافة موظفي القسم ومطابقة الموقف اليومي.' 
  },
  u_incoming_outgoing: { 
    head: 'السيدة سليمة خضر جسام', 
    description: 'تسجيل وتوثيق كافة المخاطبات والكتب الرسمية الصادرة والواردة وتوزيعها على الشعب المعنية ومتابعة إنجازها بدقة وسرعة.' 
  },
  u_archive: { 
    head: 'السيدة خنساء غازي شنتة', 
    description: 'حفظ وأرشفة الأوليات والكتب الرسمية إلكترونياً وورقياً وتأمين سرعة الرجوع إليها وسريتها التامة وفق المعايير الإدارية المعتمدة.' 
  },
  u_telegraph: { 
    head: 'السيد ضياء عبد علي سيد', 
    description: 'استقبال وإرسال البرقيات والتعاميم العاجلة والمهمة والتنسيق الفوري مع الجهات المعنية ومكتب مدير القسم.' 
  },

  // شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد
  u_general_hq: { 
    head: 'السيدة رشا فاضل حريز', 
    description: 'متابعة سير العمل الإداري والفني في مقر الشركة والتنسيق مع الهيئات والأقسام المعنية ورفع التقارير الميدانية الدورية.' 
  },
  u_tech_baghdad: { 
    head: 'السيدة وركاء علي عبد الحسن', 
    description: 'المتابعة الفنية لمحطات ومواقع التوزيع في هيأة توزيع بغداد ومراقبة الجاهزية التشغيلية ومستويات التجهيز للمواطنين والقطاعات الحيوية.' 
  },
  u_elec_stations: { 
    head: 'السيد وسام حمدي هارون', 
    description: 'متابعة تجهيز محطات توليد الطاقة الكهربائية بالوقود والمشتقات النفطية والوقود التشغيلي وضمان استمرارية التجهيز دون انقطاع.' 
  },
  u_depots_private_trans: { 
    head: 'السيد علاء شبوط كاظم', 
    description: 'متابعة أرصدة وحركات المستودعات البترولية والتنسيق مع الشركات الناقلة الأهلية المتعاقدة ومطابقة المواقف التوزيعية اليومية.' 
  },
  u_transport_cabling: { 
    head: 'السيد علي جاسم محمد', 
    description: 'متابعة عمليات تكبيل الحوضيات وسلامة أختام الصمامات ومسارات حركة النقل والحد من التهريب والتلاعب بالمشتقات النفطية.' 
  },

  // شعبة متابعة الحوضيات
  u_tankers_baghdad: { 
    head: 'السيد محمد قاسم جبر', 
    description: 'متابعة حركة وجاهزية ومواقف الحوضيات الناقلة في قواطع بغداد، كركوك، ديالى، وواسط وضمان سرعة التفريغ والاستلام.' 
  },
  u_tankers_middle: { 
    head: 'السيدة زينب حسن مجيد', 
    description: 'متابعة حركة وتوزيع الحوضيات في قاطع فروع الفرات الأوسط وتدقيق مساراتها اليومية وتأمين المشتقات للمستودعات والمحطات.' 
  },
  u_tankers_south: { 
    head: 'السيد مخلد عدنان سبع', 
    description: 'متابعة حركة الحوضيات في قاطع المنطقة الجنوبية وموانئ ومواقع التحميل والتفريغ ومراقبة عمليات النقل الساحلي والخارجي.' 
  },
  u_tankers_west: { 
    head: 'السيد احمد عبدالرزاق عجيل', 
    description: 'متابعة حركة الحوضيات في قاطع المنطقة الغربية ومستودعات ومحطات التحميل وتأمين مسارات النقل الآمنة.' 
  },
  u_archive_mgmt: { 
    head: 'السيد عبد العظيم رحيم صلف', 
    description: 'إدارة سجلات وأوليات الحوضيات، تطبيق قرارات وضع ورفع القيود، وحفظ أوامر الحجز والمنع وتدقيق المخالفات بالتعاون مع الجهات الرقابية والأمنية.' 
  },

  // شعبة النقل الأهلي
  u_loading_sites: { 
    head: 'السيد علاء محسن علي', 
    description: 'متابعة إجراءات وعمليات التحميل والتفريغ في المواقع والمصافي والمستودعات والتأكد من مطابقة الأوزان والأختام والرخص.' 
  },
  u_admin: { 
    head: 'السيدة انتصار جبر شريف', 
    description: 'إدارة المعاملات الإدارية والمخاطبات وتدقيق عقود الشركات الناقلة ومتابعة معاملات السائقين وأوليات التشغيل.' 
  },
  u_ban_remove_ban: { 
    head: 'السيد احمد رياض قاسم', 
    description: 'إصدار وتطبيق وتدقيق أوامر منع ورفع المنع للسائقين والحوضيات المخالفة للضوابط والتعليمات القانونية.' 
  },
  u_accreditation: { 
    head: 'السيد اسعد عبد الكاظم سلطان', 
    description: 'تدقيق وتجديد الاعتماديات والتصاريح الأمنية والفنية للحوضيات والشركات الناقلة وإعداد المواقف الإحصائية الخاصة بنشاط النقل الخاص.' 
  },

  // شعبة متابعة فروع الفرات الأوسط
  u_depots_middle: { 
    head: 'السيد علي حميد جاسم', 
    description: 'متابعة أرصدة وخزين المستودعات النفطية ومعدلات الضخ والاستلام بفروع الفرات الأوسط وتأمين الخزين التشغيلي والاستراتيجي.' 
  },
  u_tech_middle: { 
    head: 'السيد حيدر حسن محمد', 
    description: 'المتابعة الفنية الميدانية ومراقبة خطط التوزيع وجاهزية المحطات والمنافذ التوزيعية في قاطع الفرات الأوسط.' 
  },

  // شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى
  u_depots_western: { 
    head: 'السيد صادق كاظم حسن', 
    description: 'متابعة مستودعات المنطقة الغربية والشركات الناقلة ومستويات الخزين الاستراتيجي والتجهيز في الفروع ومواجهة أي اختناقات.' 
  },
  u_tech_western: { 
    head: 'السيد حيدر هادي طعمه', 
    description: 'المتابعة الفنية وتدقيق ومطابقة المواقف التوزيعية اليومية للهيأة وفروع كركوك وديالى ونينوى وصلاح الدين والأنبار.' 
  },

  // شعبة متابعة المنطقة الجنوبية وفرع واسط
  u_depots_southern: { 
    head: 'السيدة بان وليد غني', 
    description: 'متابعة أرصدة المستودعات الجنوبية والموانئ وحركات الضخ بالأنابيب والحوضيات ومطابقة السجلات اليومية مع حركة التصدير والاستهلاك المحلي.' 
  },
  u_tech_southern: { 
    head: 'السيد لؤي شايع شبرم', 
    description: 'المتابعة الفنية اليومية لمحطات الوقود وفروع التوزيع في المحافظات الجنوبية وفرع واسط ومعالجة الاختناقات التوزيعية.' 
  },

  // شعبة المتابعة اللوجستية
  u_committees_invest: { 
    head: 'السيد رعد مجيد كزار', 
    description: 'متابعة أعمال وتوصيات اللجان التحقيقية والتدقيقية ومحاضر المخالفات وتوثيق قراراتها ومتابعة تنفيذ التوصيات الصادرة بحق المقصرين.' 
  },
  u_tech_tankers: { 
    head: 'السيد طارق ناجي سعيد', 
    description: 'المتابعة التقنية للأنظمة الإلكترونية والبرمجيات الخاصة بالحوضيات والبيانات الرقمية وتطوير الحلول التقنية لتسهيل المتابعة اللوجستية.' 
  },
  u_correspondence: { 
    head: 'السيدة حنان زهير جواد', 
    description: 'متابعة إجابات ومواقف المراسلات والكتب الواردة وضمان سرعة إنجازها بالمدد المحددة والتنسيق بين التشكيلات لضمان انسيابية العمل.' 
  }
};

export const getVerticalUnits = (data?: Partial<OrgChartData> | null): VerticalUnitItem[] => {
  if (data?.verticalUnits && Array.isArray(data.verticalUnits) && data.verticalUnits.length > 0) {
    return data.verticalUnits.map(v => {
      const isQuality = v.id === 'indep_quality' || v.name.includes('الجودة');
      const defaultHead = isQuality ? 'السيد مصطفى عماد كاظم' : 'السيد محمود تركي دباش';
      const defaultDesc = isQuality
        ? 'متابعة وتطبيق معايير الجودة الشاملة وتقييم الأداء المؤسسي وإعداد التقارير الإحصائية والتحليلية ومؤشرات كفاءة العمل لكافة تشكيلات القسم وتحديث ومتابعة كادر وجدول الملاك الرسمي.'
        : 'تنظيم وإدارة أعمال مكتب مدير القسم، استقبال ومتابعة البريد السري والمذكرات الرسمية، وتنظيم المواعيد والاجتماعات والتنسيق المباشر مع الشعب والجهات العليا.';
      return {
        ...v,
        head: v.head || defaultHead,
        description: v.description || defaultDesc
      };
    });
  }

  if (data?.verticalUnit && data.verticalUnit.name) {
    const isQuality = data.verticalUnit.id === 'indep_quality' || data.verticalUnit.name.includes('الجودة');
    return [
      {
        id: data.verticalUnit.id || (isQuality ? 'indep_quality' : 'indep_office'),
        name: data.verticalUnit.name,
        type: data.verticalUnit.type || 'وحدة رأسية مرتبطة بالقسم مباشرة',
        head: data.verticalUnit.head || (isQuality ? 'السيد مصطفى عماد كاظم' : 'السيد محمود تركي دباش'),
        description: data.verticalUnit.description || (isQuality
          ? 'متابعة وتطبيق معايير الجودة الشاملة وتقييم الأداء المؤسسي وإعداد التقارير الإحصائية والتحليلية ومؤشرات كفاءة العمل لكافة تشكيلات القسم وتحديث ومتابعة كادر وجدول الملاك الرسمي.'
          : 'تنظيم وإدارة أعمال مكتب مدير القسم، استقبال ومتابعة البريد السري والمذكرات الرسمية، وتنظيم المواعيد والاجتماعات والتنسيق المباشر مع الشعب والجهات العليا.')
      }
    ];
  }

  return [
    {
      id: "indep_quality",
      name: "وحدة الجودة وتقييم الأداء المؤسسي",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة",
      head: "السيد مصطفى عماد كاظم",
      description: "متابعة وتطبيق معايير الجودة الشاملة وتقييم الأداء المؤسسي وإعداد التقارير الإحصائية والتحليلية ومؤشرات كفاءة العمل لكافة تشكيلات القسم وتحديث ومتابعة كادر وجدول الملاك الرسمي."
    },
    {
      id: "indep_office",
      name: "وحدة المكتب الرأسية",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة",
      head: "السيد محمود تركي دباش",
      description: "تنظيم وإدارة أعمال مكتب مدير القسم، استقبال ومتابعة البريد السري والمذكرات الرسمية، وتنظيم المواعيد والاجتماعات والتنسيق المباشر مع الشعب والجهات العليا."
    }
  ];
};

export const ensureDetails = (data: OrgChartData): OrgChartData => {
  if (!data || !Array.isArray(data.branches)) return data;

  const branches = data.branches.map(b => {
    const defaultB = DEFAULT_BRANCH_DETAILS[b.id] || {
      head: 'مسؤول الشعبة',
      description: 'متابعة وإشراف على أنشطة ومشاريع الشعبة وتنسيق أعمال الوحدات التابعة ورفع المواقف والتقارير الدورية.'
    };
    const head = b.head?.trim() || defaultB.head;
    const description = b.description?.trim() || defaultB.description;

    const units = (b.units || []).map(u => {
      const defaultU = DEFAULT_UNIT_DETAILS[u.id] || {
        head: 'مسؤول الوحدة',
        description: 'تنفيذ المهام والمتابعات الميدانية والإدارية الموكلة للوحدة وإعداد المواقف اليومية بالتنسيق مع مسؤول الشعبة.'
      };
      return {
        ...u,
        head: u.head?.trim() || defaultU.head,
        description: u.description?.trim() || defaultU.description
      };
    });

    return {
      ...b,
      head,
      description,
      units
    };
  });

  const vUnits = getVerticalUnits(data);

  return {
    ...data,
    branches,
    verticalUnits: vUnits,
    verticalUnit: vUnits[0]
  };
};

// ─── OFFICIAL STRUCTURE MATCHING THE OFFICIAL DOCUMENT EXACTLY ───────────────
export const OFFICIAL_CHART_DATA: OrgChartData = ensureDetails({
  title: "مخطط هيكلة قسم التنسيق والمتابعة المركزي",
  verticalUnits: [
    {
      id: "indep_quality",
      name: "وحدة الجودة وتقييم الأداء المؤسسي",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة",
      head: "السيد مصطفى عماد كاظم",
      description: "متابعة وتطبيق معايير الجودة الشاملة وتقييم الأداء المؤسسي وإعداد التقارير الإحصائية والتحليلية ومؤشرات كفاءة العمل لكافة تشكيلات القسم وتحديث ومتابعة كادر وجدول الملاك الرسمي."
    },
    {
      id: "indep_office",
      name: "وحدة المكتب الرأسية",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة",
      head: "السيد محمود تركي دباش",
      description: "تنظيم وإدارة أعمال مكتب مدير القسم، استقبال ومتابعة البريد السري والمذكرات الرسمية، وتنظيم المواعيد والاجتماعات والتنسيق المباشر مع الشعب والجهات العليا."
    }
  ],
  branches: [
    // العمود 1 (اليمين): شعبة الادارة والحاسبة
    {
      id: "branch_admin",
      name: "شعبة الادارة والحاسبة",
      head: "السيد منار يحيى كاظم",
      description: "إدارة الشؤون الإدارية وشؤون الموظفين، الإشراف على الدوام والأنظمة الحاسوبية، إدارة منظومة البصمة، وتنظيم وأرشفة البريد الصادر والوارد وتكنولوجيا المعلومات للقسم.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_fingerprint", name: "وحدة البصمة" },
        { id: "u_incoming_outgoing", name: "وحدة الوارد والصادر" },
        { id: "u_archive", name: "وحدة الارشفة" },
        { id: "u_telegraph", name: "وحدة الابراق" },
      ]
    },
    // العمود 2: شعبة المتابعة المركزية
    {
      id: "branch_central",
      name: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد",
      head: "السيد حازم عامر جعفر",
      description: "المتابعة الميدانية والمركزية للنشاطات والخطط التوزيعية في مقر الشركة وهيأة توزيع بغداد والمحطات والمستودعات ومتابعة تنفيذ التوجيهات الوزارية والإدارية.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_general_hq", name: "وحدة المتابعة العامة في مقر الشركة" },
        { id: "u_tech_baghdad", name: "وحدة المتابعة الفنية لهيأة توزيع بغداد" },
        { id: "u_elec_stations", name: "وحدة متابعة محطات الكهرباء" },
        { id: "u_depots_private_trans", name: "وحدة متابعة المستودعات والشركات الناقلة الاهلية" },
        { id: "u_transport_cabling", name: "وحدة متابعة نشاط النقل والتكبيل" },
      ]
    },
    // العمود 3: شعبة متابعة الحوضيات
    {
      id: "branch_tankers",
      name: "شعبة متابعة الحوضيات",
      head: "السيد محمد أحمد كاظم",
      description: "متابعة وإدارة أسطول الحوضيات النفطية الحكومية والأهلية، ومراقبة مسارات النقل والتفريغ ومعالجة المخالفات وتطبيق قيود وضع ورفع المنع.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_tankers_baghdad", name: "وحدة متابعة الحوضيات / بغداد-كركوك - ديالى -واسط" },
        { id: "u_tankers_middle", name: "وحدة متابعة الحوضيات/الفرات الاوسط" },
        { id: "u_tankers_south", name: "وحدة متابعة الحوضيات / الجنوبية" },
        { id: "u_tankers_west", name: "وحدة متابعة الحوضيات / الغربية" },
        { id: "u_archive_mgmt", name: "وحدة إدارة الارشفة" },
      ]
    },
    // العمود 4: شعبة النقل الأهلي
    {
      id: "branch_private_trans",
      name: "شعبة النقل الاهلي",
      head: "السيد ياسر مهدي صادق",
      description: "تنظيم ومتابعة عمل الشركات والخطوط الأهلية المتعاقدة لنقل المشتقات النفطية، وتدقيق الاعتماديات ورخص السائقين والحوضيات وتطبيق ضوابط السلامة.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_loading_sites", name: "وحدة متابعة مواقع التحميل والتفريغ" },
        { id: "u_admin", name: "وحدة الادارة" },
        { id: "u_ban_remove_ban", name: "وحدة منع ورفع المنع الخاصة بالسائقين والحوضيات" },
        { id: "u_accreditation", name: "وحدة الاعتمادية" },
      ]
    },
    // العمود 5: شعبة متابعة فروع الفرات الأوسط
    {
      id: "branch_middle_euph",
      name: "شعبة متابعة فروع الفرات الاوسط",
      head: "السيد محمد محسن هاشم",
      description: "متابعة المواقف التوزيعية والمستودعات والمحطات في محافظات الفرات الأوسط (النجف، كربلاء، بابل، الديوانية، المثنى) والتنسيق اليومي لإدارة الأزمات والزيارات الدينية المليونية.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_depots_middle", name: "وحدة متابعة المستودعات" },
        { id: "u_tech_middle", name: "وحدة المتابعة الفنية لهيأة توزيع الفرات الاوسط" },
      ]
    },
    // العمود 6: شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى
    {
      id: "branch_western",
      name: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى",
      head: "السيد علي جبار سلمان",
      description: "متابعة الأنشطة التوزيعية والمستودعات ومحطات الوقود في نينوى، صلاح الدين، الأنبار، وفرعي كركوك وديالى وتأمين احتياجات المحافظات المحررة ومشاريع الإعمار.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_depots_western", name: "وحدة المستودعات والشركات الناقلة الاهلية" },
        { id: "u_tech_western", name: "وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربيه وفرعي كركوك وديالى" },
      ]
    },
    // العمود 7: شعبة متابعة المنطقة الجنوبية وفرع واسط
    {
      id: "branch_southern",
      name: "شعبة متابعة المنطقة الجنوبية وفرع واسط",
      head: "السيد محمد رضى فاضل",
      description: "متابعة الحركة التوزيعية والمستودعات ومحطات الوقود في البصرة، ميسان، ذي قار، وفرع واسط والمنافذ الحدودية وموانئ التصدير والاستيراد وحركة الأنابيب.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_depots_southern", name: "وحدة متابعة المستودعات" },
        { id: "u_tech_southern", name: "وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط" },
      ]
    },
    // العمود 8 (اليسار): شعبة المتابعة اللوجستية
    {
      id: "branch_logistics",
      name: "شعبة المتابعة اللوجستية",
      head: "السيد حيدر رحمن خليف",
      description: "المتابعة اللوجستية المتكاملة، التحول الرقمي والأنظمة الإلكترونية، متابعة اللجان التحقيقية، إدارة البريد والمراسلات، والتنسيق اللوجستي لمشاريع القسم ومبادرات التطوير.",
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: [
        { id: "u_committees_invest", name: "وحدة متابعة اللجان التحقيقية" },
        { id: "u_tech_tankers", name: "وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات" },
        { id: "u_correspondence", name: "وحدة متابعة اجابات المراسلات" },
      ]
    },
  ]
});

