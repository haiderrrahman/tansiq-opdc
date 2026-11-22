import { loadXLSX } from '@/lib/lazyLibs';
import { extractDocxXml } from './docxReports';
import type * as XLSX from 'xlsx';

export interface HseMetricValue {
  company: string;
  contractor: string;
  total: string;
}

export interface HseMetricDef {
  key: string;
  page: 1 | 2 | 3 | 5;
  sectionTitleAr?: string;
  sectionTitleEn?: string;
  showColumnsHeader?: boolean;
  labelAr: string;
  labelEn: string;
  aliases?: string[];
}

export interface HseFireRow {
  seq: string;
  company: string;
  fireDate: string;
  fireLocation: string;
  fireCause: string;
  fireDesc: string;
  extinguishingMaterials: string;
  damages: string;
  safetyEquipRatio: string;
  humanCasualties: string;
  recommendations: string;
}

export interface HseWorkInjuryRow {
  seq: string;
  company: string;
  accidentDate: string;
  causeAndDesc: string;
  accidentLocation: string;
  damages: string;
  injuredName: string;
  injuryType: string;
  injuryBodyPart: string;
  lostDays: string;
  recommendations: string;
}

export interface HsePipelineIncidentRow {
  seq: string;
  pipelineName: string;
  productType: string;
  incidentDate: string;
  incidentLocation: string;
  incidentType: string;
  spilledQtyBarrels: string;
  pollutionAreaM2: string;
  repairDate: string;
  proceduresTaken: string;
}

export interface HseAttachedFileInfo {
  fileName: string;
  detectedPages: number[];
  pageLabel: string;
  attachedAt: string;
  imageUrl?: string;
  fileSize?: string;
}

export interface HseMonthlyReportData {
  monthKey: string;
  companyName: string;
  monthLabelAr: string;
  yearLabel: string;
  metrics: Record<string, HseMetricValue>;
  significantEventsNotes: string;
  safetyNotes: string;
  occupationalHealthNotes: string;
  ohsDeptHeadName: string;
  areaDeptManagerNamePage4: string;
  envDeptHeadName: string;
  areaDeptManagerNamePage5: string;
  firesRows: HseFireRow[];
  workInjuriesRows: HseWorkInjuryRow[];
  pipelineIncidentsRows: HsePipelineIncidentRow[];
  memoTo: string;
  memoSubject: string;
  memoBody: string;
  memoManagerName: string;
  memoDivisionHeadName: string;
  memoPreparedBy: string;
  memoDate: string;
  completedPages: number[]; // 1..8 (and 9 for memo)
  attachedFiles: HseAttachedFileInfo[];
  updatedAt?: string;
  updatedBy?: string;
}

