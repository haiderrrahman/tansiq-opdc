"use client";

import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Building, GitBranch, Users, ChevronDown, ChevronUp, Plus, Edit, Trash2, Save, X, Download, Truck, Car, Monitor, Target, MapPin, Package, Award } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { globalShowConfirm } from '@/components/UIProvider';

export interface OrgNode {
  id: string;
  label: string;
  type: 'department' | 'branch' | 'unit' | 'independent_unit';
  children?: OrgNode[];
}

const DEFAULT_ORG_STRUCTURE: OrgNode = {
  id: 'dept_central',
  label: 'قسم التنسيق والمتابعة المركزي',
  type: 'department',
  children: [
    {
      id: 'indep_quality',
      label: 'وحدة الجودة وتقييم الأداء المؤسسي',
      type: 'independent_unit'
    },
    {
      id: 'branch_admin',
      label: 'شعبة الادارة والحاسبة',
      type: 'branch',
      children: [
        { id: 'u_fingerprint', label: 'وحدة البصمة', type: 'unit' },
        { id: 'u_incoming', label: 'وحدة الوارد', type: 'unit' },
        { id: 'u_outgoing', label: 'وحدة الصادر', type: 'unit' },
        { id: 'u_archive', label: 'وحدة الارشفة', type: 'unit' },
        { id: 'u_telegraph', label: 'وحدة الابراق', type: 'unit' },
        { id: 'u_archive_mgmt', label: 'وحدة إدارة الارشفة', type: 'unit' },
      ]
    },
    {
      id: 'branch_central',
      label: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
      type: 'branch',
      children: [
        { id: 'u_general_hq', label: 'وحدة المتابعة العامة في مقر الشركة', type: 'unit' },
        { id: 'u_tech_baghdad', label: 'وحدة المتابعة الفنية لهيأة توزيع بغداد', type: 'unit' },
        { id: 'u_elec_stations', label: 'وحدة متابعة محطات الكهرباء', type: 'unit' },
        { id: 'u_depots_private_trans', label: 'وحدة متابعة المستودعات والشركات الناقلة الاهلية', type: 'unit' },
        { id: 'u_heavy_trans', label: 'وحدة متابعة نشاط النقل الثقيل', type: 'unit' },
      ]
    },
    {
      id: 'branch_tankers',
      label: 'شعبة متابعة الحوضيات',
      type: 'branch',
      children: [
        { id: 'u_tankers_baghdad', label: 'وحدة متابعة الحوضيات / بغداد-كركوك-ديالى-واسط', type: 'unit' },
        { id: 'u_tankers_middle', label: 'وحدة متابعة الحوضيات/الفرات الاوسط', type: 'unit' },
        { id: 'u_tankers_south', label: 'وحدة متابعة الحوضيات / الجنوبية', type: 'unit' },
        { id: 'u_tankers_west', label: 'وحدة متابعة الحوضيات / الغربية', type: 'unit' },
      ]
    },
    {
      id: 'branch_private_trans',
      label: 'شعبة النقل الاهلي',
      type: 'branch',
      children: [
        { id: 'u_loading_sites', label: 'وحدة متابعة مواقع التحميل والتفريغ', type: 'unit' },
        { id: 'u_admin', label: 'وحدة الادارة', type: 'unit' },
        { id: 'u_ban_remove_ban', label: 'وحدة منع ورفع المنع الخاصة بالسائقين والحوضيات', type: 'unit' },
        { id: 'u_accreditation', label: 'وحدة الاعتمادية', type: 'unit' },
      ]
    },
    {
      id: 'branch_middle_euph',
      label: 'شعبة متابعة فروع الفرات الاوسط',
      type: 'branch',
      children: [
        { id: 'u_depots_middle', label: 'وحدة متابعة المستودعات', type: 'unit' },
        { id: 'u_tech_middle', label: 'وحدة المتابعة الفنية لهيأة توزيع الفرات الاوسط', type: 'unit' },
      ]
    },
    {
      id: 'branch_western',
      label: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
      type: 'branch',
      children: [
        { id: 'u_returns_private', label: 'وحدة المستودعات والشركات الناقلة الاهلية', type: 'unit' },
        { id: 'u_tech_western', label: 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربيه وفرعي كركوك وديالى', type: 'unit' },
      ]
    },
    {
      id: 'branch_southern',
      label: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
      type: 'branch',
      children: [
        { id: 'u_depots_south', label: 'وحدة متابعة المستودعات', type: 'unit' },
        { id: 'u_tech_south', label: 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط', type: 'unit' },
      ]
    },
    {
      id: 'branch_logistics',
      label: 'شعبة المتابعة اللوجستية',
      type: 'branch',
      children: [
        { id: 'u_investigation', label: 'وحدة متابعة اللجان التحقيقية', type: 'unit' },
        { id: 'u_audit', label: 'وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات', type: 'unit' },
        { id: 'u_correspondence', label: 'وحدة متابعة اجابات المراسلات', type: 'unit' },
      ]
    }
  ]
};

let uniqueIdCounter = 1;
const generateId = () => `node_${Date.now()}_${uniqueIdCounter++}`;

function cloneTree(node: OrgNode): OrgNode {
  return {
    ...node,
    children: node.children ? node.children.map(cloneTree) : undefined
  };
}

function updateNodeInTree(tree: OrgNode, id: string, newData: Partial<OrgNode>): OrgNode {
  if (tree.id === id) {
    return { ...tree, ...newData };
  }
  if (tree.children) {
    return { ...tree, children: tree.children.map(c => updateNodeInTree(c, id, newData)) };
  }
  return tree;
}

function removeNodeFromTree(tree: OrgNode, id: string): OrgNode {
  if (tree.children) {
    const filtered = tree.children.filter(c => c.id !== id);
    return {
      ...tree,
      children: filtered.map(c => removeNodeFromTree(c, id))
    };
  }
  return tree;
}

function addChildToTree(tree: OrgNode, parentId: string, child: OrgNode): OrgNode {
  if (tree.id === parentId) {
    return { ...tree, children: [...(tree.children || []), child] };
  }
  if (tree.children) {
    return { ...tree, children: tree.children.map(c => addChildToTree(c, parentId, child)) };
  }
  return tree;
}

function getDynamicIcon(node: OrgNode) {
  const label = node.label || '';
  if (node.type === 'department') return <Building className="w-6 h-6 mb-2 opacity-80" />;
  
  if (node.type === 'branch' || node.type === 'independent_unit') {
    if (label.includes('حاسبة') || label.includes('إدارة') || label.includes('ادارة')) return <Monitor className="w-5 h-5 mb-2 opacity-80" />;
    if (label.includes('مركزية')) return <Target className="w-5 h-5 mb-2 opacity-80" />;
    if (label.includes('حوضيات')) return <Truck className="w-5 h-5 mb-2 opacity-80" />;
    if (label.includes('نقل')) return <Car className="w-5 h-5 mb-2 opacity-80" />;
    if (label.includes('فرات') || label.includes('غربية') || label.includes('جنوبية')) return <MapPin className="w-5 h-5 mb-2 opacity-80" />;
    if (label.includes('لوجستية')) return <Package className="w-5 h-5 mb-2 opacity-80" />;
    if (label.includes('جودة')) return <Award className="w-5 h-5 mb-2 opacity-80" />;
    if (node.type === 'independent_unit') return <Users className="w-5 h-5 mb-2 opacity-80" />;
    return <GitBranch className="w-5 h-5 mb-2 opacity-80" />;
  }
  
  return <Users className="w-4 h-4 mb-2 opacity-80" />;
}

function OrgNodeComponent({ 
  node, 
  defaultOpen = false, 
  canEdit, 
  onEdit, 
  onAddChild, 
  onDelete 
}: { 
  node: OrgNode, 
  defaultOpen?: boolean,
  canEdit?: boolean,
  onEdit: (node: OrgNode) => void,
  onAddChild: (parentId: string) => void,
  onDelete: (id: string) => void
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const hasChildren = node.children && node.children.length > 0;

  const bgColors = {
    department: 'bg-indigo-600',
    branch: 'bg-slate-700 dark:bg-slate-800',
    unit: 'bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/30',
    independent_unit: 'bg-amber-500/10 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-500/30'
  };

  const textColors = {
    department: 'text-white',
    branch: 'text-white',
    unit: 'text-emerald-700 dark:text-emerald-300',
    independent_unit: 'text-amber-700 dark:text-amber-300'
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative group">
        <div 
          className={`relative z-10 flex flex-col items-center justify-center p-4 rounded-2xl shadow-lg transition-transform hover:scale-105 cursor-pointer max-w-[200px] text-center
            ${bgColors[node.type]} ${textColors[node.type]}
            ${node.type === 'department' ? 'w-64 h-24' : 'w-48 min-h-[80px]'}
          `}
          onClick={() => hasChildren && setIsOpen(!isOpen)}
        >
          {getDynamicIcon(node)}
          <span className={`font-bold leading-tight ${node.type === 'department' ? 'text-lg' : 'text-sm'}`}>
            {node.label}
          </span>
          
          {hasChildren && (
            <div className="absolute -bottom-3 bg-white dark:bg-slate-900 rounded-full p-1 shadow-md border border-slate-200 dark:border-slate-700 text-slate-500">
              {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          )}
        </div>

        {/* Edit Controls */}
        {canEdit && (
          <div className="absolute -top-3 -right-3 hidden group-hover:flex bg-white dark:bg-slate-800 rounded-lg shadow-xl border border-slate-200 dark:border-slate-700 p-1 z-20">
            <button onClick={(e) => { e.stopPropagation(); onEdit(node); }} className="p-1.5 text-indigo-500 hover:bg-indigo-50 dark:hover:bg-slate-700 rounded-md" title="تعديل">
              <Edit className="w-4 h-4"/>
            </button>
            <button onClick={(e) => { e.stopPropagation(); onAddChild(node.id); }} className="p-1.5 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-slate-700 rounded-md" title="إضافة فرع/وحدة">
              <Plus className="w-4 h-4"/>
            </button>
            {node.type !== 'department' && (
              <button onClick={(e) => { e.stopPropagation(); onDelete(node.id); }} className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-slate-700 rounded-md" title="حذف">
                <Trash2 className="w-4 h-4"/>
              </button>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {isOpen && hasChildren && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -20 }}
            className="flex flex-col items-center mt-6"
          >
            <div className="w-px h-6 bg-slate-300 dark:bg-slate-700 -mt-6"></div>
            <div className="flex flex-wrap justify-center gap-6 relative pt-4 border-t-2 border-slate-300 dark:border-slate-700 w-full px-4">
              {node.children!.map((child) => (
                <div key={child.id} className="relative flex flex-col items-center">
                  <div className="absolute -top-4 w-px h-4 bg-slate-300 dark:bg-slate-700"></div>
                  <OrgNodeComponent 
                    node={child} 
                    canEdit={canEdit} 
                    onEdit={onEdit} 
                    onAddChild={onAddChild} 
                    onDelete={onDelete} 
                  />
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function OrgChart({ canEdit = true }: { canEdit?: boolean }) {
  const [structure, setStructure] = useState<OrgNode | null>(null);
  const [loading, setLoading] = useState(true);
  
  const [editModal, setEditModal] = useState<{ isOpen: boolean, mode: 'edit' | 'add', node?: OrgNode, parentId?: string }>({ isOpen: false, mode: 'edit' });
  const [formData, setFormData] = useState({ label: '', type: 'unit' });

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'performance_org_chart', 'structure'), async (docSnap) => {
      if (docSnap.exists() && docSnap.data().data) {
        setStructure(docSnap.data().data as OrgNode);
      } else {
        if (!docSnap.metadata.fromCache) {
          const seeded = localStorage.getItem('org_chart_seeded');
          if (!seeded) {
            localStorage.setItem('org_chart_seeded', 'true');
            await setDoc(doc(db, 'performance_org_chart', 'structure'), { data: DEFAULT_ORG_STRUCTURE });
          }
        }
        setStructure(DEFAULT_ORG_STRUCTURE);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const saveStructure = async (newTree: OrgNode) => {
    setStructure(newTree); // Optimistic UI update
    await setDoc(doc(db, 'performance_org_chart', 'structure'), { data: newTree });
  };

  const handleEditNode = (node: OrgNode) => {
    setFormData({ label: node.label, type: node.type });
    setEditModal({ isOpen: true, mode: 'edit', node });
  };

  const handleAddChild = (parentId: string) => {
    setFormData({ label: '', type: 'unit' });
    setEditModal({ isOpen: true, mode: 'add', parentId });
  };

  const handleDeleteNode = (id: string) => {
    globalShowConfirm('هل أنت متأكد من حذف هذا الجزء؟ سيتم حذف جميع الفروع والوحدات المرتبطة به أيضاً.', async () => {
      if (!structure) return;
      const newTree = removeNodeFromTree(cloneTree(structure), id);
      await saveStructure(newTree);
    });
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!structure) return;
    let newTree = cloneTree(structure);
    
    if (editModal.mode === 'edit' && editModal.node) {
      newTree = updateNodeInTree(newTree, editModal.node.id, { label: formData.label, type: formData.type as any });
    } else if (editModal.mode === 'add' && editModal.parentId) {
      const newNode: OrgNode = {
        id: generateId(),
        label: formData.label,
        type: formData.type as any,
        children: []
      };
      newTree = addChildToTree(newTree, editModal.parentId, newNode);
    }
    
    await saveStructure(newTree);
    setEditModal({ isOpen: false, mode: 'edit' });
  };

  const exportPDF = () => {
    const chart = document.getElementById('org-chart-container');
    if (!chart) return;
    
    // Temporarily add some padding and make sure it has white background for the PDF
    const originalStyle = chart.style.cssText;
    chart.style.backgroundColor = '#ffffff';
    chart.style.padding = '40px';
    chart.style.borderRadius = '0';
    
    html2canvas(chart, { scale: 2, useCORS: true, backgroundColor: '#ffffff' }).then((canvas) => {
      chart.style.cssText = originalStyle;
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
        unit: 'px',
        format: [canvas.width, canvas.height]
      });
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
      pdf.save('هيكلية_القسم.pdf');
    });
  };

  if (loading || !structure) return <div className="p-10 text-center text-slate-500 font-bold">جاري تحميل الهيكلية...</div>;

  return (
    <div className="relative">
      <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-8 flex flex-col items-center" dir="rtl">
        <div className="w-full flex justify-between mb-4">
          {canEdit ? (
            <button onClick={() => {
              globalShowConfirm('هل أنت متأكد من إعادة تعيين الهيكلية إلى الافتراضية؟ سيتم مسح التعديلات الحالية.', async () => {
                await setDoc(doc(db, 'performance_org_chart', 'structure'), { data: DEFAULT_ORG_STRUCTURE });
                // local state will update automatically due to onSnapshot listener
              });
            }} className="px-4 py-2 bg-rose-600/10 text-rose-600 font-bold rounded-xl shadow-sm hover:bg-rose-600/20 transition-colors flex items-center gap-2">
              إعادة ضبط الهيكلية
            </button>
          ) : <div></div>}
          <button onClick={exportPDF} className="px-4 py-2 bg-slate-800 dark:bg-slate-700 text-white font-bold rounded-xl shadow-lg hover:bg-slate-700 dark:hover:bg-slate-600 transition-colors flex items-center gap-2">
            <Download className="w-4 h-4" /> تصدير PDF
          </button>
        </div>
        <div id="org-chart-container" className="overflow-x-auto overflow-y-hidden min-h-[600px] w-full flex justify-center py-10 pb-20">
          <div className="w-max min-w-full flex justify-center">
            <OrgNodeComponent 
              node={structure} 
              defaultOpen={true} 
              canEdit={canEdit}
              onEdit={handleEditNode}
              onAddChild={handleAddChild}
              onDelete={handleDeleteNode}
            />
          </div>
        </div>
      </div>

      {editModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" dir="rtl">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-6 border-b border-slate-200 dark:border-slate-800 pb-4">
              {editModal.mode === 'edit' ? 'تعديل البيانات' : 'إضافة فرع / وحدة جديدة'}
            </h3>
            <form onSubmit={handleSubmitModal} className="space-y-4">
              <div>
                <label className="block text-slate-500 font-bold mb-2">اسم التشكيل (شعبة، وحدة...)</label>
                <input required type="text" value={formData.label} onChange={e => setFormData({...formData, label: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 font-bold focus:outline-none focus:border-indigo-500" placeholder="مثال: وحدة الأفراد" />
              </div>
              
              {!(editModal.mode === 'edit' && editModal.node?.type === 'department') && (
                <div>
                  <label className="block text-slate-500 font-bold mb-2">نوع التشكيل</label>
                  <select value={formData.type} onChange={e => setFormData({...formData, type: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 font-bold focus:outline-none focus:border-indigo-500">
                    <option value="branch">شعبة</option>
                    <option value="unit">وحدة تابعة لشعبة</option>
                    <option value="independent_unit">وحدة مستقلة</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setEditModal({ isOpen: false, mode: 'edit' })} className="px-6 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                  إلغاء
                </button>
                <button type="submit" className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20 flex items-center gap-2">
                  <Save className="w-4 h-4"/> حفظ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
