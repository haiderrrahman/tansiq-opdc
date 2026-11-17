'use client';

/**
 * الدراسة التحليلية والإنفوغرافيك للموقف الكلي (لكل المواقف غير موقف الكميات الأسبوعي الذي له لوحته الخاصة):
 * حصة كل شعبة وكل فرع من المجموع بالنسب المئوية، نسبة الالتزام بالإدخال، المقارنة مع الفترة السابقة،
 * ودراسة مكتوبة تُستخرج من الأرقام نفسها. كل الأرقام من نفس مجاميع الجدول (item) بلا حساب مستقل.
 */
import React, { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Sparkles, PieChart as PieIcon, TrendingUp, TrendingDown, CheckCircle2, AlertTriangle, Printer, Minus, BarChart3 } from 'lucide-react';

type Field = { name: string; label: string };
type Props = {
  item: any;
  prevItem?: any;
  prevLabel?: string;
  periodText: string;
  theme: string;
  sumFields: Field[];
  avgFields: Field[];
};

const DIV_COLORS = ['#06b6d4', '#f59e0b', '#10b981', '#8b5cf6'];
const num = (v: any) => Number(String(v ?? 0).replace(/,/g, '')) || 0;
const fmt = (v: number) => (Math.round(v * 100) / 100).toLocaleString('en-US');
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const shortDiv = (name: string) =>
  String(name || '')
    .replace('شعبة متابعة المنطقة الجنوبية وفرع واسط', 'الجنوبية وواسط')
    .replace('شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'المركزية (بغداد)')
    .replace('شعبة متابعة فروع الفرات الأوسط', 'الفرات الأوسط')
    .replace('شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'الغربية وكركوك وديالى');
const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default function MonthlyStudyInfographic({ item, prevItem, prevLabel, periodText, theme, sumFields, avgFields }: Props) {
  const [fieldName, setFieldName] = useState<string>(sumFields[0]?.name || '');
  const field = sumFields.find((f) => f.name === fieldName) || sumFields[0];
  const dark = theme === 'dark';

  const data = useMemo(() => {
    const allBranches = item.divisionRows.flatMap((d: any) => d.branchRows.map((b: any) => ({ ...b, prefix: d.prefix })));
    const totalBranches = allBranches.length;
    const reported = allBranches.filter((b: any) => b.count > 0);
    const missing = allBranches.filter((b: any) => b.count === 0);
    const grand = field ? num(item.grandValues[field.name]) : 0;
    const prevGrand = field && prevItem ? num(prevItem.grandValues[field.name]) : 0;
    const prevHasData = Boolean(prevItem && prevItem.grandCount > 0);

    const divisions: any[] = item.divisionRows.map((d: any, i: number) => {
      const value = field ? num(d.values[field.name]) : 0;
      const prevDiv = prevItem?.divisionRows?.find((x: any) => x.prefix === d.prefix);
      const prevValue = field && prevDiv ? num(prevDiv.values[field.name]) : 0;
      const total = d.branchRows.length;
      const rep = d.branchRows.filter((b: any) => b.count > 0).length;
      return {
        prefix: d.prefix,
        name: shortDiv(d.division),
        fullName: d.division,
        value,
        share: pct(value, grand),
        count: d.count,
        branchesTotal: total,
        branchesReported: rep,
        compliance: pct(rep, total),
        prevValue,
        change: prevHasData && prevValue > 0 ? Math.round(((value - prevValue) / prevValue) * 1000) / 10 : null,
        color: DIV_COLORS[i % DIV_COLORS.length],
      };
    });

    const branches = reported
      .map((b: any) => ({
        name: b.branch,
        division: shortDiv(b.division),
        value: field ? num(b.values[field.name]) : 0,
        color: DIV_COLORS[Math.max(0, item.divisionRows.findIndex((d: any) => d.prefix === b.prefix)) % DIV_COLORS.length],
      }))
      .sort((a: any, b: any) => b.value - a.value)
      .map((b: any) => ({ ...b, share: pct(b.value, grand) }));

    const change = prevHasData && prevGrand > 0 ? Math.round(((grand - prevGrand) / prevGrand) * 1000) / 10 : null;
    return { totalBranches, reported, missing, grand, prevGrand, prevHasData, divisions, branches, change };
  }, [item, prevItem, field]);

  // الدراسة المكتوبة: جمل تُبنى من الأرقام أعلاه فقط
  const study = useMemo(() => {
    const lines: { tone: 'info' | 'good' | 'warn'; text: string }[] = [];
    const compliance = pct(data.reported.length, data.totalBranches);
    lines.push({
      tone: compliance === 100 ? 'good' : compliance >= 60 ? 'info' : 'warn',
      text: `أدخل الموقف ${data.reported.length} من أصل ${data.totalBranches} فرعاً وجهة (نسبة الالتزام ${compliance}%) بمجموع ${item.grandCount} قيداً.`,
    });
    if (data.missing.length > 0) {
      lines.push({ tone: 'warn', text: `لم يرد إدخال من: ${data.missing.map((b: any) => b.branch).join('، ')} — المجموع الكلي لا يشملها.` });
    }
    if (field && data.grand > 0) {
      lines.push({ tone: 'info', text: `بلغ المجموع الكلي لـ«${field.label}» ${fmt(data.grand)} للشعب الأربعة.` });
      const ranked = [...data.divisions].filter((d: any) => d.value > 0).sort((a, b) => b.value - a.value);
      if (ranked.length > 0) {
        const top = ranked[0];
        lines.push({ tone: 'good', text: `أعلى شعبة: ${top.name} بـ ${fmt(top.value)} تمثل ${top.share}% من المجموع.` });
        if (ranked.length > 1) {
          const low = ranked[ranked.length - 1];
          lines.push({ tone: 'info', text: `أدنى شعبة: ${low.name} بـ ${fmt(low.value)} تمثل ${low.share}% من المجموع.` });
        }
      }
      const withValue = data.branches.filter((b: any) => b.value > 0);
      if (withValue.length > 0) {
        const tb = withValue[0];
        lines.push({ tone: 'good', text: `أعلى فرع: ${tb.name} — ${tb.division} — بـ ${fmt(tb.value)} أي ${tb.share}% من المجموع.` });
        if (withValue.length > 1) {
          const lb = withValue[withValue.length - 1];
          lines.push({ tone: 'info', text: `أدنى فرع مُدخل: ${lb.name} — ${lb.division} — بـ ${fmt(lb.value)} أي ${lb.share}%.` });
        }
        if (withValue.length >= 4) {
          const top3 = withValue.slice(0, 3).reduce((s: number, b: any) => s + b.value, 0);
          lines.push({ tone: 'info', text: `أعلى ثلاثة فروع (${withValue.slice(0, 3).map((b: any) => b.name).join('، ')}) تشكل ${pct(top3, data.grand)}% من المجموع، ومعدل الفرع الواحد ${fmt(data.grand / withValue.length)}.` });
        }
      }
      if (data.change !== null) {
        lines.push({
          tone: data.change >= 0 ? 'good' : 'warn',
          text: `مقارنة مع ${prevLabel || 'الفترة السابقة'} (${fmt(data.prevGrand)}): ${data.change >= 0 ? 'ارتفاع' : 'انخفاض'} بنسبة ${Math.abs(data.change)}%.`,
        });
      } else if (prevItem && !data.prevHasData) {
        lines.push({ tone: 'info', text: `لا توجد إدخالات في ${prevLabel || 'الفترة السابقة'} للمقارنة.` });
      }
    } else if (field) {
      lines.push({ tone: 'warn', text: `لا توجد قيم مُدخلة لـ«${field.label}» في هذه الفترة.` });
    }
    avgFields.forEach((f) => {
      const v = num(item.grandValues[f.name]);
      if (v > 0) lines.push({ tone: 'info', text: `معدل «${f.label}» على مستوى الشعب: ${fmt(v)}${/نسبة|%/.test(f.label) ? '%' : ''}.` });
    });
    return lines;
  }, [data, field, item, prevItem, prevLabel, avgFields]);

  const card = `p-6 rounded-[2.5rem] border backdrop-blur-xl ${dark ? 'bg-slate-900/70 border-slate-700/60 shadow-xl' : 'bg-white border-slate-200 shadow-md'}`;
  const pieData = data.divisions.filter((d: any) => d.value > 0);

  const printStudy = () => {
    const rowsDiv = data.divisions.map((d) => `<tr><td style="text-align:right">${esc(d.fullName)}</td><td>${fmt(d.value)}</td><td>${d.share}%</td><td>${d.branchesReported} / ${d.branchesTotal} (${d.compliance}%)</td><td>${d.count}</td><td>${d.change === null ? '-' : `${d.change > 0 ? '+' : ''}${d.change}%`}</td></tr>`).join('');
    const rowsBr = data.branches.map((b: any, i: number) => `<tr><td>${i + 1}</td><td style="text-align:right">${esc(b.name)}</td><td>${esc(b.division)}</td><td>${fmt(b.value)}</td><td>${b.share}%</td><td style="text-align:right;padding:2px 6px"><div style="height:11px;background:${b.color};width:${Math.max(1, b.share)}%"></div></td></tr>`).join('');
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>${esc(item.report.title)}</title><style>@page{size:A4 portrait;margin:9mm}*{box-sizing:border-box;margin:0;padding:0}body{direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#11271c;-webkit-print-color-adjust:exact;print-color-adjust:exact}.title{background:#0c3a2a;color:#fff;text-align:center;font-weight:900;font-size:16px;padding:9px;border:1px solid #111}.meta{background:#dbeafe;text-align:center;font-weight:900;font-size:13px;padding:7px;border:1px solid #111;border-top:0;margin-bottom:9px}h3{font-size:13px;margin:10px 0 5px;font-weight:900}table{width:100%;border-collapse:collapse}th,td{border:1px solid #111;text-align:center;padding:4px 5px;font-size:11px;font-weight:700}th{background:#e5e7eb;font-weight:900}li{font-size:12px;font-weight:700;line-height:1.9;margin-right:16px}.tot td{background:#fef3c7;font-weight:900}</style></head><body><div class="title">شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</div><div class="meta">الدراسة التحليلية — ${esc(item.report.title)} / ${esc(periodText)}${field ? ` / المؤشر: ${esc(field.label)}` : ''}</div><h3>أولاً: الدراسة</h3><ul>${study.map((l) => `<li>${esc(l.text)}</li>`).join('')}</ul><h3>ثانياً: حصة الشعب من المجموع</h3><table><thead><tr><th>الشعبة</th><th>${esc(field?.label || 'القيمة')}</th><th>النسبة من المجموع</th><th>الفروع المُدخلة (الالتزام)</th><th>القيود</th><th>التغير عن ${esc(prevLabel || 'السابق')}</th></tr></thead><tbody>${rowsDiv}<tr class="tot"><td>المجموع الكلي للشعب الأربعة</td><td>${fmt(data.grand)}</td><td>100%</td><td>${data.reported.length} / ${data.totalBranches} (${pct(data.reported.length, data.totalBranches)}%)</td><td>${item.grandCount}</td><td>${data.change === null ? '-' : `${data.change > 0 ? '+' : ''}${data.change}%`}</td></tr></tbody></table><h3>ثالثاً: ترتيب الفروع ونسبها</h3><table><thead><tr><th style="width:6%">ت</th><th>الفرع</th><th>الشعبة</th><th>${esc(field?.label || 'القيمة')}</th><th style="width:11%">النسبة</th><th style="width:28%">التمثيل</th></tr></thead><tbody>${rowsBr}</tbody></table></body></html>`;
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(iframe);
    const d = iframe.contentWindow?.document;
    if (!d) return;
    d.open(); d.write(html); d.close();
    setTimeout(() => { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); setTimeout(() => document.body.removeChild(iframe), 1000); }, 400);
  };

  return (
    <div className="space-y-6">
      {/* العنوان واختيار المؤشر */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-black text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-400" /> الدراسة التحليلية والإنفوغرافيك — {periodText}
          </h3>
          <button type="button" onClick={printStudy} className="no-print px-4 py-2 rounded-2xl font-black text-xs flex items-center gap-2 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white shadow-lg">
            <Printer className="w-4 h-4" /> طباعة الدراسة (PDF)
          </button>
        </div>
        {sumFields.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 mt-4 no-print">
            <span className="text-xs font-black text-slate-400">المؤشر:</span>
            {sumFields.map((f) => (
              <button key={f.name} type="button" onClick={() => setFieldName(f.name)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${field?.name === f.name ? 'bg-cyan-600 text-white shadow-md' : dark ? 'bg-slate-800/60 text-slate-400 hover:text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* بطاقات: المجموع، الالتزام، التغير */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={card}>
          <p className="text-xs font-black text-slate-400 mb-1">{field ? `المجموع الكلي — ${field.label}` : 'عدد القيود'}</p>
          <div className="text-3xl font-black text-cyan-400">{field ? fmt(data.grand) : item.grandCount}</div>
          <p className="text-xs font-bold text-slate-400 mt-1">{item.grandCount} قيد من الشعب الأربعة</p>
        </div>
        <div className={card}>
          <p className="text-xs font-black text-slate-400 mb-1">نسبة الالتزام بالإدخال</p>
          <div className={`text-3xl font-black ${data.missing.length === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>{pct(data.reported.length, data.totalBranches)}%</div>
          <p className="text-xs font-bold text-slate-400 mt-1">{data.reported.length} من {data.totalBranches} فرعاً وجهة</p>
        </div>
        <div className={card}>
          <p className="text-xs font-black text-slate-400 mb-1">التغير عن {prevLabel || 'الفترة السابقة'}</p>
          {data.change === null ? (
            <div className="text-2xl font-black text-slate-400 flex items-center gap-2"><Minus className="w-5 h-5" /> لا توجد مقارنة</div>
          ) : (
            <div className={`text-3xl font-black flex items-center gap-2 ${data.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {data.change >= 0 ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
              {data.change > 0 ? '+' : ''}{data.change}%
            </div>
          )}
          <p className="text-xs font-bold text-slate-400 mt-1">{data.prevHasData ? `السابق: ${fmt(data.prevGrand)}` : 'لا إدخالات سابقة'}</p>
        </div>
      </div>

      {/* حصة الشعب */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className={`${card} lg:col-span-2`}>
          <h4 className="font-black text-sm flex items-center gap-2 mb-2"><PieIcon className="w-4 h-4 text-cyan-400" /> حصة كل شعبة من المجموع</h4>
          {pieData.length > 0 ? (
            <>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88} paddingAngle={2} stroke="none">
                      {pieData.map((d) => <Cell key={d.prefix} fill={d.color} />)}
                    </Pie>
                    <Tooltip formatter={(v: any, n: any) => [`${fmt(Number(v))} (${pct(Number(v), data.grand)}%)`, n]} contentStyle={{ backgroundColor: dark ? '#12201aee' : '#ffffffee', borderRadius: '14px', border: 'none', fontWeight: 'bold' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5">
                {data.divisions.map((d) => (
                  <div key={d.prefix} className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: d.color }} />{d.name}</span>
                    <span className="font-black" style={{ color: d.color }}>{d.share}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm font-bold text-slate-400">لا توجد قيم لهذا المؤشر</div>
          )}
        </div>

        <div className={`${card} lg:col-span-3 overflow-x-auto`}>
          <h4 className="font-black text-sm flex items-center gap-2 mb-3"><BarChart3 className="w-4 h-4 text-cyan-400" /> مقارنة الشعب الأربعة</h4>
          <table className="w-full text-xs text-center min-w-[520px]">
            <thead>
              <tr className={dark ? 'text-slate-300 bg-slate-800' : 'text-slate-700 bg-slate-100'}>
                <th className="p-2.5 font-black text-right">الشعبة</th>
                <th className="p-2.5 font-black">{field?.label || 'القيمة'}</th>
                <th className="p-2.5 font-black">النسبة</th>
                <th className="p-2.5 font-black">الالتزام</th>
                <th className="p-2.5 font-black">التغير</th>
              </tr>
            </thead>
            <tbody>
              {data.divisions.map((d) => (
                <tr key={d.prefix} className={`border-t ${dark ? 'border-white/5' : 'border-slate-200'}`}>
                  <td className="p-2.5 font-black text-right" style={{ color: d.color }}>{d.name}</td>
                  <td className="p-2.5 font-black">{fmt(d.value)}</td>
                  <td className="p-2.5">
                    <div className="flex items-center gap-2">
                      <div className={`flex-1 h-2 rounded-full ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}><div className="h-2 rounded-full" style={{ width: `${Math.min(100, d.share)}%`, background: d.color }} /></div>
                      <span className="font-black w-12 text-left">{d.share}%</span>
                    </div>
                  </td>
                  <td className="p-2.5 font-bold">
                    <span className={d.compliance === 100 ? 'text-emerald-400' : d.compliance > 0 ? 'text-amber-400' : 'text-rose-400'}>{d.branchesReported}/{d.branchesTotal} ({d.compliance}%)</span>
                  </td>
                  <td className={`p-2.5 font-black ${d.change === null ? 'text-slate-400' : d.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {d.change === null ? '-' : `${d.change > 0 ? '+' : ''}${d.change}%`}
                  </td>
                </tr>
              ))}
              <tr className={`border-t-2 font-black ${dark ? 'border-cyan-500/40 text-cyan-300 bg-cyan-950/40' : 'border-cyan-300 text-slate-800 bg-cyan-50'}`}>
                <td className="p-2.5 text-right">المجموع الكلي</td>
                <td className="p-2.5">{fmt(data.grand)}</td>
                <td className="p-2.5">100%</td>
                <td className="p-2.5">{data.reported.length}/{data.totalBranches} ({pct(data.reported.length, data.totalBranches)}%)</td>
                <td className="p-2.5">{data.change === null ? '-' : `${data.change > 0 ? '+' : ''}${data.change}%`}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ترتيب الفروع ونسبها */}
      {field && data.branches.length > 0 && (
        <div className={card}>
          <h4 className="font-black text-sm flex items-center gap-2 mb-4"><BarChart3 className="w-4 h-4 text-cyan-400" /> ترتيب الفروع ونسبة كل فرع من المجموع ({field.label})</h4>
          <div className="space-y-2">
            {data.branches.map((b: any, i: number) => (
              <div key={`${b.name}-${i}`} className="flex items-center gap-3 text-xs">
                <span className="w-5 text-slate-400 font-black">{i + 1}</span>
                <span className="w-32 sm:w-44 font-black truncate" title={`${b.name} — ${b.division}`}>{b.name}</span>
                <div className={`flex-1 h-4 rounded-md overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                  <div className="h-4 rounded-md" style={{ width: `${Math.max(b.value > 0 ? 1 : 0, Math.min(100, data.branches[0].value > 0 ? (b.value / data.branches[0].value) * 100 : 0))}%`, background: b.color }} />
                </div>
                <span className="w-24 text-left font-black">{fmt(b.value)}</span>
                <span className="w-14 text-left font-black" style={{ color: b.color }}>{b.share}%</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 mt-4 text-[11px] font-bold text-slate-400">
            {data.divisions.map((d) => <span key={d.prefix} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: d.color }} />{d.name}</span>)}
          </div>
        </div>
      )}

      {/* الدراسة المكتوبة */}
      <div className={card}>
        <h4 className="font-black text-sm flex items-center gap-2 mb-3"><Sparkles className="w-4 h-4 text-cyan-400" /> الدراسة</h4>
        <ul className="space-y-2">
          {study.map((l, i) => (
            <li key={i} className="flex items-start gap-2.5 text-sm font-bold leading-7">
              {l.tone === 'good' ? <CheckCircle2 className="w-4 h-4 mt-1.5 text-emerald-400 shrink-0" /> : l.tone === 'warn' ? <AlertTriangle className="w-4 h-4 mt-1.5 text-amber-400 shrink-0" /> : <span className="w-2 h-2 mt-2.5 mr-1 ml-1 rounded-full bg-cyan-400 shrink-0" />}
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