export const HSE_METRICS_DEFINITIONS: HseMetricDef[] = [
  // ================= PAGE 1 =================
  {
    key: 'emp_count',
    page: 1,
    sectionTitleAr: '1ـ إحصائية عامة',
    sectionTitleEn: '1 . General Statistics',
    showColumnsHeader: true,
    labelAr: 'عدد العاملين',
    labelEn: 'No. of employees',
    aliases: ['عدد العاملين', 'No. of employees'],
  },
  {
    key: 'month_work_hours',
    page: 1,
    labelAr: 'عدد الساعات العمل خلال هذا الشهر',
    labelEn: 'Total manpower work hours during this month',
    aliases: ['عدد الساعات العمل خلال هذا الشهر', 'عدد ساعات العمل خلال هذا الشهر', 'Total manpower work hours during this month'],
  },
  {
    key: 'accum_work_hours',
    page: 1,
    labelAr: 'عدد ساعات العمل المتراكمة منذ بداية العام',
    labelEn: 'Accumulated manpower work hours during this year',
    aliases: ['عدد ساعات العمل المتراكمة منذ بداية العام', 'Accumulated manpower work hours during this year'],
  },
  {
    key: 'hours_since_last_lti',
    page: 1,
    labelAr: 'عدد ساعات العمل لجميع العاملين منذ آخر إصابة أدت إلى غياب',
    labelEn: 'Total manpower work hours since the last LTI',
    aliases: ['عدد ساعات العمل لجميع العاملين منذ آخر إصابة أدت إلى غياب', 'عدد ساعات العمل لجميع العاملين منذ اخر اصابة ادت الى غياب', 'Total manpower work hours since the last LTI'],
  },
  {
    key: 'fatalities_worksite',
    page: 1,
    sectionTitleAr: '2ـ الإصابات والحوادث خلال الشهر/ خلال العام',
    sectionTitleEn: '2. injuries & Accidents During Month/Year to date',
    showColumnsHeader: true,
    labelAr: 'عدد الوفيات (داخل موقع العمل)',
    labelEn: 'No. of fatalities (inside work site)',
    aliases: ['عدد الوفيات (داخل موقع العمل)', 'No. of fatalities (inside work site)'],
  },
  {
    key: 'fatalities_road',
    page: 1,
    labelAr: 'عدد الوفيات (نتيجة حادث طريق)',
    labelEn: 'No. of fatalities (by road accidents)',
    aliases: ['عدد الوفيات (نتيجة حادث طريق)', 'No. of fatalities (by road accidents)'],
  },
  {
    key: 'lti_injuries',
    page: 1,
    labelAr: 'عدد الإصابات المهنية بوقت ضائع',
    labelEn: 'No. of LTI injuries',
    aliases: ['عدد الإصابات المهنية بوقت ضائع', 'No. of LTI injuries'],
  },
  {
    key: 'lti_fr',
    page: 1,
    labelAr: 'معدل تكرار الحوادث (*)',
    labelEn: 'LTI frequency rate (LTI FR) (*)',
    aliases: ['معدل تكرار الحوادث (*)', 'معدل تكرار الحوادث', 'LTI frequency rate'],
  },
  {
    key: 'lti_sr',
    page: 1,
    labelAr: 'معدل شدة الحوادث (*)',
    labelEn: 'LTI Severity rate (LTI SR) (*)',
    aliases: ['معدل شدة الحوادث (*)', 'معدل شدة الحوادث', 'LTI Severity rate'],
  },
  {
    key: 'fao_injuries',
    page: 1,
    labelAr: 'عدد الإصابات التي تستدعي إسعافات أولية',
    labelEn: 'NO. of first aid only injuries (FAO)',
    aliases: ['عدد الإصابات التي تستدعي إسعافات أولية', 'NO. of first aid only injuries'],
  },
  {
    key: 'mto_injuries',
    page: 1,
    labelAr: 'عدد الإصابات التي تستدعي معالجة طبية',
    labelEn: 'No. of medical treatment injuries (MTO)',
    aliases: ['عدد الإصابات التي تستدعي معالجة طبية', 'No. of medical treatment injuries'],
  },
  {
    key: 'rwc_injuries',
    page: 1,
    labelAr: 'عدد الإصابات التي تستدعي القيام بأعمال ذات قدرة محدودة',
    labelEn: '',
    aliases: ['عدد الإصابات التي تستدعي القيام بأعمال ذات قدرة محدودة'],
  },
  {
    key: 'trir_rate',
    page: 1,
    labelAr: 'معدل الإصابات المسجلة (*)',
    labelEn: '',
    aliases: ['معدل الإصابات المسجلة (*)', 'معدل الإصابات المسجلة'],
  },
  {
    key: 'occ_illness_lti',
    page: 1,
    labelAr: 'عدد الأمراض المهنية بالعمل بوقت ضائع',
    labelEn: '',
    aliases: ['عدد الأمراض المهنية بالعمل بوقت ضائع'],
  },

  // ================= PAGE 2 =================
  {
    key: 'occ_illness_no_lti',
    page: 2,
    labelAr: 'عدد الأمراض المهنية بالعمل بدون وقت ضائع',
    labelEn: 'No. of occupational illness without lost time',
    aliases: ['عدد الأمراض المهنية بالعمل بدون وقت ضائع', 'No. of occupational illness without lost time'],
  },
  {
    key: 'road_injuries_lti',
    page: 2,
    labelAr: 'عدد إصابات الطريق بوقت ضائع',
    labelEn: 'No. of roads injuries with LTI',
    aliases: ['عدد إصابات الطريق بوقت ضائع', 'No. of roads injuries with LTI'],
  },
  {
    key: 'sick_leave',
    page: 2,
    labelAr: 'عدد الإجازات المرضية لجميع العاملين بالموقع',
    labelEn: 'No. of sick leave',
    aliases: ['عدد الإجازات المرضية لجميع العاملين بالموقع', 'No. of sick leave'],
  },
  {
    key: 'periodic_med_exam',
    page: 2,
    labelAr: 'عدد العاملين الذين تم إجراء الفحص الطبي الدوري لهم',
    labelEn: 'No. of employees who was conducted periodic medical examination them',
    aliases: ['عدد العاملين الذين تم إجراء الفحص الطبي الدوري لهم', 'No. of employees who was conducted periodic medical examination them'],
  },
  {
    key: 'minor_fires',
    page: 2,
    labelAr: 'عدد الحرائق المحدودة',
    labelEn: 'No. of fire incidents accidents',
    aliases: ['عدد الحرائق المحدودة', 'No. of fire incidents accidents'],
  },
  {
    key: 'major_fires',
    page: 2,
    labelAr: 'عدد الحرائق الجسيمة',
    labelEn: 'No. of major fire accidents',
    aliases: ['عدد الحرائق الجسيمة', 'No. of major fire accidents'],
  },
  {
    key: 'explosions',
    page: 2,
    labelAr: 'عدد الانفجارات',
    labelEn: 'No. of Explosion',
    aliases: ['عدد الانفجارات', 'No. of Explosion'],
  },
  {
    key: 'near_miss_total',
    page: 2,
    sectionTitleAr: '3ـ عدد المخاطر الكامنة',
    sectionTitleEn: 'Potential Hazard Reports',
    showColumnsHeader: true,
    labelAr: 'عدد المخاطر الكامنة خلال هذا الشهر / العام',
    labelEn: 'Total No. of near miss reports during this month / year to date',
    aliases: ['عدد المخاطر الكامنة خلال هذا الشهر / العام', 'Total No. of near miss reports during this month'],
  },
  {
    key: 'unsafe_acts',
    page: 2,
    labelAr: 'عدد الأفعال الغير آمنة خلال الشهر',
    labelEn: 'No. of unsafe acts during this month',
    aliases: ['عدد الأفعال الغير آمنة خلال الشهر', 'No. of unsafe acts during this month'],
  },
  {
    key: 'unsafe_conditions',
    page: 2,
    labelAr: 'عدد الظروف الغير آمنة خلال الشهر',
    labelEn: 'No. of unsafe conditions during this month',
    aliases: ['عدد الظروف الغير آمنة خلال الشهر', 'No. of unsafe conditions during this month'],
  },
  {
    key: 'near_miss_corrected',
    page: 2,
    labelAr: 'عدد المخاطر الكامنة التي تم تصحيحها خلال شهر',
    labelEn: 'Total No. of near miss reports corrected & closed this month',
    aliases: ['عدد المخاطر الكامنة التي تم تصحيحها خلال شهر', 'Total No. of near miss reports corrected'],
  },
  {
    key: 'near_miss_uncorrected',
    page: 2,
    labelAr: 'عدد المخاطر الكامنة التي لم يتم تصحيحها خلال شهر',
    labelEn: 'Total No. of near miss reports uncorrected year to date',
    aliases: ['عدد المخاطر الكامنة التي لم يتم تصحيحها خلال شهر', 'Total No. of near miss reports uncorrected'],
  },
  {
    key: 'near_miss_rate',
    page: 2,
    labelAr: 'عدد المخاطر الكامنة للشهر (*)',
    labelEn: 'near miss reports rate (*)',
    aliases: ['عدد المخاطر الكامنة للشهر (*)', 'near miss reports rate'],
  },
  {
    key: 'safety_meetings',
    page: 2,
    sectionTitleAr: '4ــ الأنشطة خلال الشهر / خلال العام',
    sectionTitleEn: '4 – Activitiies during this month / year to date',
    showColumnsHeader: true,
    labelAr: 'عدد اجتماعات السلامة الأسبوعية',
    labelEn: 'No. of safety meeting',
    aliases: ['عدد اجتماعات السلامة الأسبوعية', 'No. of safety meeting'],
  },
  {
    key: 'safety_inspections',
    page: 2,
    labelAr: 'عدد جولات التفتيش',
    labelEn: 'No. of safety incpection',
    aliases: ['عدد جولات التفتيش', 'No. of safety incpection', 'No. of safety inspection'],
  },
  {
    key: 'top_mgmt_visits',
    page: 2,
    labelAr: 'عدد زيارات الإدارة العليا لمواقع العمل',
    labelEn: 'Top management visits made to work locations',
    aliases: ['عدد زيارات الإدارة العليا لمواقع العمل', 'Top management visits made to work'],
  },
  {
    key: 'safety_audits',
    page: 2,
    labelAr: 'عدد المراجعات',
    labelEn: 'No safety audits',
    aliases: ['عدد المراجعات', 'No safety audits'],
  },
  {
    key: 'risk_assessments',
    page: 2,
    labelAr: 'عدد إجراءات تقييم المخاطر',
    labelEn: 'Risk assessment (RA)',
    aliases: ['عدد إجراءات تقييم المخاطر', 'Risk assessment (RA)'],
  },
  {
    key: 'emergency_drills',
    page: 2,
    labelAr: 'عدد التجارب الوهمية لحالات الطوارئ',
    labelEn: 'No of emergency drills',
    aliases: ['عدد التجارب الوهمية لحالات الطوارئ', 'No of emergency drills'],
  },
  {
    key: 'training_sessions',
    page: 2,
    labelAr: 'عدد المحاضرات التدريبية خلال الشهر',
    labelEn: 'No of training sessions during this month',
    aliases: ['عدد المحاضرات التدريبية خلال الشهر', 'No of training sessions during this month'],
  },

  // ================= PAGE 3 =================
  {
    key: 'ohs_training_topics',
    page: 3,
    labelAr: 'عدد موضوعات السلامة والصحة المهنية التي تم التدريب عليها',
    labelEn: 'No. of OH & S training topics',
    aliases: ['عدد موضوعات السلامة والصحة المهنية التي تم التدريب عليها', 'No. of OH & S training topics'],
  },
  {
    key: 'ohs_trainees',
    page: 3,
    labelAr: 'عدد المتدربين على موضوعات السلامة والصحة المهنية',
    labelEn: 'No. of OH & S trainees on OH & S topics',
    aliases: ['عدد المتدربين على موضوعات السلامة والصحة المهنية', 'No. of OH & S trainees'],
  },
  {
    key: 'training_hours',
    page: 3,
    labelAr: 'عدد ساعات التدريب خلال هذا الشهر',
    labelEn: 'No. of training hours during this month',
    aliases: ['عدد ساعات التدريب خلال هذا الشهر', 'No. of training hours during this month'],
  },
  {
    key: 'hot_work_permits',
    page: 3,
    labelAr: 'عدد تصاريح العمل الحار',
    labelEn: 'No. of hot work permit',
    aliases: ['عدد تصاريح العمل الحار', 'No. of hot work permit'],
  },
  {
    key: 'cold_work_permits',
    page: 3,
    labelAr: 'عدد تصاريح العمل البارد',
    labelEn: 'No. of cold work permit',
    aliases: ['عدد تصاريح العمل البارد', 'No. of cold work permit'],
  },
  {
    key: 'confined_space_certs',
    page: 3,
    labelAr: 'عدد تصاريح الدخول إلى الأماكن المحصورة',
    labelEn: 'No. of confined space entry certificates',
    aliases: ['عدد تصاريح الدخول إلى الأماكن المحصورة', 'No. of confined space entry certificates'],
  },
  {
    key: 'car_accidents',
    page: 3,
    sectionTitleAr: '5ـ سلامة النقل على الطريق',
    sectionTitleEn: '5 – transport safety on the road',
    showColumnsHeader: true,
    labelAr: 'عدد حوادث السيارات',
    labelEn: 'No. of car accidents',
    aliases: ['عدد حوادث السيارات', 'No. of car accidents'],
  },
  {
    key: 'car_accidents_fr',
    page: 3,
    labelAr: 'معدل تكرار حوادث السيارات(*)',
    labelEn: 'Car accidents frequency rate',
    aliases: ['معدل تكرار حوادث السيارات(*)', 'معدل تكرار حوادث السيارات', 'Car accidents frequency rate'],
  },
  {
    key: 'total_cars',
    page: 3,
    labelAr: 'عدد السيارات (الخفيفة والثقيلة)',
    labelEn: 'Total number of cars (light & heavy)',
    aliases: ['عدد السيارات (الخفيفة والثقيلة)', 'Total number of cars (light & heavy)'],
  },
  {
    key: 'km_passengers',
    page: 3,
    labelAr: 'عدد الكيلومترات المقطوعة بواسطة السيارات (لنقل الأشخاص)',
    labelEn: 'No. of kilometers covers by cars (*)',
    aliases: ['عدد الكيلومترات المقطوعة بواسطة السيارات (لنقل الأشخاص)', 'لنقل الأشخاص', 'لنقل الاشخاص'],
  },
  {
    key: 'km_cargo',
    page: 3,
    labelAr: 'عدد الكيلومترات المقطوعة بواسطة السيارات (لنقل الأحمال)',
    labelEn: 'No. of kilometers covers by cars (*)',
    aliases: ['عدد الكيلومترات المقطوعة بواسطة السيارات (لنقل الأحمال)', 'لنقل الأحمال', 'لنقل الاحمال'],
  },
  {
    key: 'cars_maintained',
    page: 3,
    labelAr: 'عدد السيارات التي تم عمل صيانة دورية لها',
    labelEn: 'No of cars with maintenance records',
    aliases: ['عدد السيارات التي تم عمل صيانة دورية لها', 'No of cars with maintenance records'],
  },
  {
    key: 'cars_checklists',
    page: 3,
    labelAr: 'عدد السيارات التي تم استخدام قائمة التفتيش لها',
    labelEn: 'No of cars with inspection checklists records',
    aliases: ['عدد السيارات التي تم استخدام قائمة التفتيش لها', 'No of cars with inspection checklists records'],
  },
  {
    key: 'total_drivers',
    page: 3,
    labelAr: 'عدد السائقين',
    labelEn: 'Total number of drivers',
    aliases: ['عدد السائقين', 'Total number of drivers'],
  },
  {
    key: 'drivers_med_check',
    page: 3,
    labelAr: 'عدد السائقين الذين وقع عليهم الكشف الطبي الدوري الكامل',
    labelEn: 'Drivers completed periodical medical check',
    aliases: ['عدد السائقين الذين وقع عليهم الكشف الطبي الدوري الكامل', 'Drivers completed periodical medical check'],
  },
  {
    key: 'drivers_drug_test',
    page: 3,
    labelAr: 'عدد السائقين الذين وقع عليهم كشف المخدرات والكحوليات العشوائي',
    labelEn: 'No of drivers who made random drugs & alcohols test',
    aliases: ['عدد السائقين الذين وقع عليهم كشف المخدرات والكحوليات العشوائي', 'No of drivers who made random drugs'],
  },
  {
    key: 'drivers_defensive_driving',
    page: 3,
    labelAr: 'عدد السائقين الذين تم تدريبهم على مبادئ القيادة الدفاعية',
    labelEn: 'Undergoes defensive driving training',
    aliases: ['عدد السائقين الذين تم تدريبهم على مبادئ القيادة الدفاعية', 'Undergoes defensive driving training'],
  },

  // ================= PAGE 5 =================
  {
    key: 'fuel_consumed',
    page: 5,
    sectionTitleAr: '6 . الأنشطة المؤثرة على البيئة',
    sectionTitleEn: '6 – Environentdata',
    showColumnsHeader: true,
    labelAr: 'كمية الوقود المستهلك (لتر)',
    labelEn: 'Fuel consumed (LTR)',
    aliases: ['كمية الوقود المستهلك (لتر)', 'كمية الوقود المستهلك', 'Fuel consumed (LTR)'],
  },
  {
    key: 'chemicals_used',
    page: 5,
    labelAr: 'كمية المواد الكيمياوية المستخدمة في العمليات (طن)',
    labelEn: 'Chemicals / minerals used for operation (TON)',
    aliases: ['كمية المواد الكيمياوية المستخدمة في العمليات (طن)', 'Chemicals / minerals used for operation'],
  },
  {
    key: 'fresh_water',
    page: 5,
    labelAr: 'كمية الماء الصافي المستهلكة (لتر)',
    labelEn: 'Fresh water consumed (LTR)',
    aliases: ['كمية الماء الصافي المستهلكة (لتر)', 'Fresh water consumed (LTR)'],
  },
  {
    key: 'treated_water',
    page: 5,
    labelAr: 'كمية المياه المطروحة بعد المعالجة (متر مكعب)',
    labelEn: 'Water disposed after treatment (m3)',
    aliases: ['كمية المياه المطروحة بعد المعالجة (متر مكعب)', 'Water disposed after treatment'],
  },
  {
    key: 'electricity_consumed',
    page: 5,
    labelAr: 'الكهرباء المستهلكة (كيلو واط /ساعة)',
    labelEn: 'Electricity consumed (kw/hr)',
    aliases: ['الكهرباء المستهلكة (كيلو واط /ساعة)', 'Electricity consumed (kw/hr)'],
  },
  {
    key: 'non_haz_waste_gen',
    page: 5,
    labelAr: 'النفايات غير الخطرة المتولدة (طن)',
    labelEn: 'Non hazardous waste generated (TON)',
    aliases: ['النفايات غير الخطرة المتولدة (طن)', 'Non hazardous waste generated (TON)'],
  },
  {
    key: 'non_haz_waste_disp',
    page: 5,
    labelAr: 'النفايات غير الخطرة المطروحة (طن)',
    labelEn: 'Non hazardous waste disposed (TON)',
    aliases: ['النفايات غير الخطرة المطروحة (طن)', 'Non hazardous waste disposed'],
  },
  {
    key: 'haz_waste_disp',
    page: 5,
    labelAr: 'النفايات الخطرة المطروحة (طن)',
    labelEn: 'NON hazardous waste generated (TON)',
    aliases: ['النفايات الخطرة المطروحة (طن)'],
  },
  {
    key: 'haz_waste_gen',
    page: 5,
    labelAr: 'النفايات الخطرة الناتجة (طن)',
    labelEn: 'Hazardous waste generated (TON)',
    aliases: ['النفايات الخطرة الناتجة (طن)', 'Hazardous waste generated (TON)'],
  },
  {
    key: 'spills_qty',
    page: 5,
    labelAr: 'كمية الانسكابات (نفط/مواد كيمياوية) (لتر) (كغم)',
    labelEn: 'No of spills (oil/chemical) (LTR) or (KG)',
    aliases: ['كمية الانسكابات (نفط/مواد كيمياوية)', 'No of spills (oil/chemical)'],
  },
  {
    key: 'contaminated_area',
    page: 5,
    labelAr: 'حجم المساحة الملوثة بسبب الانسكابات (نفط/مواد كيمياوية) متر',
    labelEn: 'Contaminated area due to spills (oil/chemical) (m3)',
    aliases: ['حجم المساحة الملوثة بسبب الانسكابات', 'Contaminated area due to spills'],
  },
  {
    key: 'env_studies',
    page: 5,
    labelAr: 'عدد الدراسات البيئية (شهريا)',
    labelEn: 'No of Environmental studies (monthly)',
    aliases: ['عدد الدراسات البيئية (شهريا)', 'No of Environmental studies'],
  },
  {
    key: 'env_measuring_devices',
    page: 5,
    labelAr: 'عدد القياسات البيئية المقاسة بالأجهزة',
    labelEn: 'No of calibrated environmental measuring devices',
    aliases: ['عدد القياسات البيئية المقاسة بالأجهزة', 'No of calibrated environmental measuring devices'],
  },
];

