import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, ChevronUp, Users, Building, GitBranch } from 'lucide-react';

interface OrgNode {
  id: string;
  label: string;
  type: 'department' | 'branch' | 'unit' | 'independent_unit';
  children?: OrgNode[];
}

const ORG_STRUCTURE: OrgNode = {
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
      label: 'شعبة الإدارة والحاسبة',
      type: 'branch',
      children: [
        { id: 'u_fingerprint', label: 'وحدة البصمة', type: 'unit' },
        { id: 'u_incoming', label: 'وحدة الوارد', type: 'unit' },
        { id: 'u_outgoing', label: 'وحدة الصادر', type: 'unit' },
        { id: 'u_archive', label: 'وحدة الارشفة', type: 'unit' },
        { id: 'u_papers', label: 'وحدة الاوراق', type: 'unit' },
        { id: 'u_archive_mgmt', label: 'وحدة ادارة الارشفة', type: 'unit' },
      ]
    },
    {
      id: 'branch_central',
      label: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
      type: 'branch',
      children: [
        { id: 'u_tech_hq', label: 'وحدة المتابعة الفنية في مقر الشركة', type: 'unit' },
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
        { id: 'u_tankers_baghdad', label: 'وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط', type: 'unit' },
        { id: 'u_tankers_middle', label: 'وحدة متابعة الحوضيات / الفرات الاوسط', type: 'unit' },
        { id: 'u_tankers_ban', label: 'وحدة متابعة المنع الخاص بالحوضيات', type: 'unit' },
        { id: 'u_tankers_restrictions', label: 'وحدة وضع ورفع القيد الخاص بالحوضيات', type: 'unit' },
      ]
    },
    {
      id: 'branch_private_trans',
      label: 'شعبة النقل الاهلي',
      type: 'branch',
      children: [
        { id: 'u_loading_sites', label: 'وحدة متابعة مواقع التحميل والتفريغ', type: 'unit' },
        { id: 'u_admin', label: 'وحدة الادارة', type: 'unit' },
        { id: 'u_stats', label: 'وحدة الاحصائية', type: 'unit' },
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
      label: 'شعبة متابعة المنطقة الغربية وفرع كركوك وديالى',
      type: 'branch',
      children: [
        { id: 'u_returns_private', label: 'وحدة المستردات والشركات الناقلة الاهلية', type: 'unit' },
        { id: 'u_tech_western', label: 'وحدة المتابعة الفنية', type: 'unit' },
      ]
    },
    {
      id: 'branch_southern',
      label: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
      type: 'branch',
      children: [
        { id: 'u_depots_south', label: 'وحدة متابعة المستودعات', type: 'unit' },
        { id: 'u_tech_south', label: 'وحدة المتابعة الفنية', type: 'unit' },
      ]
    },
    {
      id: 'branch_logistics',
      label: 'شعبة المتابعة اللوجستية',
      type: 'branch',
      children: [
        { id: 'u_investigation', label: 'وحدة متابعة اللجان التحقيقية', type: 'unit' },
        { id: 'u_audit', label: 'وحدة المتابعة التدقيقية / نقل الانظمة والبرامج الخاصة بالحوضيات', type: 'unit' },
        { id: 'u_correspondence', label: 'وحدة متابعة اجابات المراسلات', type: 'unit' },
      ]
    }
  ]
};

function OrgNodeComponent({ node, defaultOpen = false }: { node: OrgNode, defaultOpen?: boolean }) {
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
      <div 
        className={`relative z-10 flex flex-col items-center justify-center p-4 rounded-2xl shadow-lg transition-transform hover:scale-105 cursor-pointer max-w-[200px] text-center
          ${bgColors[node.type]} ${textColors[node.type]}
          ${node.type === 'department' ? 'w-64 h-24' : 'w-48 min-h-[80px]'}
        `}
        onClick={() => hasChildren && setIsOpen(!isOpen)}
      >
        {node.type === 'department' && <Building className="w-6 h-6 mb-2 opacity-80" />}
        {node.type === 'branch' && <GitBranch className="w-5 h-5 mb-2 opacity-80" />}
        {node.type === 'independent_unit' && <Users className="w-5 h-5 mb-2 opacity-80" />}
        <span className={`font-bold leading-tight ${node.type === 'department' ? 'text-lg' : 'text-sm'}`}>
          {node.label}
        </span>
        
        {hasChildren && (
          <div className="absolute -bottom-3 bg-white dark:bg-slate-900 rounded-full p-1 shadow-md border border-slate-200 dark:border-slate-700 text-slate-500">
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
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
              {node.children!.map((child, idx) => (
                <div key={child.id} className="relative flex flex-col items-center">
                  <div className="absolute -top-4 w-px h-4 bg-slate-300 dark:bg-slate-700"></div>
                  <OrgNodeComponent node={child} />
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function OrgChart() {
  return (
    <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-8 overflow-x-auto overflow-y-hidden min-h-[600px] flex justify-center" dir="rtl">
      <div className="py-10 pb-20 w-max min-w-full flex justify-center">
        <OrgNodeComponent node={ORG_STRUCTURE} defaultOpen={true} />
      </div>
    </div>
  );
}
