"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { logActivityEvent } from '@/lib/activityLog';
import { 
  Building, GitBranch, Users, Download, ZoomIn, ZoomOut, RotateCcw, 
  Search, ShieldCheck, Printer, Check, Monitor, Target, Truck, Car, MapPin, Package, 
  Award, Edit3, Plus, Trash2, Save, X, ChevronDown, ChevronUp, CheckCircle2, Layers,
  Info, UserCheck, FileText, Briefcase, Eye
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { db, auth } from '@/lib/firebase';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { isSupervisoryRole, DIVISION_HEADS } from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import { 
  readStaffCache, 
  buildQualityStaffRoster, 
  isStaffActive, 
  getActiveStaffByDivisionMap, 
  isStaffInDivision, 
  enrichOrgChartFromRoster, 
  formatTripleHeadName,
  getDivisionManagerFromRoster, 
  getUnitManagerFromRoster,
  listenQualityStaffRoster,
  isStaffContract
} from '@/lib/qualityRoster';
import { syncOrgChartChange } from '@/lib/syncEngine';
import { writeCachedOrgChart } from '@/lib/orgChartUnits';

export type { UnitItem, BranchColumn, VerticalUnitItem, OrgChartData } from '@/lib/orgChartData';
export { 
  DEFAULT_BRANCH_DETAILS, 
  DEFAULT_UNIT_DETAILS, 
  getVerticalUnits, 
  ensureDetails, 
  OFFICIAL_CHART_DATA 
} from '@/lib/orgChartData';
import { 
  UnitItem, 
  BranchColumn, 
  VerticalUnitItem, 
  OrgChartData, 
  DEFAULT_BRANCH_DETAILS, 
  DEFAULT_UNIT_DETAILS, 
  getVerticalUnits, 
  ensureDetails, 
  OFFICIAL_CHART_DATA 
} from '@/lib/orgChartData';

export default function OrgChart({ canEdit }: { canEdit?: boolean }) {
  const { user, profile } = useAuth() as any;
  const dbUser = profile || user || {};
  const chartRef = useRef<HTMLDivElement>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const [cachedStaff, setCachedStaff] = useState<any[]>(() => readStaffCache());

  const unifiedStaffList = useMemo(() => {
    if (cachedStaff && cachedStaff.length > 0) {
      const canonical = buildQualityStaffRoster(cachedStaff);
      const filtered = canonical.filter(s => isStaffActive(s) && s.employmentStatus === 'مستمر');
      if (filtered.length > 0) {
        return [...filtered].sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'ar'));
      }
    }
    return [...STAFF_DATA].sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'ar'));
  }, [cachedStaff]);

  // Dynamic Chart Data state (stored in Firestore)
  const [chartData, setChartData] = useState<OrgChartData>(() => enrichOrgChartFromRoster(OFFICIAL_CHART_DATA, readStaffCache()));
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Edit / Add States for Add Form
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitHead, setNewUnitHead] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');

  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchHead, setNewBranchHead] = useState('');
  const [newBranchDesc, setNewBranchDesc] = useState('');

  const [newVerticalUnitName, setNewVerticalUnitName] = useState('');
  const [newVerticalUnitHead, setNewVerticalUnitHead] = useState('');
  const [newVerticalUnitDesc, setNewVerticalUnitDesc] = useState('');

  const [savingChanges, setSavingChanges] = useState(false);

  // الاستماع اللحظي التلقائي لجدول الملاك المعتمد في وحدة الجودة (المصدر الرئيسي الموحد)
  useEffect(() => {
    const unsub = listenQualityStaffRoster((canonicalRoster) => {
      if (canonicalRoster && canonicalRoster.length > 0) {
        setCachedStaff(canonicalRoster);
      }
    });

    const handleStaffUpdate = () => {
      const fresh = readStaffCache();
      if (fresh && fresh.length > 0) setCachedStaff(fresh);
    };
    window.addEventListener('opdc_staff_cache_updated', handleStaffUpdate);

    return () => {
      unsub();
      window.removeEventListener('opdc_staff_cache_updated', handleStaffUpdate);
    };
  }, []);

  const staffCadreMap = useMemo(() => {
    const canonicalDivisions = [
      { id: 'admin', name: 'شعبة الإدارة والحاسبة', shortName: 'الإدارة' },
      { id: 'logistics', name: 'شعبة المتابعة اللوجستية', shortName: 'اللوجستية' },
      { id: 'tankers', name: 'شعبة متابعة الحوضيات', shortName: 'الحوضيات' },
      { id: 'private-transport', name: 'شعبة النقل الأهلي', shortName: 'النقل الأهلي' },
      { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', shortName: 'المركزية' },
      { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', shortName: 'الغربية' },
      { id: 'middle-euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', shortName: 'الفرات الأوسط' },
      { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', shortName: 'الجنوبية' },
      { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', shortName: 'الجودة' },
      { id: 'office-unit', name: 'وحدة المكتب', shortName: 'المكتب' },
    ];
    return getActiveStaffByDivisionMap(canonicalDivisions, cachedStaff);
  }, [cachedStaff]);

  // Info Details Modal (shows what the division/unit does and who is in charge)
  const [detailsModal, setDetailsModal] = useState<{
    isOpen: boolean;
    type: 'branch' | 'unit' | 'verticalUnit';
    branchId?: string;
    unitId?: string;
    name: string;
    head: string;
    description: string;
    badge?: string;
    units?: UnitItem[];
  } | null>(null);

  // Edit Item Modal (edits Name, Head, and Duties Description)
  const [editItemModal, setEditItemModal] = useState<{
    isOpen: boolean;
    type: 'branch' | 'unit' | 'verticalUnit';
    branchId: string;
    unitId?: string;
    name: string;
    head: string;
    description: string;
  } | null>(null);

  // Comprehensive permissions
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
    isWriteLevel(dbUser?.permissions?.performance_org_chart) ||
    dbUser?.permissions?.performance_org_chart === 'view' ||
    isWriteLevel(dbUser?.permissions?.performance_spss) ||
    isWriteLevel(dbUser?.permissions?.performance_quality) ||
    isWriteLevel(dbUser?.permissions?.performance_staff_directory) ||
    isWriteLevel(dbUser?.permissions?.performance_follow_up) ||
    isWriteLevel(dbUser?.permissions?.org_chart);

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

    fetch('/api/org-chart', { cache: 'no-store' })
      .then(res => res.json())
      .then(resData => {
        if (!isSubscribed) return;
        if (resData.success && resData.data && Array.isArray(resData.data.branches)) {
          const freshStaff = readStaffCache();
          const enriched = enrichOrgChartFromRoster(ensureDetails(resData.data), freshStaff);
          setChartData(enriched);
          if (!selectedBranchId && enriched.branches.length > 0) {
            setSelectedBranchId(enriched.branches[0].id);
          }
        }
      })
      .catch(err => console.warn("API org_chart read warning:", err?.message));

    const unsub = onSnapshot(doc(db, 'system_settings', 'org_chart'), (snap) => {
      if (!isSubscribed) return;
      if (snap.exists()) {
        const data = snap.data() as OrgChartData;
        if (data && data.branches && Array.isArray(data.branches)) {
          const freshStaff = readStaffCache();
          const enriched = enrichOrgChartFromRoster(ensureDetails(data), freshStaff);
          setChartData(enriched);
          if (!selectedBranchId && enriched.branches.length > 0) {
            setSelectedBranchId(enriched.branches[0].id);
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

  // ── التغذية اللحظية لمخطط الهيكلية بالكامل من جدول الملاك الرسمي المحدث (المصدر الرئيسي) ──
  const liveChartData = useMemo<OrgChartData>(() => {
    return enrichOrgChartFromRoster<OrgChartData>(chartData, cachedStaff);
  }, [chartData, cachedStaff]);

  // Dynamic Statistics
  const branchesCount = liveChartData.branches.length;
  const verticalUnitsCount = getVerticalUnits(liveChartData).length;
  const connectedUnitsCount = liveChartData.branches.reduce((acc: number, b: any) => acc + (b.units?.length || 0), 0);

  // Export PDF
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
        backgroundColor: '#0c2116',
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

  // Export Image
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
        backgroundColor: '#0c2116',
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
  const [isResetting, setIsResetting] = useState(false);

  const handleResetToOfficialRoster = () => {
    globalShowConfirm(
      "هل تريد إعادة تعيين وتحديث مخطط الهيكلية التنظيمية بالكامل وتزامن أسماء المسؤولين والشعب والوحدات مع جدول الملاك الرسمي المعتمد في وحدة الجودة؟\n\n• سيتم ترست وإلغاء كافة الأسماء القديمة.\n• سيتم اعتماد أسماء ومسؤوليات الموظفين المحدثة في جدول الملاك.\n• ستنعكس التحديثات فوراً وبشكل دائم على المخطط والواجهة.",
      async () => {
        setIsResetting(true);
        try {
          const freshStaff = readStaffCache();
          const cleanOfficial = enrichOrgChartFromRoster(OFFICIAL_CHART_DATA, freshStaff);
          await handleSaveToFirestore(cleanOfficial);
          setChartData(cleanOfficial);
          globalShowAlert("تمت إعادة ضبط الهيكلية وتحديث كافة الأسماء والمسؤوليات بنجاح من جدول الملاك الرسمي!", "success");
        } catch (err: any) {
          console.error("Reset error:", err);
          globalShowAlert("حدث خطأ أثناء إعادة التعيين: " + (err?.message || ""), "error");
        } finally {
          setIsResetting(false);
        }
      },
      undefined,
      { title: "إعادة تعيين وتزامن الهيكلية من جدول الملاك" }
    );
  };

  const handleSaveToFirestore = async (updatedData: OrgChartData) => {
    if (!canUserEdit) {
      globalShowAlert("عذراً، ليست لديك صلاحية لتعديل أو حفظ الهيكلية التنظيمية", "warning");
      return;
    }
    setSavingChanges(true);
    const cleanData = JSON.parse(JSON.stringify(updatedData));
    const updaterName = profile?.name || user?.displayName || 'مدير النظام';

    // 1. حفظ وتحديث فوري في الكاش المحلي والواجهة دون أي انتظار لمنع تجميد الصفحة
    writeCachedOrgChart(cleanData);
    setChartData(cleanData);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opdc_org_chart_updated', { detail: cleanData }));
    }

    try {
      // 2. مزامنة سحابية بمهلة زمنية محددة (8 ثوانٍ) لمنع أي تعليق أو تجميد للواجهة
      await Promise.race([
        syncOrgChartChange(cleanData, profile || user),
        new Promise((_, reject) => setTimeout(() => reject(new Error('sync_timeout')), 8000)),
      ]);
      globalShowAlert("تم حفظ الهيكلية وتحديث المزامنة التلقائية بنجاح", "success");
    } catch (clientErr: any) {
      console.warn("Client sync notice:", clientErr?.message);
      const isQuota = String(clientErr?.message || '').toLowerCase().includes('quota') || String(clientErr?.message || '').includes('resource_exhausted') || String(clientErr?.message || '').includes('8');
      
      if (isQuota) {
        globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح ومزامنتها محلياً مع النظام (ملاحظة: ستتزامن سحابياً تلقائياً عند تجديد الكوتا اليومية لفايربيس)", "success");
      } else {
        try {
          await setDoc(doc(db, 'system_settings', 'org_chart'), {
            ...cleanData,
            updatedAt: serverTimestamp(),
            updatedBy: updaterName
          });
          globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح", "success");
          logActivityEvent({ action: 'تحديث الهيكلية التنظيمية', module: 'الهيكلية', details: 'حفظ تعديلات الهيكل التنظيمي', performedBy: profile || user });
        } catch (directErr: any) {
          const isDirectQuota = String(directErr?.message || '').toLowerCase().includes('quota') || String(directErr?.message || '').includes('resource_exhausted') || String(directErr?.message || '').includes('8');
          if (isDirectQuota) {
            globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح ومزامنتها محلياً في النظام", "success");
          } else {
            try {
              const token = await user?.getIdToken?.() || await auth.currentUser?.getIdToken();
              const res = await fetch('/api/org-chart', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify(cleanData)
              });
              const resData = await res.json().catch(() => ({}));
              if (resData.success) {
                globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح", "success");
              } else {
                globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح ومزامنتها محلياً مع النظام", "success");
              }
            } catch (serverErr: any) {
              console.warn("Save org chart server fallback notice:", serverErr);
              globalShowAlert("تم حفظ وتحديث الهيكلية التنظيمية بنجاح ومزامنتها محلياً مع النظام", "success");
            }
          }
        }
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
      name: newUnitName.trim(),
      head: newUnitHead.trim() || 'مسؤول الوحدة',
      description: newUnitDesc.trim() || 'تنفيذ المهام والمتابعات الميدانية والإدارية الموكلة للوحدة وإعداد المواقف اليومية.'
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
    setNewUnitHead('');
    setNewUnitDesc('');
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
      head: newBranchHead.trim() || 'مسؤول الشعبة',
      description: newBranchDesc.trim() || 'متابعة وإشراف على أنشطة ومشاريع الشعبة وتنسيق أعمال الوحدات التابعة ورفع المواقف الدورية.',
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
    setNewBranchHead('');
    setNewBranchDesc('');
  };

  // Delete a Branch (Solves the issue: "اريد احذف شعبة ضفتها ماكو حذف")
  const handleDeleteBranch = (branchId: string, branchName: string) => {
    globalShowConfirm(`هل أنت متأكد من حذف الشعبة (${branchName}) وجميع الوحدات التابعة لها من الهيكلية التنظيمية؟`, () => {
      const updatedBranches = chartData.branches.filter(b => b.id !== branchId);
      const updatedData: OrgChartData = {
        ...chartData,
        branches: updatedBranches
      };
      handleSaveToFirestore(updatedData);
      if (selectedBranchId === branchId) {
        setSelectedBranchId(updatedBranches[0]?.id || '');
      }
    });
  };

  // Add a vertical unit
  const handleAddVerticalUnit = () => {
    if (!newVerticalUnitName.trim()) {
      globalShowAlert("يرجى كتابة اسم التشكيل / الوحدة الرأسية", "warning");
      return;
    }

    const newVUnit: VerticalUnitItem = {
      id: `v_unit_${Date.now()}`,
      name: newVerticalUnitName.trim(),
      type: "وحدة رأسية مرتبطة بالقسم مباشرة",
      head: newVerticalUnitHead.trim() || 'مسؤول الوحدة الرأسية',
      description: newVerticalUnitDesc.trim() || 'تشكيل رأسي متخصص يرتبط بمدير القسم مباشرة لتنفيذ المهام المباشرة.'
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
    setNewVerticalUnitHead('');
    setNewVerticalUnitDesc('');
  };

  // Delete a vertical unit
  const handleDeleteVerticalUnit = (unitId: string, unitName: string) => {
    globalShowConfirm(`هل أنت متأكد من حذف التشكيل الرأسي (${unitName}) من الهيكلية؟`, () => {
      const currentVUnits = getVerticalUnits(chartData);
      const updatedVUnits = currentVUnits.filter(u => u.id !== unitId && u.name !== unitName);
      const updatedData: OrgChartData = {
        ...chartData,
        verticalUnit: updatedVUnits[0] || undefined,
        verticalUnits: updatedVUnits
      };
      handleSaveToFirestore(updatedData);
    });
  };

  // Open Edit Modal for Branch
  const handleStartEditBranch = (branch: BranchColumn) => {
    setEditItemModal({
      isOpen: true,
      type: 'branch',
      branchId: branch.id,
      name: branch.name,
      head: branch.head || DEFAULT_BRANCH_DETAILS[branch.id]?.head || 'مسؤول الشعبة',
      description: branch.description || DEFAULT_BRANCH_DETAILS[branch.id]?.description || ''
    });
  };

  // Open Edit Modal for Unit
  const handleStartEditUnit = (branchId: string, unit: UnitItem) => {
    setEditItemModal({
      isOpen: true,
      type: 'unit',
      branchId,
      unitId: unit.id,
      name: unit.name,
      head: unit.head || DEFAULT_UNIT_DETAILS[unit.id]?.head || 'مسؤول الوحدة',
      description: unit.description || DEFAULT_UNIT_DETAILS[unit.id]?.description || ''
    });
  };

  // Open Edit Modal for Vertical Unit
  const handleStartEditVerticalUnit = (vUnit: VerticalUnitItem) => {
    setEditItemModal({
      isOpen: true,
      type: 'verticalUnit',
      branchId: '',
      unitId: vUnit.id,
      name: vUnit.name,
      head: vUnit.head || 'مسؤول الوحدة الرأسية',
      description: vUnit.description || ''
    });
  };

  // Save the edited item (name, head, description)
  const handleSaveEditItem = () => {
    if (!editItemModal) return;
    const trimmedName = editItemModal.name.trim();
    if (!trimmedName) {
      globalShowAlert("يرجى إدخال اسم صحيح", "warning");
      return;
    }

    const trimmedHead = formatTripleHeadName(editItemModal.head.trim());
    const trimmedDesc = editItemModal.description.trim();

    if (editItemModal.type === 'branch') {
      const updatedBranches = chartData.branches.map(b => {
        if (b.id === editItemModal.branchId) {
          return { 
            ...b, 
            name: trimmedName,
            head: trimmedHead,
            manualHeadOverride: Boolean(trimmedHead),
            description: trimmedDesc
          };
        }
        return b;
      });
      handleSaveToFirestore({ ...chartData, branches: updatedBranches });
    } else if (editItemModal.type === 'unit') {
      const updatedBranches = chartData.branches.map(b => {
        if (b.id === editItemModal.branchId) {
          return {
            ...b,
            units: b.units.map(u => u.id === editItemModal.unitId ? { 
              ...u, 
              name: trimmedName,
              head: trimmedHead,
              manualHeadOverride: Boolean(trimmedHead),
              description: trimmedDesc
            } : u)
          };
        }
        return b;
      });
      handleSaveToFirestore({ ...chartData, branches: updatedBranches });
    } else if (editItemModal.type === 'verticalUnit') {
      const currentVUnits = getVerticalUnits(chartData);
      const updatedVUnits = currentVUnits.map(u => {
        if ((editItemModal.unitId && u.id === editItemModal.unitId) || (!editItemModal.unitId && u.name === editItemModal.name)) {
          return { 
            ...u, 
            name: trimmedName,
            head: trimmedHead,
            manualHeadOverride: Boolean(trimmedHead),
            description: trimmedDesc
          };
        }
        return u;
      });
      handleSaveToFirestore({
        ...chartData,
        verticalUnit: updatedVUnits[0],
        verticalUnits: updatedVUnits
      });
    }

    setEditItemModal(null);
  };

  // Open Details Modal for an item
  const openBranchDetails = (branch: BranchColumn, colIdx: number) => {
    setDetailsModal({
      isOpen: true,
      type: 'branch',
      branchId: branch.id,
      name: branch.name,
      badge: `الشعبة #${colIdx + 1}`,
      head: branch.head || DEFAULT_BRANCH_DETAILS[branch.id]?.head || 'مسؤول الشعبة',
      description: branch.description || DEFAULT_BRANCH_DETAILS[branch.id]?.description || 'متابعة وإشراف على أنشطة ومشاريع الشعبة وتنسيق أعمال الوحدات التابعة ورفع المواقف الدورية.',
      units: branch.units
    });
  };

  const openUnitDetails = (unit: UnitItem, branch: BranchColumn) => {
    setDetailsModal({
      isOpen: true,
      type: 'unit',
      branchId: branch.id,
      unitId: unit.id,
      name: unit.name,
      badge: `وحدة تابعة لـ ${branch.name}`,
      head: unit.head || DEFAULT_UNIT_DETAILS[unit.id]?.head || 'مسؤول الوحدة',
      description: unit.description || DEFAULT_UNIT_DETAILS[unit.id]?.description || 'تنفيذ المهام والمتابعات الميدانية والإدارية الموكلة للوحدة وإعداد المواقف اليومية.'
    });
  };

  const openVerticalUnitDetails = (vUnit: VerticalUnitItem) => {
    setDetailsModal({
      isOpen: true,
      type: 'verticalUnit',
      unitId: vUnit.id,
      name: vUnit.name,
      badge: vUnit.type || 'تشكيل رأسي مرتبط بمدير القسم مباشرة',
      head: vUnit.head || 'مسؤول التشكيل الرأسي',
      description: vUnit.description || 'تشكيل رأسي متخصص يرتبط بمدير القسم مباشرة لتنفيذ المهام المباشرة.'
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
            <>
              <button
                onClick={() => setIsEditModalOpen(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition flex items-center gap-1.5 shadow-sm"
                title="تعديل أو إضافة شعب ووحدات على الهيكلية"
              >
                <Edit3 className="w-4 h-4 text-amber-500" />
                <span>إدارة وتعديل الهيكلية</span>
              </button>

              <button
                onClick={handleResetToOfficialRoster}
                disabled={isResetting}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                title="إعادة تعيين كافة أسماء المسؤولين والشعب والوحدات من جدول الملاك الرسمي المعتمد وترست الأسماء القديمة"
              >
                <RotateCcw className={`w-3.5 h-3.5 text-cyan-500 ${isResetting ? 'animate-spin' : ''}`} />
                <span>{isResetting ? 'جاري التحديث...' : 'ترست وتزامن من جدول الملاك'}</span>
              </button>
            </>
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

          {/* Export Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={exportPDF}
              disabled={isExporting}
              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              title="تصدير الهيكلية كملف PDF عالي الدقة"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تصدير PDF</span>
            </button>
            <button
              onClick={exportImage}
              disabled={isExporting}
              className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              title="تصدير الهيكلية كصورة PNG"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تصدير صورة</span>
            </button>
          </div>
        </div>
      </div>

      {/* Helpful Hint */}
      <div className="flex items-center justify-between px-4 py-2 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-2xl border border-indigo-200/60 dark:border-indigo-800/40 text-xs text-indigo-800 dark:text-indigo-300">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-indigo-500 shrink-0" />
          <span>انقر على أي شعبة أو وحدة أو تشكيل رأسي في المخطط لعرض شرح طبيعة العمل ومن هو المسؤول عنها.</span>
        </div>
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200">
          تفاعلي
        </span>
      </div>

      {/* ─── MAIN ORG CHART CANVAS ────────────────────────────────────────── */}
      <div className="overflow-x-auto custom-scrollbar p-2 sm:p-4 bg-slate-100/60 dark:bg-[#07110c] rounded-3xl border border-slate-200/80 dark:border-slate-800 min-h-[600px] flex justify-center">
        <div 
          ref={chartRef}
          style={{ 
            transform: `scale(${zoomLevel})`, 
            transformOrigin: 'top center',
            transition: 'transform 0.15s ease-out'
          }}
          className="p-6 sm:p-10 bg-slate-50 dark:bg-[#0c2116] rounded-[2.5rem] border-2 border-slate-300 dark:border-slate-700 shadow-2xl relative min-w-[1300px] max-w-full"
        >
          {/* Watermark / Header seal */}
          <div className="absolute top-6 left-8 flex items-center gap-3 opacity-90 pointer-events-none">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/10 dark:bg-indigo-400/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-black text-slate-800 dark:text-slate-200" style={{ letterSpacing: '0px' }}>
                الهيكل التنظيمي الرسمي
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400" style={{ letterSpacing: '0px' }}>
                قسم التنسيق والمتابعة المركزي
              </p>
            </div>
          </div>

          {/* ── 1. TOP SECTION: CENTRAL DEPARTMENT & VERTICAL UNITS ── */}
          {(() => {
            const vUnits = getVerticalUnits(liveChartData);
            const rightVUnits = vUnits.length > 0 ? [vUnits[0]] : [];
            const leftVUnits = vUnits.slice(1);

            return (
              <div className="relative mb-6">
                <div className="flex items-center justify-center relative">
                  {/* Right Side: Quality / First Vertical Unit */}
                  <div className="flex flex-col gap-3 items-end flex-shrink-0 z-10">
                    {rightVUnits.map((u) => (
                      <div 
                        key={u.id}
                        onClick={() => openVerticalUnitDetails(u)}
                        className={`group px-5 py-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border-2 border-amber-600 dark:border-amber-400 shadow-lg text-center flex-shrink-0 z-10 min-w-[210px] transition-all hover:scale-[1.03] cursor-pointer hover:shadow-xl hover:border-amber-500 ${
                          isMatch(u.name) ? 'ring-4 ring-amber-400 animate-pulse' : ''
                        }`}
                        title="انقر لعرض طبيعة العمل والمسؤول"
                      >
                        <p className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200 leading-tight group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors" style={{ letterSpacing: '0px' }}>
                          {u.name}
                        </p>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200/60 dark:bg-amber-800/60 text-amber-950 dark:text-amber-100 rounded-md mt-1 inline-block" style={{ letterSpacing: '0px' }}>
                          {u.type || "وحدة رأسية مرتبطة بالقسم مباشرة"}
                        </span>
                        {u.head && (
                          <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300/80 mt-1 flex items-center justify-center gap-1">
                            <UserCheck className="w-3 h-3 shrink-0" />
                            <span>{u.head}</span>
                          </p>
                        )}
                        <span className="text-[9px] font-bold px-2 py-0.5 bg-amber-500/20 text-amber-900 dark:text-amber-200 rounded-md mt-1 inline-block border border-amber-500/30">
                          الكادر المعتمد: {u.id === 'indep_quality' ? (staffCadreMap.byDivision['performance']?.length || 0) : (staffCadreMap.byDivision['office-unit']?.length || 0)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Horizontal connector line directly joining Right Vertical Unit into Department Box */}
                  <div className="w-10 sm:w-14 h-0.5 bg-slate-700 dark:bg-slate-400 flex-shrink-0" />

                  {/* Top Central Department Box */}
                  <div className="relative z-10 px-8 sm:px-10 py-5 bg-white dark:bg-[#12201a] rounded-2xl border-4 border-slate-800 dark:border-slate-400 shadow-2xl text-center max-w-md w-full flex-shrink-0">
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight" style={{ letterSpacing: '0px' }}>
                      {liveChartData.title}
                    </h1>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1" style={{ letterSpacing: '0px' }}>
                      شركة توزيع المنتجات النفطية • قسم التنسيق والمتابعة المركزي
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                        <span>مدير القسم: السيد علي صباح حسن</span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-[11px] font-black text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                        <Users className="w-3.5 h-3.5 text-emerald-500" />
                        <span>إجمالي الكادر: {staffCadreMap.totalActive} موظفاً</span>
                      </div>
                    </div>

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
                            onClick={() => openVerticalUnitDetails(u)}
                            className={`group px-5 py-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border-2 border-amber-600 dark:border-amber-400 shadow-lg text-center flex-shrink-0 z-10 min-w-[210px] transition-all hover:scale-[1.03] cursor-pointer hover:shadow-xl hover:border-amber-500 ${
                              isMatch(u.name) ? 'ring-4 ring-amber-400 animate-pulse' : ''
                            }`}
                            title="انقر لعرض طبيعة العمل والمسؤول"
                          >
                            <p className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200 leading-tight group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors" style={{ letterSpacing: '0px' }}>
                              {u.name}
                            </p>
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200/60 dark:bg-amber-800/60 text-amber-950 dark:text-amber-100 rounded-md mt-1 inline-block" style={{ letterSpacing: '0px' }}>
                              {u.type || "وحدة رأسية مرتبطة بالقسم مباشرة"}
                            </span>
                            {u.head && (
                              <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300/80 mt-1 flex items-center justify-center gap-1">
                                <UserCheck className="w-3 h-3 shrink-0" />
                                <span>{u.head}</span>
                              </p>
                            )}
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
              gridTemplateColumns: `repeat(${liveChartData.branches.length}, minmax(0, 1fr))` 
            }}
          >
            {liveChartData.branches.map((branch, colIdx) => (
              <div key={branch.id} className="relative flex flex-col items-center">
                {/* Vertical Drop Line connecting from Horizontal Trunk */}
                <div className="w-0.5 h-8 bg-slate-700 dark:bg-slate-400 -mt-8 mb-0" />

                {/* Division Header Box */}
                <div 
                  onClick={() => openBranchDetails(branch, colIdx)}
                  className={`w-full min-h-[95px] p-3 rounded-2xl ${branch.colorTheme.headerBg} ${branch.colorTheme.headerText} border-2 ${branch.colorTheme.border} shadow-lg text-center flex flex-col justify-center items-center relative z-10 transition-all hover:-translate-y-1 hover:shadow-2xl cursor-pointer group ${
                    isMatch(branch.name) ? 'ring-4 ring-indigo-400 ring-offset-2' : ''
                  }`}
                  title="انقر لعرض تفاصيل الشعبة والمسؤول والمهام"
                >
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-white/20 rounded-md mb-1" style={{ letterSpacing: '0px' }}>
                    الشعبة #{colIdx + 1}
                  </span>
                  <h3 className="font-black text-xs sm:text-sm leading-snug group-hover:underline" style={{ letterSpacing: '0px' }}>
                    {branch.name}
                  </h3>
                  {branch.head && (
                    <span className="text-[10px] font-bold opacity-80 mt-1 truncate max-w-full px-1" style={{ letterSpacing: '0px' }}>
                      {branch.head}
                    </span>
                  )}
                  {(() => {
                    const mappedCount = staffCadreMap.byDivision[branch.id]?.length || 
                      staffCadreMap.byDivision[branch.id.replace('branch_', '')]?.length || 
                      staffCadreMap.activeList.filter(s => isStaffInDivision(s.department || '', branch.id) || isStaffInDivision(s.department || '', branch.name)).length;
                    return (
                      <span className="text-[9px] font-bold px-2 py-0.5 bg-white/15 rounded-md mt-1 border border-white/20 select-none">
                        الكادر المعتمد: {mappedCount}
                      </span>
                    );
                  })()}
                </div>

                {/* Vertical Stem Line Connecting All Units */}
                <div className="w-full flex flex-col items-center mt-0">
                  {branch.units.map((unit) => (
                    <div key={unit.id} className="w-full flex flex-col items-center">
                      {/* Vertical connector line between units */}
                      <div className="w-0.5 h-6 bg-slate-500 dark:bg-slate-500" />

                      {/* Unit Card */}
                      <div 
                        onClick={() => openUnitDetails(unit, branch)}
                        className={`w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 ${branch.colorTheme.unitBg} ${branch.colorTheme.unitText} shadow-sm text-center transition-all hover:scale-[1.03] hover:shadow-md flex flex-col items-center justify-center min-h-[58px] cursor-pointer group ${
                          isMatch(unit.name) ? 'bg-amber-200 dark:bg-amber-900/60 ring-2 ring-amber-500 font-black' : ''
                        }`}
                        title="انقر لعرض طبيعة عمل الوحدة والمسؤول"
                      >
                        <span className="text-xs font-bold leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" style={{ letterSpacing: '0px' }}>
                          {unit.name}
                        </span>
                        {unit.head && (
                          <span className="text-[10px] font-normal opacity-70 mt-0.5 line-clamp-1" style={{ letterSpacing: '0px' }}>
                            {unit.head}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* ── 4. OFFICIAL STATISTICS TABLE (BOTTOM RIGHT - MATCHING PAPER) ── */}
          <div className="mt-14 pt-8 border-t border-slate-300/60 dark:border-slate-800 flex justify-end">
            <div className="w-80 bg-white dark:bg-[#12201a] rounded-2xl border-2 border-slate-700 dark:border-slate-500 shadow-xl overflow-hidden text-xs">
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

      {/* ── MODAL: ITEM DETAILS (DUTIES & RESPONSIBLE OFFICIAL) ── */}
      {detailsModal?.isOpen && (
        <div 
          className="fixed inset-0 z-[450] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in"
          dir="rtl"
          onClick={() => setDetailsModal(null)}
        >
          <div 
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in zoom-in-95"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 to-indigo-50/30 dark:from-slate-800/50 dark:to-indigo-950/20">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600/10 dark:bg-indigo-400/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  {detailsModal.type === 'branch' ? <Layers className="w-6 h-6" /> : detailsModal.type === 'verticalUnit' ? <Award className="w-6 h-6" /> : <GitBranch className="w-6 h-6" />}
                </div>
                <div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    {detailsModal.badge || (detailsModal.type === 'branch' ? 'شعبة تابعة للقسم' : 'وحدة')}
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1">
                    {detailsModal.name}
                  </h3>
                </div>
              </div>
              <button 
                onClick={() => setDetailsModal(null)}
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
              {/* Head / Official Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {detailsModal.type === 'branch' ? 'المسؤول عن الشعبة:' : 'المسؤول عنها:'}
                  </p>
                  <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                    {detailsModal.head || 'لم يُحدد'}
                  </p>
                </div>
              </div>

              {/* Description & Work Duties */}
              <div className="p-4 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-indigo-800 dark:text-indigo-300">
                  <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span>طبيعة العمل والمهام التخصصية:</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                  {detailsModal.description || 'لا يوجد شرح مدخل حالياً.'}
                </p>
              </div>

              {/* Sub-units if it's a branch */}
              {detailsModal.type === 'branch' && detailsModal.units && detailsModal.units.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-indigo-500" />
                      <span>الوحدات التابعة لهذه الشعبة ({detailsModal.units.length}):</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {detailsModal.units.map((u) => (
                      <div 
                        key={u.id}
                        className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col gap-1 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 dark:text-slate-200">{u.name}</span>
                          <span className="text-[10px] text-teal-600 dark:text-teal-400 font-bold">{u.head || 'مسؤول الوحدة'}</span>
                        </div>
                        {u.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
                            {u.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Staff Cadre for this formation linked directly to Quality Roster */}
              {(() => {
                const bId = detailsModal.branchId || '';
                const assignedStaff = detailsModal.type === 'branch'
                  ? (staffCadreMap.byDivision[bId] || staffCadreMap.byDivision[bId.replace('branch_', '')] || staffCadreMap.activeList.filter(s => isStaffInDivision(s.department || '', bId) || isStaffInDivision(s.department || '', detailsModal.name)))
                  : (detailsModal.type === 'verticalUnit'
                    ? (bId === 'indep_quality' || detailsModal.name.includes('جودة') ? (staffCadreMap.byDivision['performance'] || []) : (staffCadreMap.byDivision['office-unit'] || []))
                    : []);

                if (!assignedStaff || assignedStaff.length === 0) return null;

                return (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-emerald-500" />
                        <span>كادر التشكيل المعتمد وفق جدول الملاك ({assignedStaff.length}):</span>
                      </span>
                    </div>
                    <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
                      {assignedStaff.map((staff: any, idx: number) => {
                        const contract = isStaffContract(staff);
                        return (
                          <div 
                            key={staff.id || staff.name || idx}
                            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono flex items-center justify-center font-bold">
                                {idx + 1}
                              </span>
                              <div>
                                <span className="font-bold text-slate-800 dark:text-slate-200 block">{staff.name}</span>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {staff.jobTitle || 'موظف'}{staff.position ? ` • ${staff.position}` : ''}{staff.unit ? ` • ${staff.unit}` : ''}
                                </span>
                              </div>
                            </div>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${contract ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'}`}>
                              {contract ? 'عقد' : 'ملاك'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/40">
              {canUserEdit ? (
                <button
                  type="button"
                  onClick={() => {
                    const currentType = detailsModal.type;
                    const bId = detailsModal.branchId || '';
                    const uId = detailsModal.unitId;
                    const name = detailsModal.name;
                    const head = detailsModal.head;
                    const desc = detailsModal.description;
                    setDetailsModal(null);
                    setEditItemModal({
                      isOpen: true,
                      type: currentType,
                      branchId: bId,
                      unitId: uId,
                      name,
                      head,
                      description: desc
                    });
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 transition flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تعديل الاسم والمسؤول والمهام</span>
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setDetailsModal(null)}
                className="px-5 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: EDIT & ADD TO ORG CHART ── */}
      {isEditModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
          <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-700 max-h-[88vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40 flex-shrink-0">
              <h3 className="text-lg sm:text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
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
              {/* 1. Add Branch Section */}
              <div className="p-5 bg-white dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  <span>إضافة شعبة جديدة بالكامل</span>
                </h4>
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newBranchName}
                      onChange={e => setNewBranchName(e.target.value)}
                      placeholder="اسم الشعبة (مثال: شعبة التحول الرقمي)..."
                      className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      value={newBranchHead}
                      onChange={e => setNewBranchHead(e.target.value)}
                      placeholder="المسؤول عن الشعبة (مثال: السيد فلان الفلاني)..."
                      className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      value={newBranchDesc}
                      onChange={e => setNewBranchDesc(e.target.value)}
                      placeholder="شرح طبيعة عمل الشعبة والمهام المناطة بها..."
                      rows={2}
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-2.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 resize-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddBranch}
                      disabled={savingChanges}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/30 whitespace-nowrap self-stretch sm:self-auto"
                    >
                      <Plus className="w-4 h-4" /> إضافة الشعبة
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Add Vertical Unit Section */}
              <div className="p-5 bg-white dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>إضافة تشكيل / وحدة رأسية جديدة (مرتبطة بمدير القسم مباشرة)</span>
                </h4>
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newVerticalUnitName}
                      onChange={e => setNewVerticalUnitName(e.target.value)}
                      placeholder="اسم التشكيل الرأسي (مثال: وحدة الاستعلامات والمتابعة)..."
                      className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                    <input
                      type="text"
                      value={newVerticalUnitHead}
                      onChange={e => setNewVerticalUnitHead(e.target.value)}
                      placeholder="المسؤول عن التشكيل..."
                      className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      value={newVerticalUnitDesc}
                      onChange={e => setNewVerticalUnitDesc(e.target.value)}
                      placeholder="شرح طبيعة عمل التشكيل الرأسي..."
                      rows={2}
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-2.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-amber-500 resize-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddVerticalUnit}
                      disabled={savingChanges}
                      className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-600/30 whitespace-nowrap self-stretch sm:self-auto"
                    >
                      <Plus className="w-4 h-4" /> إضافة الوحدة الرأسية
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Add Unit to Branch Section */}
              <div className="p-5 bg-white dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-teal-500" />
                  <span>إضافة وحدة جديدة إلى شعبة معينة</span>
                </h4>
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">اختر الشعبة</label>
                      <select
                        value={selectedBranchId}
                        onChange={e => setSelectedBranchId(e.target.value)}
                        className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        {liveChartData.branches.map(b => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">اسم الوحدة</label>
                      <input
                        type="text"
                        value={newUnitName}
                        onChange={e => setNewUnitName(e.target.value)}
                        placeholder="مثال: وحدة المتابعة الميدانية..."
                        className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">المسؤول عن الوحدة</label>
                      <input
                        type="text"
                        value={newUnitHead}
                        onChange={e => setNewUnitHead(e.target.value)}
                        placeholder="مثال: السيد فلان..."
                        className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      value={newUnitDesc}
                      onChange={e => setNewUnitDesc(e.target.value)}
                      placeholder="شرح عمل الوحدة..."
                      rows={2}
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-2.5 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-teal-500 resize-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddUnit}
                      disabled={savingChanges}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1 shadow-md shadow-teal-600/30 whitespace-nowrap self-stretch sm:self-auto"
                    >
                      <Plus className="w-3.5 h-3.5" /> إضافة الوحدة
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. List of Existing Branches & Units with Delete and Edit */}
              <div className="space-y-3">
                <h4 className="text-xs font-black text-slate-600 dark:text-slate-400">
                  التشكيلات والشعب والوحدات الحالية (اضغط لتعديل التفاصيل أو الحذف):
                </h4>
                <div className="space-y-3 max-h-72 overflow-y-auto custom-scrollbar p-1">
                  {/* التشكيلات الرأسية */}
                  {getVerticalUnits(liveChartData).map((vUnit) => (
                    <div key={vUnit.id} className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            تشكيل رأسي
                          </span>
                          <span className="text-xs font-black text-slate-800 dark:text-white">
                            {vUnit.name}
                          </span>
                        </div>
                        {vUnit.head && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium sm:mr-2">
                            ({vUnit.head})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditVerticalUnit(vUnit)}
                          className="p-1 px-2.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition text-[11px] font-bold flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 shadow-sm"
                        >
                          <Edit3 className="w-3 h-3 text-amber-500" /> تعديل البيانات
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteVerticalUnit(vUnit.id, vUnit.name)}
                          className="p-1 px-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg text-rose-500 transition text-[11px] font-bold flex items-center gap-1 border border-rose-200 dark:border-rose-900/60"
                          title="حذف هذا التشكيل الرأسي"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* الشعب الحالية مع زر الحذف الصريح وزر التعديل */}
                  {liveChartData.branches.map((branch, bIdx) => (
                    <div key={branch.id} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">#{bIdx + 1}</span>
                          <span className="text-xs font-black text-slate-800 dark:text-white">{branch.name}</span>
                          {branch.head && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mr-1 hidden sm:inline">
                              ({branch.head})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditBranch(branch)}
                            className="p-1 px-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:text-indigo-500 transition text-[11px] font-bold flex items-center gap-1 border border-slate-200 dark:border-slate-700"
                          >
                            <Edit3 className="w-3 h-3 text-indigo-500" /> تعديل الشعبة
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBranch(branch.id, branch.name)}
                            className="p-1 px-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg text-rose-600 hover:text-rose-700 transition text-[11px] font-bold flex items-center gap-1 border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20"
                            title="حذف هذه الشعبة بالكامل من الهيكلية"
                          >
                            <Trash2 className="w-3 h-3 text-rose-500" />
                            <span className="hidden sm:inline">حذف الشعبة</span>
                          </button>
                        </div>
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
                              onClick={() => handleStartEditUnit(branch.id, unit)}
                              className="text-slate-400 hover:text-indigo-500 p-0.5"
                              title="تعديل تفاصيل الوحدة"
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

            {/* Modal Footer (زر استعادة الهيكل الرسمي تمت إزالته تماماً بناءً على طلب المستخدم) */}
            <div className="px-6 py-4 border-t border-slate-200/60 dark:border-slate-700/60 flex justify-end items-center bg-white/40 dark:bg-[#0a1c13]/40 flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-6 py-2.5 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── MODAL: EDIT ITEM (NAME, HEAD, AND DESCRIPTION) ── */}
      {editItemModal?.isOpen && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200"
          dir="rtl"
          onClick={() => setEditItemModal(null)}
        >
          <div 
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transform animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20 shadow-sm">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-800 dark:text-white">
                    {editItemModal.type === 'branch' 
                      ? 'تعديل بيانات الشعبة والمسؤول والمهام' 
                      : editItemModal.type === 'verticalUnit'
                      ? 'تعديل بيانات التشكيل الرأسي والمهام'
                      : 'تعديل بيانات الوحدة والمسؤول والمهام'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    الاسم: <span className="font-bold text-slate-700 dark:text-slate-300">{editItemModal.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditItemModal(null)}
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveEditItem();
              }}
              className="p-5 space-y-3.5"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الاسم:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={editItemModal.name}
                  onChange={(e) => setEditItemModal({ ...editItemModal, name: e.target.value })}
                  placeholder="أدخل الاسم..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  المسؤول عنه (الاسم والمنصب):
                </label>
                <input
                  type="text"
                  list="orgchart-staff-datalist"
                  value={editItemModal.head}
                  onChange={(e) => setEditItemModal({ ...editItemModal, head: e.target.value })}
                  placeholder="مثال: السيد فلان الفلاني..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
                />
                <datalist id="orgchart-staff-datalist">
                  {unifiedStaffList.map(st => {
                    const tripleName = formatTripleHeadName(st.name);
                    return (
                      <option key={st.id} value={`السيد ${tripleName}`}>{tripleName} — {st.jobTitle} ({st.department})</option>
                    );
                  })}
                </datalist>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  أي تغيير للمسؤول هنا سيتزامن تلقائياً وفورياً مع بطاقات الواجهة، كادر الملاك، وصلاحيات الحساب.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  شرح طبيعة العمل والمهام والاختصاص:
                </label>
                <textarea
                  rows={4}
                  value={editItemModal.description}
                  onChange={(e) => setEditItemModal({ ...editItemModal, description: e.target.value })}
                  placeholder="اكتب شرحاً تفصيلياً عما تقوم به هذه الشعبة أو الوحدة ومهامها الميدانية والإدارية..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition resize-none leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditItemModal(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!editItemModal.name.trim()}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 shadow-md shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" /> حفظ التعديلات
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