const ARABIC_MONTH_NAMES: Record<string, string> = {
  '01': 'كانون الثاني',
  '02': 'شباط',
  '03': 'آذار',
  '04': 'نيسان',
  '05': 'أيار',
  '06': 'حزيران',
  '07': 'تموز',
  '08': 'آب',
  '09': 'أيلول',
  '10': 'تشرين الأول',
  '11': 'تشرين الثاني',
  '12': 'كانون الأول',
};

export function getMonthArabicName(monthKey: string): { monthName: string; year: string } {
  if (!monthKey || !monthKey.includes('-')) {
    return { monthName: 'تشرين الأول', year: '2026' };
  }
  const [y, m] = monthKey.split('-');
  return {
    monthName: ARABIC_MONTH_NAMES[m.padStart(2, '0')] || m,
    year: y || '2026',
  };
}

export function createEmptyHseReportData(monthKey: string): HseMonthlyReportData {
  const { monthName, year } = getMonthArabicName(monthKey);
  const metrics: Record<string, HseMetricValue> = {};
  HSE_METRICS_DEFINITIONS.forEach((def) => {
    metrics[def.key] = { company: '', contractor: '', total: '' };
  });

  return {
    monthKey,
    companyName: 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي',
    monthLabelAr: monthName,
    yearLabel: year,
    metrics,
    significantEventsNotes: '',
    safetyNotes: '',
    occupationalHealthNotes: '',
    ohsDeptHeadName: '',
    areaDeptManagerNamePage4: '',
    envDeptHeadName: 'حيدر هادي طعمة',
    areaDeptManagerNamePage5: 'علي صباح حسن',
    firesRows: [
      {
        seq: '',
        company: 'لا يوجد',
        fireDate: 'لا يوجد',
        fireLocation: 'لا يوجد',
        fireCause: 'لا يوجد',
        fireDesc: 'لا يوجد',
        extinguishingMaterials: 'لا يوجد',
        damages: 'لا يوجد',
        safetyEquipRatio: 'لا يوجد',
        humanCasualties: 'لا يوجد',
        recommendations: 'لا يوجد',
      },
    ],
    workInjuriesRows: [
      {
        seq: '',
        company: 'لا يوجد',
        accidentDate: 'لا يوجد',
        causeAndDesc: 'لا يوجد',
        accidentLocation: 'لا يوجد',
        damages: 'لا يوجد',
        injuredName: 'لا يوجد',
        injuryType: 'لا يوجد',
        injuryBodyPart: 'لا يوجد',
        lostDays: 'لا يوجد',
        recommendations: 'لا يوجد',
      },
    ],
    pipelineIncidentsRows: [
      {
        seq: '',
        pipelineName: 'لا يوجد',
        productType: 'لا يوجد',
        incidentDate: 'لا يوجد',
        incidentLocation: 'لا يوجد',
        incidentType: 'لا يوجد',
        spilledQtyBarrels: 'لا يوجد',
        pollutionAreaM2: 'لا يوجد',
        repairDate: 'لا يوجد',
        proceduresTaken: 'لا يوجد',
      },
    ],
    memoTo: 'قسم البيئة المركزي',
    memoSubject: 'تقرير الأداء الشهري للصحة والسلامة والبيئة HSE',
    memoBody: `نرافق لكم طيا تقرير الأداء الشهري للصحة والسلامة والبيئة لشهر (${monthName} / ${year}) والخاص بقسمنا بشكل جدول وحسب طلبكم .`,
    memoManagerName: 'علي صباح حسن',
    memoDivisionHeadName: 'علي جبار',
    memoPreparedBy: 'حيدر هادي',
    memoDate: `${year}-11-09`,
    completedPages: [],
    attachedFiles: [],
  };
}

