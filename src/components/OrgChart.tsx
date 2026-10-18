"use client";

import React, { useState, useRef, useEffect } from 'react';
import { 
  Building, GitBranch, Users, Download, ZoomIn, ZoomOut, RotateCcw, 
  Search, ShieldCheck, Printer, Check, Monitor, Target, Truck, Car, MapPin, Package, 
  Award, Edit3, Plus, Trash2, Save, RefreshCw, X, ChevronDown, ChevronUp, CheckCircle2, Layers
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { db, auth } from '@/lib/firebase';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { isSupervisoryRole } from '@/lib/departments';

export interface UnitItem {
  id: string;
  name: string;
}

export interface BranchColumn {
  id: string;
  name: string;
  badge?: string;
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
}

export interface OrgChartData {
  title: string;
  verticalUnit?: { id: string; name: string; type?: string };
  verticalUnits?: VerticalUnitItem[];
  branches: BranchColumn[];
}

export const getVerticalUnits = (data?: Partial<OrgChartData> | null): VerticalUnitItem[] => {
  if (data?.verticalUnits && Array.isArray(data.verticalUnits) && data.verticalUnits.length > 0) {
    return data.verticalUnits;
  }
  if (data?.verticalUnit && data.verticalUnit.name) {
    return [
      {
        id: data.verticalUnit.id || 'indep_quality',
        name: data.verticalUnit.name,
        type: data.verticalUnit.type || 'وحدة رأسية مرتبطة بالقسم مباشرة'
      }
    ];
  }
  return [
    {
      id: "indep_quality",
      name: "وحدة الجودة وتقييم الأداء المؤسسي",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة"
    },
    {
      id: "indep_office",
      name: "وحدة المكتب",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة"
    }
  ];
};

// ─── OFFICIAL STRUCTURE MATCHING THE OFFICIAL DOCUMENT EXACTLY ───────────────
export const OFFICIAL_CHART_DATA: OrgChartData = {
  title: "مخطط هيكلة قسم التنسيق والمتابعة المركزي",
  verticalUnit: {
    id: "indep_quality",
    name: "وحدة الجودة وتقييم الأداء المؤسسي",
    type: "وحدة رأسية مرتبطة بالقسم مباشرة"
  },
  verticalUnits: [
    {
      id: "indep_quality",
      name: "وحدة الجودة وتقييم الأداء المؤسسي",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة"
    },
    {
      id: "indep_office",
      name: "وحدة المكتب",
      type: "وحدة رأسية مرتبطة بالقسم مباشرة"
    }
  ],
  branches: [
    // العمود 1 (اليمين)
    {
      id: "branch_admin",
      name: "شعبة الادارة والحاسبة",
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
    // العمود 2
    {
      id: "branch_central",
      name: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد",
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
    // العمود 3
    {
      id: "branch_tankers",
      name: "شعبة متابعة الحوضيات",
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
    // العمود 4
    {
      id: "branch_private_trans",
      name: "شعبة النقل الاهلي",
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
    // العمود 5
    {
      id: "branch_middle_euph",
      name: "شعبة متابعة فروع الفرات الاوسط",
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
    // العمود 6
    {
      id: "branch_western",
      name: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى",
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
    // العمود 7
    {
      id: "branch_southern",
      name: "شعبة متابعة المنطقة الجنوبية وفرع واسط",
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
    // العمود 8 (اليسار)
    {
      id: "branch_logistics",
      name: "شعبة المتابعة اللوجستية",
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
};

export default function OrgChart({ canEdit }: { canEdit?: boolean }) {
  const { user, profile } = useAuth() as any;
  const dbUser = profile || user || {};
  const chartRef = useRef<HTMLDivElement>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Dynamic Chart Data state (stored in Firestore)
  const [chartData, setChartData] = useState<OrgChartData>(OFFICIAL_CHART_DATA);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Edit / Add States
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [newVerticalUnitName, setNewVerticalUnitName] = useState('');
  const [savingChanges, setSavingChanges] = useState(false);

  // Custom Rename Modal State (in place of window.prompt)
  const [renameModal, setRenameModal] = useState<{
    isOpen: boolean;
    type: 'branch' | 'unit' | 'verticalUnit';
    branchId: string;
    unitId?: string;
    currentName: string;
    value: string;
  } | null>(null);

  // فحص الصلاحيات الشامل: الإدارة العليا، مسؤولو الشعب والوحدات، المبرمج، أو أي موظف لديه صلاحية "إضافة وتعديل" على الهيكلية أو تقييم الأداء
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(dbUser?.role);
  const isSupervisory = isSupervisoryRole(dbUser?.role);
  const isUnitManager = [
    'unit_manager', 'deputy_unit_manager', 
    'مسؤول وحدة', 'وكيل مسؤول وحدة', 'وكيل وحدة'
  ].includes(dbUser?.role);
  const isProgrammer = dbUser?.isProgrammer === true || dbUser?.role === 'admin' || profile?.isProgrammer === true;
  const isQualityStaff = Boolean(
    dbUser?.department?.includes('جودة') ||
    dbUser?.department?.includes('تقييم الأداء') ||
    dbUser?.department?.includes('تقييم الاداء') ||
    dbUser?.department?.includes('تقييم') ||
    profile?.department?.includes('جودة') ||
    profile?.department?.includes('تقييم الأداء') ||
    profile?.department?.includes('تقييم الاداء') ||
    profile?.department?.includes('تقييم')
  );
  const hasEditPermission = 
    dbUser?.permissions?.performance_org_chart === 'edit' ||
    dbUser?.permissions?.performance_org_chart === 'view' ||
    dbUser?.permissions?.performance_spss === 'edit' ||
    dbUser?.permissions?.performance_quality === 'edit' ||
    dbUser?.permissions?.performance_staff_directory === 'edit' ||
    dbUser?.permissions?.performance_follow_up === 'edit' ||
    dbUser?.permissions?.org_chart === 'edit';

  const canUserEdit = Boolean(
    canEdit || 
    isLeadership || 
    isProgrammer || 
    isSupervisory || 
    isUnitManager ||
    isQualityStaff ||
    hasEditPermission
  );

  // Listen to Firestore for custom org chart changes + Fetch from Server API
  useEffect(() => {
    let isSubscribed = true;

    // جلب من API الخادم كخط أساس موثوق ومستقر
    fetch('/api/org-chart')
      .then(res => res.json())
      .then(resData => {
        if (!isSubscribed) return;
        if (resData.success && resData.data && Array.isArray(resData.data.branches)) {
          setChartData(resData.data);
          if (!selectedBranchId && resData.data.branches.length > 0) {
            setSelectedBranchId(resData.data.branches[0].id);
          }
        }
      })
      .catch(err => console.warn("API org_chart read warning:", err?.message));

    // الاستماع الفوري والتلقائي لأي تعديلات حية
    const unsub = onSnapshot(doc(db, 'system_settings', 'org_chart'), (snap) => {
      if (!isSubscribed) return;
      if (snap.exists()) {
        const data = snap.data() as OrgChartData;
        if (data && data.branches && Array.isArray(data.branches)) {
          setChartData(data);
          if (!selectedBranchId && data.branches.length > 0) {
            setSelectedBranchId(data.branches[0].id);
          }
        }
      }
    }, (err) => {
      console.warn("Firestore org_chart read warning:", err.message);
    });

    return () => {
      isSubscribed = false;
      unsub();
    };
  }, []);

  // Zoom controls
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.1, 1.5));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.1, 0.6));
  const handleResetZoom = () => setZoomLevel(1);

  // Dynamic Statistics
  const branchesCount = chartData.branches.length;
  const verticalUnitsCount = getVerticalUnits(chartData).length;
  const connectedUnitsCount = chartData.branches.reduce((acc, b) => acc + (b.units?.length || 0), 0);

  // Export PDF with high-fidelity Arabic support (zero letter-spacing, unclipped height)
  const exportPDF = async () => {
    const chart = chartRef.current;
    if (!chart) return;
    setIsExporting(true);

    try {
      const prevTransform = chart.style.transform;
      chart.style.transform = 'scale(1)';

      const canvas = await html2canvas(chart, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#0b1222',
        width: chart.scrollWidth,
        height: chart.scrollHeight,
        windowWidth: chart.scrollWidth + 100,
        windowHeight: chart.scrollHeight + 100,
        onclone: (clonedDoc) => {
          // Force all text in cloned DOM to have letter-spacing: 0px so Arabic letters never disconnect
          const allText = clonedDoc.querySelectorAll('*');
          allText.forEach((el: any) => {
            el.style.letterSpacing = '0px';
          });
        }
      });

      chart.style.transform = prevTransform;

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [canvas.width, canvas.height]
      });

      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
      pdf.save(`مخطط_هيكلة_قسم_التنسيق_والمتابعة_المركزي_${new Date().toISOString().split('T')[0]}.pdf`);
      globalShowAlert("تم تصدير الهيكلية كملف PDF بنجاح عالي الدقة", "success");
    } catch (err) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء تصدير ملف PDF", "error");
    } finally {
      setIsExporting(false);
    }
  };

  // Export Image with high-fidelity Arabic support
  const exportImage = async () => {
    const chart = chartRef.current;
    if (!chart) return;
    setIsExporting(true);

    try {
      const prevTransform = chart.style.transform;
      chart.style.transform = 'scale(1)';

      const canvas = await html2canvas(chart, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#0b1222',
        width: chart.scrollWidth,
        height: chart.scrollHeight,
        windowWidth: chart.scrollWidth + 100,
        windowHeight: chart.scrollHeight + 100,
        onclone: (clonedDoc) => {
          const allText = clonedDoc.querySelectorAll('*');
          allText.forEach((el: any) => {
            el.style.letterSpacing = '0px';
          });
        }
      });

      chart.style.transform = prevTransform;

      const link = document.createElement('a');
      link.download = `مخطط_هيكلة_قسم_التنسيق_والمتابعة_المركزي.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      globalShowAlert("تم تصدير الهيكلية كصورة عالية الدقة بنجاح", "success");
    } catch (err) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء تصدير الصورة", "error");
    } finally {
      setIsExporting(false);
    }
  };

  // Matching search
  const isMatch = (text: string) => {
    if (!searchTerm.trim()) return false;
    return text.toLowerCase().includes(searchTerm.toLowerCase());
  };

  // Save changes to Firestore + Fallback to Server API
  const handleSaveToFirestore = async (updatedData: OrgChartData) => {
    if (!canUserEdit) {
      globalShowAlert("عذراً، ليست لديك صلاحية لتعديل أو حفظ الهيكلية التنظيمية", "warning");
      return;
    }
    setSavingChanges(true);
    const cleanData = JSON.parse(JSON.stringify(updatedData));
    const updaterName = profile?.name || user?.displayName || 'مدير النظام';

    try {
      // 1. محاولة الحفظ المباشر في Firestore
      await setDoc(doc(db, 'system_settings', 'org_chart'), {
        ...cleanData,
        updatedAt: serverTimestamp(),
        updatedBy: updaterName
      });
      setChartData(updatedData);
      globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح", "success");
    } catch (clientErr: any) {
      console.warn("Client Firestore write failed, using server API fallback:", clientErr?.message);
      try {
        // 2. استخدام Server API في حال كان المستخدم موظفاً (لتجاوز قيود القواعد المباشرة بأمان)
        const token = await user?.getIdToken?.() || await auth.currentUser?.getIdToken();
        const res = await fetch('/api/org-chart', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify(cleanData)
        });
        const resData = await res.json();
        if (resData.success) {
          setChartData(updatedData);
          globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح", "success");
        } else {
          throw new Error(resData.error || "فشل الحفظ عبر الخادم");
        }
      } catch (serverErr: any) {
        console.error("Save org chart error:", serverErr);
        globalShowAlert("فشل في حفظ التغييرات بقاعدة البيانات: " + (serverErr?.message || ""), "error");
      }
    } finally {
      setSavingChanges(false);
    }
  };

  // Add a unit to a branch
  const handleAddUnit = () => {
    if (!newUnitName.trim()) {
      globalShowAlert("يرجى كتابة اسم الوحدة", "warning");
      return;
    }
    const bId = selectedBranchId || chartData.branches[0]?.id;
    if (!bId) return;

    const newUnit: UnitItem = {
      id: `u_${Date.now()}`,
      name: newUnitName.trim()
    };

    const updatedBranches = chartData.branches.map(b => {
      if (b.id === bId) {
        return {
          ...b,
          units: [...b.units, newUnit]
        };
      }
      return b;
    });

    const updatedData: OrgChartData = {
      ...chartData,
      branches: updatedBranches
    };

    handleSaveToFirestore(updatedData);
    setNewUnitName('');
  };

  // Delete a unit
  const handleDeleteUnit = (branchId: string, unitId: string, unitName: string) => {
    globalShowConfirm(`هل أنت متأكد من حذف (${unitName}) من الهيكلية؟`, () => {
      const updatedBranches = chartData.branches.map(b => {
        if (b.id === branchId) {
          return {
            ...b,
            units: b.units.filter(u => u.id !== unitId)
          };
        }
        return b;
      });

      handleSaveToFirestore({
        ...chartData,
        branches: updatedBranches
      });
    });
  };

  // Add a new Branch
  const handleAddBranch = () => {
    if (!newBranchName.trim()) {
      globalShowAlert("يرجى كتابة اسم الشعبة الجديدة", "warning");
      return;
    }

    const newBranch: BranchColumn = {
      id: `branch_${Date.now()}`,
      name: newBranchName.trim(),
      colorTheme: {
        headerBg: "bg-slate-800 dark:bg-slate-700",
        headerText: "text-white",
        border: "border-slate-600 dark:border-slate-500",
        unitBg: "bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80",
        unitText: "text-slate-800 dark:text-slate-200",
        lineColor: "border-slate-400 dark:border-slate-500"
      },
      units: []
    };

    const updatedData: OrgChartData = {
      ...chartData,
      branches: [...chartData.branches, newBranch]
    };

    handleSaveToFirestore(updatedData);
    setNewBranchName('');
  };

  // Rename a branch
  const handleStartRenameBranch = (branchId: string, currentName: string) => {
    setRenameModal({
      isOpen: true,
      type: 'branch',
      branchId,
      currentName,
      value: currentName
    });
  };

  // Rename a unit
  const handleStartRenameUnit = (branchId: string, unitId: string, currentName: string) => {
    setRenameModal({
      isOpen: true,
      type: 'unit',
      branchId,
      unitId,
      currentName,
      value: currentName
    });
  };

  // Add a vertical unit
  const handleAddVerticalUnit = () => {
    if (!newVerticalUnitName.trim()) {
      globalShowAlert("يرجى كتابة اسم الوحدة الرأسية", "warning");
      return;
    }

    const newVUnit: VerticalUnitItem = {
      id: `v_unit_${Date.now()}`,
      name: newVerticalUnitName.trim(),
      type: "وحدة رأسية مرتبطة بالقسم مباشرة"
    };

    const currentVUnits = getVerticalUnits(chartData);
    const updatedVUnits = [...currentVUnits, newVUnit];

    const updatedData: OrgChartData = {
      ...chartData,
      verticalUnit: updatedVUnits[0],
      verticalUnits: updatedVUnits
    };

    handleSaveToFirestore(updatedData);
    setNewVerticalUnitName('');
  };

  // Delete a vertical unit
  const handleDeleteVerticalUnit = (unitId: string, unitName: string) => {
    const currentVUnits = getVerticalUnits(chartData);
    if (currentVUnits.length <= 1) {
      globalShowAlert("يجب أن يحتوي المخطط على تشكيل رأسي واحد على الأقل", "warning");
      return;
    }
    globalShowConfirm(`هل أنت متأكد من حذف (${unitName}) من التشكيلات الرأسية؟`, () => {
      const updatedVUnits = currentVUnits.filter(u => u.id !== unitId && u.name !== unitName);
      const updatedData: OrgChartData = {
        ...chartData,
        verticalUnit: updatedVUnits[0] || currentVUnits[0],
        verticalUnits: updatedVUnits
      };
      handleSaveToFirestore(updatedData);
    });
  };

  // Rename the vertical unit
  const handleStartRenameVerticalUnit = (unitId: string, currentName: string) => {
    setRenameModal({
      isOpen: true,
      type: 'verticalUnit',
      branchId: '',
      unitId,
      currentName,
      value: currentName
    });
  };

  // Confirm rename
  const handleConfirmRename = () => {
    if (!renameModal) return;
    const trimmed = renameModal.value.trim();
    if (!trimmed) {
      globalShowAlert("يرجى إدخال اسم صحيح", "warning");
      return;
    }
    if (trimmed === renameModal.currentName) {
      setRenameModal(null);
      return;
    }

    if (renameModal.type === 'branch') {
      const updatedBranches = chartData.branches.map(b => {
        if (b.id === renameModal.branchId) {
          return { ...b, name: trimmed };
        }
        return b;
      });
      handleSaveToFirestore({ ...chartData, branches: updatedBranches });
    } else if (renameModal.type === 'unit') {
      const updatedBranches = chartData.branches.map(b => {
        if (b.id === renameModal.branchId) {
          return {
            ...b,
            units: b.units.map(u => u.id === renameModal.unitId ? { ...u, name: trimmed } : u)
          };
        }
        return b;
      });
      handleSaveToFirestore({ ...chartData, branches: updatedBranches });
    } else if (renameModal.type === 'verticalUnit') {
      const currentVUnits = getVerticalUnits(chartData);
      const updatedVUnits = currentVUnits.map(u => {
        if ((renameModal.unitId && u.id === renameModal.unitId) || (!renameModal.unitId && u.name === renameModal.currentName)) {
          return { ...u, name: trimmed };
        }
        return u;
      });
      handleSaveToFirestore({
        ...chartData,
        verticalUnit: updatedVUnits[0],
        verticalUnits: updatedVUnits
      });
    }

    setRenameModal(null);
  };

  // Reset to Official structure
  const handleResetToOfficial = () => {
    globalShowConfirm("هل تريد بالتأكيد إعادة ضبط الهيكلية إلى الهيكل الرسمي المعتمد في الوثيقة؟", () => {
      handleSaveToFirestore(OFFICIAL_CHART_DATA);
      setIsEditModalOpen(false);
    });
  };

  return (
    <div className="space-y-4" dir="rtl">
      {/* Top Toolbar */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="بحث عن تشكيل، شعبة، أو وحدة..."
            className="w-full h-10 pr-9 pl-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Zoom & Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Edit / Add Button for Authorized Roles */}
          {canUserEdit && (
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition flex items-center gap-1.5 shadow-sm"
              title="تعديل أو إضافة شعب ووحدات على الهيكلية"
            >
              <Edit3 className="w-4 h-4 text-amber-500" />
              <span>تعديل وإضافة على الهيكلية</span>
            </button>
          )}

          {/* Zoom Buttons */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={handleZoomIn}
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 transition"
              title="تكبير"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-xs font-black px-2 text-slate-600 dark:text-slate-300">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              onClick={handleZoomOut}
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 transition"
              title="تصغير"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-300 transition"
              title="إعادة ضبط الحجم"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Export PNG */}
          <button
            onClick={exportImage}
            disabled={isExporting}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-4 h-4 text-teal-500" />
            <span>تصدير صورة</span>
          </button>

          {/* Export PDF */}
          <button
            onClick={exportPDF}
            disabled={isExporting}
            className="px-4 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-lg transition"
          >
            <Download className="w-4 h-4 text-rose-400" />
            <span>تصدير PDF</span>
          </button>
        </div>
      </div>

      {/* Main Canvas Container */}
      <div className="overflow-x-auto custom-scrollbar bg-slate-100/70 dark:bg-[#080d19] rounded-[2.5rem] border border-slate-200 dark:border-slate-800/80 p-6 sm:p-10 shadow-inner">
        <div 
          ref={chartRef}
          id="org-chart-canvas"
          style={{ 
            transform: `scale(${zoomLevel})`, 
            transformOrigin: 'top center',
            letterSpacing: '0px'
          }}
          className="min-w-[1450px] mx-auto p-8 rounded-3xl bg-white dark:bg-[#0b1222] border border-slate-300 dark:border-slate-800 shadow-2xl transition-transform duration-200 text-slate-900 dark:text-white"
        >
          {/* ── 1. TOP HEADER & DIRECTLY CONNECTED VERTICAL UNITS ── */}
          {(() => {
            const vUnits = getVerticalUnits(chartData);
            const rightVUnits = vUnits.filter((_, idx) => idx % 2 === 0);
            const leftVUnits = vUnits.filter((_, idx) => idx % 2 !== 0);

            return (
              <div className="relative flex justify-center items-center mb-10 w-full">
                {/* The flex row links the Vertical Unit(s) to the Department Box */}
                <div className="flex items-center justify-center relative">
                  {/* Right Vertical Units */}
                  <div className="flex flex-col gap-3 items-end flex-shrink-0 z-10">
                    {rightVUnits.map((u) => (
                      <div 
                        key={u.id}
                        className={`px-5 py-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border-2 border-amber-600 dark:border-amber-400 shadow-lg text-center flex-shrink-0 z-10 min-w-[210px] transition-all hover:scale-[1.02] ${
                          isMatch(u.name) ? 'ring-4 ring-amber-400 animate-pulse' : ''
                        }`}
                      >
                        <p className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200 leading-tight" style={{ letterSpacing: '0px' }}>
                          {u.name}
                        </p>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200/60 dark:bg-amber-800/60 text-amber-950 dark:text-amber-100 rounded-md mt-1 inline-block" style={{ letterSpacing: '0px' }}>
                          {u.type || "وحدة رأسية مرتبطة بالقسم مباشرة"}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Horizontal connector line directly joining Right Vertical Unit into Department Box */}
                  <div className="w-10 sm:w-14 h-0.5 bg-slate-700 dark:bg-slate-400 flex-shrink-0" />

                  {/* Top Central Department Box */}
                  <div className="relative z-10 px-8 sm:px-10 py-5 bg-white dark:bg-[#0f172a] rounded-2xl border-4 border-slate-800 dark:border-slate-400 shadow-2xl text-center max-w-md w-full flex-shrink-0">
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight" style={{ letterSpacing: '0px' }}>
                      {chartData.title}
                    </h1>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1" style={{ letterSpacing: '0px' }}>
                      شركة توزيع المنتجات النفطية • قسم التنسيق والمتابعة المركزي
                    </p>

                    {/* Vertical Stem Line Dropping from Department Box to horizontal line */}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 w-0.5 h-10 bg-slate-700 dark:bg-slate-400" />
                  </div>

                  {/* Left Side: If there are Left Units, render connector and units; otherwise render balancing spacer */}
                  {leftVUnits.length > 0 ? (
                    <>
                      <div className="w-10 sm:w-14 h-0.5 bg-slate-700 dark:bg-slate-400 flex-shrink-0" />
                      <div className="flex flex-col gap-3 items-start flex-shrink-0 z-10">
                        {leftVUnits.map((u) => (
                          <div 
                            key={u.id}
                            className={`px-5 py-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border-2 border-amber-600 dark:border-amber-400 shadow-lg text-center flex-shrink-0 z-10 min-w-[210px] transition-all hover:scale-[1.02] ${
                              isMatch(u.name) ? 'ring-4 ring-amber-400 animate-pulse' : ''
                            }`}
                          >
                            <p className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200 leading-tight" style={{ letterSpacing: '0px' }}>
                              {u.name}
                            </p>
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200/60 dark:bg-amber-800/60 text-amber-950 dark:text-amber-100 rounded-md mt-1 inline-block" style={{ letterSpacing: '0px' }}>
                              {u.type || "وحدة رأسية مرتبطة بالقسم مباشرة"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="w-[280px] hidden xl:block invisible pointer-events-none flex-shrink-0" />
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── 2. MAIN HORIZONTAL TRUNK LINE ── */}
          <div className="relative mb-8">
            <div className="mx-auto w-[92%] h-0.5 bg-slate-700 dark:bg-slate-400" />
          </div>

          {/* ── 3. DYNAMIC BRANCHES GRID ── */}
          <div 
            className="grid gap-3 sm:gap-4 items-start relative"
            style={{ 
              gridTemplateColumns: `repeat(${chartData.branches.length}, minmax(0, 1fr))` 
            }}
          >
            {chartData.branches.map((branch, colIdx) => (
              <div key={branch.id} className="relative flex flex-col items-center">
                {/* Vertical Drop Line connecting from Horizontal Trunk */}
                <div className="w-0.5 h-8 bg-slate-700 dark:bg-slate-400 -mt-8 mb-0" />

                {/* Division Header Box */}
                <div 
                  className={`w-full min-h-[90px] p-3 rounded-2xl ${branch.colorTheme.headerBg} ${branch.colorTheme.headerText} border-2 ${branch.colorTheme.border} shadow-lg text-center flex flex-col justify-center items-center relative z-10 transition-transform hover:-translate-y-1 ${
                    isMatch(branch.name) ? 'ring-4 ring-indigo-400 ring-offset-2' : ''
                  }`}
                >
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-white/20 rounded-md mb-1" style={{ letterSpacing: '0px' }}>
                    الشعبة #{colIdx + 1}
                  </span>
                  <h3 className="font-black text-xs sm:text-sm leading-snug" style={{ letterSpacing: '0px' }}>
                    {branch.name}
                  </h3>
                </div>

                {/* Vertical Stem Line Connecting All Units */}
                <div className="w-full flex flex-col items-center mt-0">
                  {branch.units.map((unit) => (
                    <div key={unit.id} className="w-full flex flex-col items-center">
                      {/* Vertical connector line between units */}
                      <div className="w-0.5 h-6 bg-slate-500 dark:bg-slate-500" />

                      {/* Unit Card */}
                      <div 
                        className={`w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 ${branch.colorTheme.unitBg} ${branch.colorTheme.unitText} shadow-sm text-center transition-all hover:scale-[1.02] flex items-center justify-center min-h-[55px] ${
                          isMatch(unit.name) ? 'bg-amber-200 dark:bg-amber-900/60 ring-2 ring-amber-500 font-black' : ''
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight" style={{ letterSpacing: '0px' }}>
                          {unit.name}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* ── 4. OFFICIAL STATISTICS TABLE (BOTTOM RIGHT - MATCHING PAPER) ── */}
          <div className="mt-14 pt-8 border-t border-slate-300/60 dark:border-slate-800 flex justify-end">
            <div className="w-80 bg-white dark:bg-[#0f172a] rounded-2xl border-2 border-slate-700 dark:border-slate-500 shadow-xl overflow-hidden text-xs">
              <table className="w-full text-right border-collapse">
                <tbody>
                  <tr className="border-b border-slate-300 dark:border-slate-700">
                    <td className="p-2.5 font-black text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 w-3/4">
                      عدد الشعب:
                    </td>
                    <td className="p-2.5 font-black text-center text-slate-900 dark:text-white bg-white dark:bg-slate-900 border-r border-slate-300 dark:border-slate-700 text-sm">
                      {branchesCount}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-300 dark:border-slate-700">
                    <td className="p-2.5 font-black text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60">
                      عدد الوحدات الرأسية:
                    </td>
                    <td className="p-2.5 font-black text-center text-slate-900 dark:text-white bg-white dark:bg-slate-900 border-r border-slate-300 dark:border-slate-700 text-sm">
                      {verticalUnitsCount}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-black text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60">
                      عدد الوحدات المرتبطة بالشعب:
                    </td>
                    <td className="p-2.5 font-black text-center text-slate-900 dark:text-white bg-white dark:bg-slate-900 border-r border-slate-300 dark:border-slate-700 text-sm">
                      {connectedUnitsCount}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ── MODAL: EDIT & ADD TO ORG CHART ── */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
          <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-700 max-h-[85vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40 flex-shrink-0">
              <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-amber-500" />
                <span>إدارة وتعديل الهيكلية التنظيمية</span>
              </h3>
              <button 
                type="button" 
                onClick={() => setIsEditModalOpen(false)} 
                className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar flex-1">
              {/* 1. Add Unit Section */}
              <div className="p-5 bg-white dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-teal-500" />
                  <span>إضافة وحدة جديدة إلى شعبة معينة</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">اختر الشعبة</label>
                    <select
                      value={selectedBranchId}
                      onChange={e => setSelectedBranchId(e.target.value)}
                      className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                    >
                      {chartData.branches.map(b => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">اسم الوحدة الجديدة</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newUnitName}
                        onChange={e => setNewUnitName(e.target.value)}
                        placeholder="مثال: وحدة المتابعة الميدانية..."
                        className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddUnit}
                        disabled={savingChanges}
                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold text-xs flex items-center gap-1 shadow-md shadow-teal-600/30 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" /> إضافة الوحدة
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Add Branch Section */}
              <div className="p-5 bg-white dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  <span>إضافة شعبة جديدة بالكامل</span>
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={e => setNewBranchName(e.target.value)}
                    placeholder="مثال: شعبة التحول الرقمي والذكاء الاصطناعي..."
                    className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddBranch}
                    disabled={savingChanges}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs flex items-center gap-1 shadow-md shadow-indigo-600/30 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> إضافة الشعبة
                  </button>
                </div>
              </div>

              {/* 3. Add Vertical Unit Section (Linked directly to Department Manager) */}
              <div className="p-5 bg-white dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>إضافة تشكيل / وحدة رأسية جديدة (مرتبطة بمدير القسم مباشرة)</span>
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newVerticalUnitName}
                    onChange={e => setNewVerticalUnitName(e.target.value)}
                    placeholder="مثال: وحدة المكتب..."
                    className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddVerticalUnit}
                    disabled={savingChanges}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold text-xs flex items-center gap-1 shadow-md shadow-amber-600/30 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> إضافة الوحدة الرأسية
                  </button>
                </div>
              </div>

              {/* 4. Existing Branches & Units List with Inline Edit/Delete */}
              <div className="space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white">
                  الشعب والوحدات الحالية (اضغط لتعديل الاسم أو حذف وحدة):
                </h4>
                <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar p-1">
                  {/* التشكيلات الرأسية المرتبطة بالقسم مباشرة */}
                  {getVerticalUnits(chartData).map((vUnit) => (
                    <div key={vUnit.id} className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          تشكيل رأسي
                        </span>
                        <span className="text-xs font-black text-slate-800 dark:text-white">
                          {vUnit.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartRenameVerticalUnit(vUnit.id, vUnit.name)}
                          className="p-1 px-2.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition text-[11px] font-bold flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 shadow-sm"
                        >
                          <Edit3 className="w-3 h-3 text-amber-500" /> تعديل اسم التشكيل
                        </button>
                        {getVerticalUnits(chartData).length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteVerticalUnit(vUnit.id, vUnit.name)}
                            className="p-1 px-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg text-rose-500 transition text-[11px] font-bold flex items-center gap-1 border border-rose-200 dark:border-rose-900/60"
                            title="حذف هذا التشكيل الرأسي"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {chartData.branches.map((branch, bIdx) => (
                    <div key={branch.id} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">#{bIdx + 1}</span>
                          <span className="text-xs font-black text-slate-800 dark:text-white">{branch.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStartRenameBranch(branch.id, branch.name)}
                          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-500 hover:text-indigo-500 transition text-[11px] font-bold flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> تعديل اسم الشعبة
                        </button>
                      </div>

                      {/* Units of this branch */}
                      <div className="pr-4 flex flex-wrap gap-1.5">
                        {branch.units.map((unit) => (
                          <div 
                            key={unit.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-700/60 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600"
                          >
                            <span>{unit.name}</span>
                            <button
                              type="button"
                              onClick={() => handleStartRenameUnit(branch.id, unit.id, unit.name)}
                              className="text-slate-400 hover:text-indigo-500 p-0.5"
                              title="تعديل الاسم"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUnit(branch.id, unit.id, unit.name)}
                              className="text-slate-400 hover:text-rose-500 p-0.5"
                              title="حذف الوحدة"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200/60 dark:border-slate-700/60 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40 flex-shrink-0">
              <button
                type="button"
                onClick={handleResetToOfficial}
                className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> استعادة الهيكل الرسمي
              </button>

              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-5 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تعديل الاسم المنبثقة المخصصة الفاخرة (بديل alert/prompt المتصفح) */}
      {renameModal?.isOpen && (
        <div 
          className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200"
          dir="rtl"
          onClick={() => setRenameModal(null)}
        >
          <div 
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transform animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20 shadow-sm">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-800 dark:text-white">
                    {renameModal.type === 'branch' 
                      ? 'تعديل اسم الشعبة' 
                      : renameModal.type === 'verticalUnit'
                      ? 'تعديل اسم التشكيل الرأسي'
                      : 'تعديل اسم الوحدة'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    الاسم الحالي: <span className="font-bold text-slate-700 dark:text-slate-300">{renameModal.currentName}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRenameModal(null)}
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConfirmRename();
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  الاسم الجديد:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={renameModal.value}
                  onChange={(e) => setRenameModal({ ...renameModal, value: e.target.value })}
                  placeholder="أدخل الاسم الجديد..."
                  className="w-full px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition shadow-inner"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setRenameModal(null);
                    }
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRenameModal(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!renameModal.value.trim() || renameModal.value.trim() === renameModal.currentName}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 shadow-md shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" /> حفظ التعديل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