/**
 * البيانات الرسمية المعبأة لشهر تشرين الأول 2026 (2026-10) المطابقة لملفات الـ Word والصور الـ 8 المرفقة
 */
export function getOctober2026OfficialHseData(): HseMonthlyReportData {
  const base = createEmptyHseReportData('2026-10');
  const totalValues: Record<string, string> = {
    // Page 1
    emp_count: '70',
    month_work_hours: '8,402',
    accum_work_hours: '94,116',
    hours_since_last_lti: '94.116',
    fatalities_worksite: 'لا يوجد',
    fatalities_road: 'لا يوجد',
    lti_injuries: 'لا يوجد',
    lti_fr: '',
    lti_sr: '',
    fao_injuries: 'لا يوجد',
    mto_injuries: 'لا يوجد',
    rwc_injuries: 'لا يوجد',
    trir_rate: '',
    occ_illness_lti: 'لا يوجد',
    // Page 2
    occ_illness_no_lti: 'لا يوجد',
    road_injuries_lti: 'لا يوجد',
    sick_leave: '2',
    periodic_med_exam: 'لا يوجد',
    minor_fires: 'لا يوجد',
    major_fires: 'لا يوجد',
    explosions: 'لا يوجد',
    near_miss_total: 'لا يوجد',
    unsafe_acts: 'لا يوجد',
    unsafe_conditions: 'لا يوجد',
    near_miss_corrected: 'لا يوجد',
    near_miss_uncorrected: 'لا يوجد',
    near_miss_rate: '',
    safety_meetings: 'لا يوجد',
    safety_inspections: 'لا يوجد',
    top_mgmt_visits: 'لا يوجد',
    safety_audits: 'لا يوجد',
    risk_assessments: 'لا يوجد',
    emergency_drills: 'لا يوجد',
    training_sessions: 'لا يوجد',
    // Page 3
    ohs_training_topics: 'لا يوجد',
    ohs_trainees: 'لا يوجد',
    training_hours: 'لا يوجد',
    hot_work_permits: 'لا يوجد',
    cold_work_permits: 'لا يوجد',
    confined_space_certs: 'لا يوجد',
    car_accidents: 'لا يوجد',
    car_accidents_fr: '',
    total_cars: '6',
    km_passengers: '6,611',
    km_cargo: 'لا يوجد',
    cars_maintained: '6',
    cars_checklists: 'لا يوجد',
    total_drivers: '6',
    drivers_med_check: 'لا يوجد',
    drivers_drug_test: 'لا يوجد',
    drivers_defensive_driving: 'لا يوجد',
    // Page 5
    fuel_consumed: 'بنزين /385 غاز LPG/914',
    chemicals_used: 'لا يوجد',
    fresh_water: 'لا يوجد عداد',
    treated_water: 'لا يوجد',
    electricity_consumed: '50.000',
    non_haz_waste_gen: '0.3',
    non_haz_waste_disp: '0.3',
    haz_waste_disp: 'لا يوجد',
    haz_waste_gen: 'لا يوجد',
    spills_qty: 'لا يوجد',
    contaminated_area: 'لا يوجد',
    env_studies: 'لا يوجد',
    env_measuring_devices: 'لا يوجد',
  };

  Object.entries(totalValues).forEach(([k, v]) => {
    base.metrics[k] = { company: '', contractor: '', total: v };
  });

  base.completedPages = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  base.attachedFiles = [
    { fileName: 'جدول رقم 1.docx', detectedPages: [1], pageLabel: 'صفحة 1 من 8 (الإحصائية العامة والإصابات)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 2.docx', detectedPages: [2], pageLabel: 'صفحة 2 من 8 (المخاطر الكامنة والأنشطة)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 3.docx', detectedPages: [3], pageLabel: 'صفحة 3 من 8 (التدريب وسلامة النقل)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 4.docx', detectedPages: [4], pageLabel: 'صفحة 4 من 8 (السلامة والصحة المهنية)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 5.docx', detectedPages: [5], pageLabel: 'صفحة 5 من 8 (الأنشطة المؤثرة على البيئة)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 6.docx', detectedPages: [6], pageLabel: 'صفحة 6 من 8 (حرائق الشركات النفطية)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 7.docx', detectedPages: [7], pageLabel: 'صفحة 7 من 8 (الحوادث وإصابات العمل)', attachedAt: '2026-11-09' },
    { fileName: 'جدول رقم 8.docx', detectedPages: [8], pageLabel: 'صفحة 8 من 8 (حوادث خطوط الأنابيب النفطية)', attachedAt: '2026-11-09' },
    { fileName: 'مذكرة شهر تشرين الاول -2026.docx', detectedPages: [9], pageLabel: 'مذكرة قسم البيئة المركزي', attachedAt: '2026-11-09' },
  ];

  return base;
}

const normText = (s: string) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toLowerCase();

export const PAGE_LABELS: Record<number, string> = {
  1: 'صفحة 1 من 8 (الإحصائية العامة والإصابات)',
  2: 'صفحة 2 من 8 (المخاطر الكامنة والأنشطة)',
  3: 'صفحة 3 من 8 (التدريب وسلامة النقل)',
  4: 'صفحة 4 من 8 (السلامة والصحة المهنية)',
  5: 'صفحة 5 من 8 (الأنشطة المؤثرة على البيئة)',
  6: 'صفحة 6 من 8 (حرائق الشركات النفطية)',
  7: 'صفحة 7 من 8 (الحوادث وإصابات العمل)',
  8: 'صفحة 8 من 8 (حوادث خطوط الأنابيب النفطية)',
  9: 'مذكرة قسم البيئة المركزي',
};

/**
 * قراءة ملف مرفق (Word / Excel / صورة) ودمج بياناته التراكمية مع الموقف الحالي دون مسح الجداول المرفقة سابقاً
 */
export async function parseAndMergeHseFile(
  file: File,
  currentData: HseMonthlyReportData
): Promise<{
  mergedData: HseMonthlyReportData;
  detectedPages: number[];
  summaryMessage: string;
}> {
  const next: HseMonthlyReportData = JSON.parse(JSON.stringify(currentData));
  const detectedPagesSet = new Set<number>();
  const lowerName = file.name.toLowerCase();

  // 1. الكشف المبدئي لرقم الصفحة من اسم الملف (جدول رقم 1..8، جدول 1..8، صفحة 1..8، مذكرة)
  const namePageMatch =
    file.name.match(/(?:جدول|صفحة|صفحه|page)\s*(?:رقم)?\s*([1-8])/i) ||
    file.name.match(/(?:^|\D)([1-8])(?:\.docx|\.xlsx|\.jpg|\.jpeg|\.png)$/i);
  if (namePageMatch) {
    detectedPagesSet.add(parseInt(namePageMatch[1], 10));
  }
  if (file.name.includes('مذكرة') || file.name.includes('مذكره')) {
    detectedPagesSet.add(9);
  }

  // 2. إذا كان الملف صورة (JPEG/PNG/WEBP/GIF) أو PDF
  if (lowerName.match(/\.(jpg|jpeg|png|webp|gif|pdf)$/)) {
    let imageUrl: string | undefined = undefined;
    if (typeof FileReader !== 'undefined' && lowerName.match(/\.(jpg|jpeg|png|webp|gif)$/)) {
      try {
        imageUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      } catch {}
    }

    if (detectedPagesSet.size === 0) {
      // إيجاد أول صفحة غير مكتملة من 1 إلى 8 لإكمالها تلقائياً بالصورة
      for (let p = 1; p <= 8; p++) {
        if (!next.completedPages.includes(p)) {
          detectedPagesSet.add(p);
          break;
        }
      }
      if (detectedPagesSet.size === 0) detectedPagesSet.add(1);
    }

    const pagesArr = Array.from(detectedPagesSet).sort((a, b) => a - b);
    pagesArr.forEach((p) => {
      if (!next.completedPages.includes(p)) next.completedPages.push(p);
    });
    next.completedPages.sort((a, b) => a - b);

    const pageLabel = pagesArr.map((p) => PAGE_LABELS[p] || `صفحة ${p}`).join(' + ');
    next.attachedFiles = [
      ...next.attachedFiles.filter((f) => f.fileName !== file.name),
      {
        fileName: file.name,
        detectedPages: pagesArr,
        pageLabel,
        attachedAt: new Date().toISOString().slice(0, 10),
        imageUrl: imageUrl || undefined,
        fileSize: file.size ? `${(file.size / 1024).toFixed(1)} KB` : undefined,
      },
    ];

    return {
      mergedData: next,
      detectedPages: pagesArr,
      summaryMessage: `تم إرفاق "${file.name}" وإكمال (${pageLabel}) بنجاح (${next.completedPages.filter((p) => p <= 8).length} من 8 جداول مكتملة)`,
    };
  }

  // 3. إذا كان الملف Word (.docx)
  if (lowerName.endsWith('.docx')) {
    const { paragraphs, tables } = await extractDocxXml(file);
    const allText = paragraphs.join(' ') + ' ' + tables.flat(2).join(' ');

    // الكشف عن رقم الصفحة من ترويسة Page X of 8
    for (let p = 1; p <= 8; p++) {
      const re = new RegExp(`Page\\s*${p}\\s*of\\s*8`, 'i');
      if (re.test(allText)) {
        detectedPagesSet.add(p);
      }
    }

    // الكشف من الكلمات المفتاحية الدقيقة
    if (allText.includes('قسم البيئة المركزي') || allText.includes('نرافق لكم طيا')) {
      detectedPagesSet.add(9);
    }
    if (allText.includes('حرائق الشركات النفطية') || allText.includes('تاريخ الحريق')) {
      detectedPagesSet.add(6);
    }
    if (allText.includes('الحوادث وإصابات العمل') || allText.includes('سبب الحادث ووصفه')) {
      detectedPagesSet.add(7);
    }
    if (allText.includes('حوادث خطوط الأنابيب') || allText.includes('اسم الأنبوب')) {
      detectedPagesSet.add(8);
    }
    if (allText.includes('A ) Safety') || allText.includes('Occupational Health') || allText.includes('الصحة المهنية')) {
      detectedPagesSet.add(4);
    }
    if (allText.includes('الأنشطة المؤثرة على البيئة') || allText.includes('Environentdata') || allText.includes('كمية الوقود المستهلك')) {
      detectedPagesSet.add(5);
    }

    const pagesToMatch = Array.from(detectedPagesSet);

    // أ) استخراج ترويسة الشركة والشهر (في صفحة 1)
    if (pagesToMatch.includes(1) || pagesToMatch.length === 0) {
      for (const tbl of tables) {
        for (const row of tbl) {
          const joined = row.join(' ');
          if (joined.includes('اسم الشركة') && joined.includes(':')) {
            const cleaned = joined
              .replace(/Company Name\s*:/gi, '')
              .replace(/اسم الشركة\s*:/g, '')
              .trim();
            if (cleaned) next.companyName = cleaned;
          }
          if (joined.includes('الشهر') && joined.includes(':')) {
            const cleaned = joined
              .replace(/Month\s*:/gi, '')
              .replace(/الشهر\s*:/g, '')
              .trim();
            if (cleaned) next.monthLabelAr = cleaned;
          }
        }
      }
    }

    // ب) مطابقة المؤشرات للصفحات 1، 2، 3، 5 حصراً
    const metricPages = [1, 2, 3, 5];
    const shouldCheckMetrics = pagesToMatch.some((p) => metricPages.includes(p)) || pagesToMatch.length === 0;

    if (shouldCheckMetrics) {
      for (const tbl of tables) {
        for (const row of tbl) {
          if (row.length < 2) continue;
          const firstCell = (row[0] || '').trim();
          const lastCell = (row[row.length - 1] || '').trim();
          const normFirst = normText(firstCell);
          const normLast = normText(lastCell);
          if (!normFirst || normFirst === 'ت' || normFirst === 'لا يوجد') continue;

          for (const def of HSE_METRICS_DEFINITIONS) {
            // تحقق حتمي أن صفحة المؤشر ضمن الصفحات المكتشفة في هذا الملف فقط
            if (pagesToMatch.length > 0 && !pagesToMatch.includes(def.page)) continue;

            const normAr = normText(def.labelAr);
            const normEn = def.labelEn ? normText(def.labelEn) : '';
            const matchedAlias = def.aliases?.some((a) => {
              const na = normText(a);
              return na && (normFirst === na || (normFirst.length > 5 && normFirst.includes(na)) || (normLast && normLast === na));
            });

            const isExactMatch =
              (normAr && (normFirst === normAr || (normFirst.length > 5 && normFirst.includes(normAr)))) ||
              (normEn && normEn.length > 5 && (normLast === normEn || normLast.includes(normEn))) ||
              matchedAlias;

            if (isExactMatch) {
              const totalVal = (row[1] ?? '').trim();
              const contractorVal = row.length >= 4 ? (row[2] ?? '').trim() : '';
              const companyVal = row.length >= 5 ? (row[3] ?? '').trim() : '';

              if (
                totalVal !== 'Total' &&
                totalVal !== 'الكلي' &&
                contractorVal !== 'Contractor' &&
                contractorVal !== 'المقاول'
              ) {
                next.metrics[def.key] = {
                  total: totalVal || next.metrics[def.key]?.total || '',
                  contractor: contractorVal || next.metrics[def.key]?.contractor || '',
                  company: companyVal || next.metrics[def.key]?.company || '',
                };
                detectedPagesSet.add(def.page);
                break;
              }
            }
          }
        }
      }
    }

    // ج) صفحة 4: ملاحظات السلامة والصحة المهنية
    if (pagesToMatch.includes(4)) {
      for (const tbl of tables) {
        for (const row of tbl) {
          const cell = row.join(' ');
          if (cell.includes('Safety') || cell.includes('السلامة')) {
            const afterColon = cell.split(':').slice(1).join(':').trim();
            if (afterColon) next.safetyNotes = afterColon;
          }
          if (cell.includes('Occupational Health') || cell.includes('الصحة المهنية')) {
            const afterColon = cell.split(':').slice(1).join(':').trim();
            if (afterColon) next.occupationalHealthNotes = afterColon;
          }
        }
      }
    }

    // د) صفحة 6: حرائق الشركات النفطية
    if (pagesToMatch.includes(6)) {
      for (const tbl of tables) {
        if (tbl.some((r) => r.some((c) => c.includes('تاريخ الحريق') || c.includes('موقع الحريق')))) {
          const dataRows = tbl.slice(1).filter((r) => r.length >= 5 && !r.some((c) => c.includes('تاريخ الحريق')));
          if (dataRows.length > 0) {
            next.firesRows = dataRows.map((r) => ({
              seq: r[0] || '',
              company: r[1] || 'لا يوجد',
              fireDate: r[2] || 'لا يوجد',
              fireLocation: r[3] || 'لا يوجد',
              fireCause: r[4] || 'لا يوجد',
              fireDesc: r[5] || 'لا يوجد',
              extinguishingMaterials: r[6] || 'لا يوجد',
              damages: r[7] || 'لا يوجد',
              safetyEquipRatio: r[8] || 'لا يوجد',
              humanCasualties: r[9] || 'لا يوجد',
              recommendations: r[10] || 'لا يوجد',
            }));
          }
        }
      }
    }

    // هـ) صفحة 7: الحوادث وإصابات العمل
    if (pagesToMatch.includes(7)) {
      for (const tbl of tables) {
        if (tbl.some((r) => r.some((c) => c.includes('سبب الحادث ووصفه') || c.includes('اسم المصاب')))) {
          const dataRows = tbl.filter(
            (r) =>
              r.length >= 6 &&
              !r.some((c) => c.includes('سبب الحادث ووصفه') || c.includes('اسم المصاب') || c.includes('الإصابات المهنية'))
          );
          if (dataRows.length > 0) {
            next.workInjuriesRows = dataRows.map((r) => ({
              seq: r[0] || '',
              company: r[1] || 'لا يوجد',
              accidentDate: r[2] || 'لا يوجد',
              causeAndDesc: r[3] || 'لا يوجد',
              accidentLocation: r[4] || 'لا يوجد',
              damages: r[5] || 'لا يوجد',
              injuredName: r[6] || 'لا يوجد',
              injuryType: r[7] || 'لا يوجد',
              injuryBodyPart: r[8] || 'لا يوجد',
              lostDays: r[9] || 'لا يوجد',
              recommendations: r[10] || 'لا يوجد',
            }));
          }
        }
      }
    }

    // و) صفحة 8: حوادث خطوط الأنابيب
    if (pagesToMatch.includes(8)) {
      for (const tbl of tables) {
        if (tbl.some((r) => r.some((c) => c.includes('اسم الأنبوب') || c.includes('مساحة التلوث')))) {
          const dataRows = tbl.slice(1).filter((r) => r.length >= 6 && !r.some((c) => c.includes('اسم الأنبوب')));
          if (dataRows.length > 0) {
            next.pipelineIncidentsRows = dataRows.map((r) => ({
              seq: r[0] || '',
              pipelineName: r[1] || 'لا يوجد',
              productType: r[2] || 'لا يوجد',
              incidentDate: r[3] || 'لا يوجد',
              incidentLocation: r[4] || 'لا يوجد',
              incidentType: r[5] || 'لا يوجد',
              spilledQtyBarrels: r[6] || 'لا يوجد',
              pollutionAreaM2: r[7] || 'لا يوجد',
              repairDate: r[8] || 'لا يوجد',
              proceduresTaken: r[9] || 'لا يوجد',
            }));
          }
        }
      }
    }

    // ز) صفحة 9: المذكرة
    if (pagesToMatch.includes(9)) {
      for (const p of paragraphs) {
        if (p.includes('نرافق لكم')) {
          next.memoBody = p.trim();
        }
      }
    }
  } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    // 4. دعم ملفات Excel (.xlsx / .xls)
    const buf = await file.arrayBuffer();
    const XLSX = await loadXLSX();
    const wb = XLSX.read(buf, { type: 'array' });
    wb.SheetNames.forEach((sheetName: string) => {
      const sheet = wb.Sheets[sheetName];
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      for (const row of rows) {
        if (!row || row.length < 2) continue;
        const firstCell = String(row[0] || '').trim();
        const normFirst = normText(firstCell);
        for (const def of HSE_METRICS_DEFINITIONS) {
          const normAr = normText(def.labelAr);
          if (normAr && (normFirst === normAr || normFirst.includes(normAr))) {
            next.metrics[def.key] = {
              total: String(row[1] ?? '').trim() || next.metrics[def.key]?.total || '',
              contractor: String(row[2] ?? '').trim() || next.metrics[def.key]?.contractor || '',
              company: String(row[3] ?? '').trim() || next.metrics[def.key]?.company || '',
            };
            detectedPagesSet.add(def.page);
            break;
          }
        }
      }
    });
  }

  if (detectedPagesSet.size === 0) {
    detectedPagesSet.add(1);
  }

  const pagesArr = Array.from(detectedPagesSet).sort((a, b) => a - b);
  pagesArr.forEach((p) => {
    if (!next.completedPages.includes(p)) {
      next.completedPages.push(p);
    }
  });
  next.completedPages.sort((a, b) => a - b);

  const pageLabel = pagesArr.map((p) => PAGE_LABELS[p] || `صفحة ${p}`).join(' + ');
  next.attachedFiles = [
    ...next.attachedFiles.filter((f) => f.fileName !== file.name),
    {
      fileName: file.name,
      detectedPages: pagesArr,
      pageLabel,
      attachedAt: new Date().toISOString().slice(0, 10),
      fileSize: file.size ? `${(file.size / 1024).toFixed(1)} KB` : undefined,
    },
  ];
  next.updatedAt = new Date().toISOString();

  return {
    mergedData: next,
    detectedPages: pagesArr,
    summaryMessage: `تم إرفاق "${file.name}" ودمج بيانات (${pageLabel}) في الموقف الموحد بنجاح (${next.completedPages.filter((p) => p <= 8).length} من 8 جداول مكتملة)`,
  };
}
