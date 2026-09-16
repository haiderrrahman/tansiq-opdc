import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
export function generateInfographicHtml(
  productsList: any[],
  branchStationsMap: Map<string, any>,
  periodText: string,
  daysCurrent: number = 7,
  daysPrevious: number = 7
) {
  const isBenzene = (name: string) => name.includes('بنزين');
  
  const benzeneProducts = productsList.filter(p => isBenzene(p.name));
  const otherProducts = productsList.filter(p => !isBenzene(p.name));

  let htmlParts: string[] = [];

  // Generate Benzene Page
  if (benzeneProducts.length > 0) {
    htmlParts.push(generateBenzenePage(benzeneProducts, periodText, branchStationsMap, daysCurrent, daysPrevious));
  }

  // Generate Other Products Pages
  otherProducts.forEach(prod => {
    htmlParts.push(generateSingleProductPage(prod, periodText, branchStationsMap, daysCurrent, daysPrevious));
  });

  return `
    <!doctype html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8"/>
      <title>الانفوجرافيك الاحترافي</title>
      <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
      <style>
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        body { 
          width: 100%; 
          direction: rtl; 
          font-family: 'Tajawal', sans-serif; 
          color: #1e293b; 
          background: #f1f5f9; 
          margin: 0; 
          padding: 0;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .page {
          width: 210mm;
          min-height: 297mm;
          padding: 10mm;
          margin: 0 auto;
          background: white;
          page-break-after: always;
          position: relative;
        }
        .header {
          text-align: center;
          margin-bottom: 20px;
          border-bottom: 3px solid #1e40af;
          padding-bottom: 15px;
        }
        .header h4 { margin: 0; color: #64748b; font-size: 16px; font-weight: 800; }
        .header h1 { margin: 5px 0; color: #1e3a8a; font-size: 26px; font-weight: 900; }
        .header h3 { margin: 0; color: #3b82f6; font-size: 18px; font-weight: 800; }

        .cards-row {
          display: flex;
          gap: 15px;
          margin-bottom: 15px;
        }
        .card {
          flex: 1;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 15px;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
          text-align: center;
          position: relative;
          overflow: hidden;
        }
        .card::before {
          content: "";
          position: absolute;
          top: 0; right: 0; left: 0;
          height: 4px;
        }
        .card.blue::before { background: #3b82f6; }
        .card.green::before { background: #10b981; }
        .card.orange::before { background: #f59e0b; }
        .card.purple::before { background: #8b5cf6; }
        .card.red::before { background: #ef4444; }

        .card-title { font-size: 14px; color: #64748b; font-weight: 800; margin-bottom: 8px; }
        .card-value { font-size: 24px; font-weight: 900; color: #0f172a; margin-bottom: 5px; }
        .card-sub { font-size: 13px; font-weight: 800; }
        .text-green { color: #10b981; }
        .text-red { color: #ef4444; }

        .section-title {
          font-size: 18px;
          font-weight: 900;
          color: #1e3a8a;
          margin: 20px 0 10px;
          border-right: 4px solid #1e40af;
          padding-right: 10px;
        }

        .products-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 15px;
        }
        .product-card {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 12px;
          padding: 15px;
        }
        .product-card h3 { margin: 0 0 10px; color: #0f172a; font-size: 18px; font-weight: 900; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; }
        .stat-row { display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 6px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 4px;}
        .stat-row:last-child { border: none; }
        .stat-label { color: #475569; font-weight: 700; }
        .stat-val { color: #0f172a; font-weight: 900; }

        table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 12px; font-weight: 600; }
        th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: center; }
        th { background: #f1f5f9; color: #1e3a8a; font-weight: 900; font-size: 13px; }
        tbody tr:nth-child(even) { background: #f8fafc; }
        .diff-pos { color: #10b981; direction: ltr; font-weight: bold; }
        .diff-neg { color: #ef4444; direction: ltr; font-weight: bold; }

      </style>
    </head>
    <body>
      ${htmlParts.join('')}
    </body>
    </html>
  `;
}

function generateBenzenePage(benzeneProducts: any[], periodText: string, branchStationsMap: Map<string, any>, daysCurrent: number, daysPrevious: number) {
  // Aggregate Benzene Totals
  let grandTotalQty = 0;
  let grandTotalPrev = 0;
  let grandTotalDaily = 0;
  
  // To find highest/lowest branch across all benzene, we aggregate by branch first
  const branchAgg = new Map<string, any>();

  benzeneProducts.forEach(prod => {
    grandTotalQty += prod.totalWeeklyQty;
    grandTotalPrev += prod.totalPreviousWeekQty;
    grandTotalDaily += prod.totalDailyAverage;

    prod.branches.forEach((b: any) => {
      if (!branchAgg.has(b.branch)) {
        branchAgg.set(b.branch, { name: b.branch, qty: 0, prev: 0 });
      }
      const agg = branchAgg.get(b.branch);
      agg.qty += b.weeklyQty;
      agg.prev += b.previousWeekQty;
    });
  });

  const branchAggList = Array.from(branchAgg.values()).sort((a, b) => b.qty - a.qty);
  const highestBranch = branchAggList.length > 0 ? branchAggList[0] : null;
  const lowestBranch = branchAggList.length > 0 ? branchAggList[branchAggList.length - 1] : null;

  const diffTotal = grandTotalQty - grandTotalPrev;
  const diffPercent = grandTotalPrev > 0 ? ((diffTotal / grandTotalPrev) * 100).toFixed(1) : '0';
  const isPos = diffTotal > 0;

  // Aggregate Stations
  let totalGov = 0;
  let totalPriv = 0;
  branchStationsMap.forEach(v => {
    totalGov += v.govStations;
    totalPriv += v.privateStations;
  });
  const totalStations = totalGov + totalPriv;

  const govPct = totalStations > 0 ? (totalGov / totalStations * 100) : 0;
  const privPct = totalStations > 0 ? (totalPriv / totalStations * 100) : 0;

  const benzeneCards = benzeneProducts.map(prod => {
    const pDiff = prod.totalWeeklyQty - prod.totalPreviousWeekQty;
    const pIsPos = pDiff > 0;
    
    let prodGovQty = 0;
    let prodPrivQty = 0;
    prod.branches.forEach((b:any) => {
      prodGovQty += (Number(b.govWeeklyQty) || 0);
      prodPrivQty += (Number(b.privateWeeklyQty) || 0);
    });

    return `
      <div class="product-card">
        <h3>${prod.name}</h3>
        <div class="stat-row">
          <span class="stat-label">الكمية الكلية:</span>
          <span class="stat-val text-blue-800">${prod.totalWeeklyQty.toLocaleString()} لتر</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">الأسبوع السابق:</span>
          <span class="stat-val">${prod.totalPreviousWeekQty.toLocaleString()}</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">المعدل اليومي:</span>
          <span class="stat-val">${prod.totalDailyAverage.toLocaleString()}</span>
        </div>
        <div class="stat-row" style="margin-top:10px; border:none;">
          <div style="flex:1; text-align:center;">
            <div style="color:#10b981; font-size:10px;">أعلى فرع</div>
            <div style="font-weight:900; font-size:11px;">${prod.highestBranch ? prod.highestBranch.branch : '-'}</div>
            <div style="font-size:10px; color:#64748b;">${prod.highestBranch ? prod.highestBranch.weeklyQty.toLocaleString() : '-'}</div>
          </div>
          <div style="flex:1; text-align:center;">
            <div style="color:#ef4444; font-size:10px;">أقل فرع</div>
            <div style="font-weight:900; font-size:11px;">${prod.lowestBranch ? prod.lowestBranch.branch : '-'}</div>
            <div style="font-size:10px; color:#64748b;">${prod.lowestBranch ? prod.lowestBranch.weeklyQty.toLocaleString() : '-'}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="page">
      <div class="header">
        <h4>شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h4>
        <h1>مؤشرات التوزيع - البنزين بأنواعه (محسن، سوبر، عادي، ممتاز)</h1>
        <h3>${periodText}</h3>
      </div>

      <div class="cards-row">
        <div class="card blue">
          <div class="card-title">الكمية المجهزة الكلية</div>
          <div class="card-value">${grandTotalQty.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
          <div class="card-sub ${isPos ? 'text-green' : 'text-red'}">${isPos ? '+' : ''}${diffPercent}% (${diffTotal.toLocaleString()})</div>
        </div>
        <div class="card purple">
          <div class="card-title">المعدل اليومي الكلي</div>
          <div class="card-value">${grandTotalDaily.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
        </div>
        <div class="card orange">
          <div class="card-title">الكمية للأسبوع السابق</div>
          <div class="card-value">${grandTotalPrev.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
        </div>
      </div>

      <div class="cards-row" style="margin-top: 15px;">
        <div class="card" style="border-top: 4px solid #64748b;">
          <div class="card-title">أيام الأسبوع الحالي</div>
          <div class="card-value">${daysCurrent} <span style="font-size:12px;">يوم</span></div>
        </div>
        <div class="card" style="border-top: 4px solid #64748b;">
          <div class="card-title">أيام الأسبوع السابق</div>
          <div class="card-value">${daysPrevious} <span style="font-size:12px;">يوم</span></div>
        </div>
        <div class="card" style="border-top: 4px solid #64748b;">
          <div class="card-title">فرق الأيام</div>
          <div class="card-value">${daysCurrent - daysPrevious > 0 ? '+' : ''}${daysCurrent - daysPrevious} <span style="font-size:12px;">يوم</span></div>
        </div>
        <div class="card" style="border-top: 4px solid ${isPos ? '#10b981' : '#ef4444'};">
          <div class="card-title">الحيد (الفرق)</div>
          <div class="card-value ${isPos ? 'text-green' : 'text-red'}">${isPos ? '+' : ''}${diffTotal.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
        </div>
        <div class="card" style="border-top: 4px solid #f59e0b; flex: 1.5;">
          <div class="card-title">السبب</div>
          <div class="card-value" style="font-size: 14px; color: #94a3b8; text-align: right; padding-top: 8px;">
            ...........................................................
          </div>
        </div>
      </div>

      <div class="cards-row">
        <div class="card green" style="display:flex; align-items:center; justify-content:space-between; padding: 10px 20px;">
          <div style="text-align:right;">
            <div class="card-title" style="margin-bottom:8px; font-size: 14px;">إحصائيات المحطات (لجميع الفروع)</div>
            <div style="font-size:12px; font-weight:800; color:#1e40af; display: flex; align-items: center; gap: 5px;">
              <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:#3b82f6;"></span> حكومي: ${totalGov} محطة
            </div>
            <div style="font-size:12px; font-weight:800; color:#10b981; display: flex; align-items: center; gap: 5px; margin-top: 4px;">
              <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:#10b981;"></span> أهلي: ${totalPriv} محطة
            </div>
          </div>
          <div style="position:relative; width: 60px; height: 60px;">
            <svg viewBox="0 0 36 36" style="width: 100%; height: 100%;">
              <path stroke-dasharray="${govPct}, 100" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#3b82f6" stroke-width="4" />
              <path stroke-dasharray="${privPct}, 100" stroke-dashoffset="-${govPct}" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#10b981" stroke-width="4" />
              <text x="18" y="21.5" style="font-size: 10px; font-weight: 900; text-anchor: middle; fill: #0f172a;">${totalStations}</text>
            </svg>
          </div>
        </div>
        <div class="card red" style="display:flex; align-items:center; justify-content:space-around;">
          <div style="text-align:center;">
             <div class="card-title">أعلى الفروع تجهيزاً</div>
             <div style="color:#10b981; font-weight:900; font-size:16px;">${highestBranch ? highestBranch.name : '-'} (${highestBranch ? highestBranch.qty.toLocaleString() : '-'})</div>
          </div>
          <div style="text-align:center;">
             <div class="card-title">أقل الفروع تجهيزاً</div>
             <div style="color:#ef4444; font-weight:900; font-size:16px;">${lowestBranch ? lowestBranch.name : '-'} (${lowestBranch ? lowestBranch.qty.toLocaleString() : '-'})</div>
          </div>
        </div>
      </div>

      <div class="section-title">تفاصيل المنتجات ضمن هذه المجموعة</div>
      <div class="products-grid">
        ${benzeneCards}
      </div>
    </div>
  `;
}

function generateSingleProductPage(prod: any, periodText: string, branchStationsMap: Map<string, any>, daysCurrent: number, daysPrevious: number) {
  const diffTotal = prod.totalWeeklyQty - prod.totalPreviousWeekQty;
  const diffPercent = prod.totalPreviousWeekQty > 0 ? ((diffTotal / prod.totalPreviousWeekQty) * 100).toFixed(1) : '0';
  const isPos = diffTotal > 0;

  // Aggregate Stations
  let totalGov = 0;
  let totalPriv = 0;
  branchStationsMap.forEach(v => {
    totalGov += v.govStations;
    totalPriv += v.privateStations;
  });
  const totalStations = totalGov + totalPriv;
  const govPct = totalStations > 0 ? (totalGov / totalStations * 100) : 0;
  const privPct = totalStations > 0 ? (totalPriv / totalStations * 100) : 0;

  const highestBranch = prod.highestBranch;
  const lowestBranch = prod.lowestBranch;

  const validBranches = prod.branches.filter((b: any) => b.branch !== 'المجموع الكلي للشعب');

  const branchesHtml = validBranches.map((b: any) => {
    const diff = b.weeklyQty - b.previousWeekQty;
    const isP = diff > 0;
    return `
      <div style="background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:12px; margin-bottom:5px; box-shadow:0 2px 4px rgba(0,0,0,0.05); font-family: 'Tajawal', sans-serif;">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #f1f5f9; padding-bottom:8px; margin-bottom:8px;">
          <div style="font-weight:900; color:#0f172a; font-size:16px;">${b.branch}</div>
          <div style="font-size:11px; font-weight:800; background:#f8fafc; padding:3px 6px; border-radius:4px; border:1px solid #cbd5e1;">محطات: ${b.govStations} / ${b.privateStations}</div>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; font-family: 'Tajawal', sans-serif;">
          <div style="text-align:center;">
            <div style="color:#64748b; font-size:11px; font-weight:800; margin-bottom:4px;">المجهزة</div>
            <div style="font-weight:900; color:#1e3a8a; font-size:14px;">${b.weeklyQty.toLocaleString()}</div>
          </div>
          <div style="text-align:center;">
            <div style="color:#64748b; font-size:11px; font-weight:800; margin-bottom:4px;">السابق</div>
            <div style="font-weight:900; color:#475569; font-size:14px;">${b.previousWeekQty.toLocaleString()}</div>
          </div>
          <div style="text-align:center;">
            <div style="color:#64748b; font-size:11px; font-weight:800; margin-bottom:4px;">الفرق</div>
            <div class="${isP ? 'diff-pos' : 'diff-neg'}" style="font-size:14px;">${isP ? '+' : ''}${diff.toLocaleString()}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="page">
      <div class="header">
        <h4>شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h4>
        <h1>مؤشرات التوزيع - ${prod.name}</h1>
        <h3>${periodText}</h3>
      </div>

      <div class="cards-row">
        <div class="card blue">
          <div class="card-title">الكمية المجهزة الكلية</div>
          <div class="card-value">${prod.totalWeeklyQty.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
          <div class="card-sub ${isPos ? 'text-green' : 'text-red'}">${isPos ? '+' : ''}${diffPercent}% (${diffTotal.toLocaleString()})</div>
        </div>
        <div class="card purple">
          <div class="card-title">المعدل اليومي الكلي</div>
          <div class="card-value">${prod.totalDailyAverage.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
        </div>
        <div class="card orange">
          <div class="card-title">الكمية للأسبوع السابق</div>
          <div class="card-value">${prod.totalPreviousWeekQty.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
        </div>
      </div>

      <div class="cards-row" style="margin-top: 15px;">
        <div class="card" style="border-top: 4px solid #64748b;">
          <div class="card-title">أيام الأسبوع الحالي</div>
          <div class="card-value">${daysCurrent} <span style="font-size:12px;">يوم</span></div>
        </div>
        <div class="card" style="border-top: 4px solid #64748b;">
          <div class="card-title">أيام الأسبوع السابق</div>
          <div class="card-value">${daysPrevious} <span style="font-size:12px;">يوم</span></div>
        </div>
        <div class="card" style="border-top: 4px solid #64748b;">
          <div class="card-title">فرق الأيام</div>
          <div class="card-value">${daysCurrent - daysPrevious > 0 ? '+' : ''}${daysCurrent - daysPrevious} <span style="font-size:12px;">يوم</span></div>
        </div>
        <div class="card" style="border-top: 4px solid ${isPos ? '#10b981' : '#ef4444'};">
          <div class="card-title">الحيد (الفرق)</div>
          <div class="card-value ${isPos ? 'text-green' : 'text-red'}">${isPos ? '+' : ''}${diffTotal.toLocaleString()} <span style="font-size:12px;">لتر</span></div>
        </div>
        <div class="card" style="border-top: 4px solid #f59e0b; flex: 1.5;">
          <div class="card-title">السبب</div>
          <div class="card-value" style="font-size: 14px; color: #94a3b8; text-align: right; padding-top: 8px;">
            ...........................................................
          </div>
        </div>
      </div>

      <div class="cards-row">
        <div class="card green" style="display:flex; align-items:center; justify-content:space-between; padding: 10px 20px;">
          <div style="text-align:right;">
            <div class="card-title" style="margin-bottom:8px; font-size: 14px;">إحصائيات المحطات (لجميع الفروع)</div>
            <div style="font-size:12px; font-weight:800; color:#1e40af; display: flex; align-items: center; gap: 5px;">
              <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:#3b82f6;"></span> حكومي: ${totalGov} محطة
            </div>
            <div style="font-size:12px; font-weight:800; color:#10b981; display: flex; align-items: center; gap: 5px; margin-top: 4px;">
              <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:#10b981;"></span> أهلي: ${totalPriv} محطة
            </div>
          </div>
          <div style="position:relative; width: 60px; height: 60px;">
            <svg viewBox="0 0 36 36" style="width: 100%; height: 100%;">
              <path stroke-dasharray="${govPct}, 100" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#3b82f6" stroke-width="4" />
              <path stroke-dasharray="${privPct}, 100" stroke-dashoffset="-${govPct}" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#10b981" stroke-width="4" />
              <text x="18" y="21.5" style="font-size: 10px; font-weight: 900; text-anchor: middle; fill: #0f172a;">${totalStations}</text>
            </svg>
          </div>
        </div>
        <div class="card red" style="display:flex; align-items:center; justify-content:space-around;">
          <div style="text-align:center;">
             <div class="card-title">أعلى الفروع تجهيزاً</div>
             <div style="color:#10b981; font-weight:900; font-size:16px;">${highestBranch ? highestBranch.branch : '-'}</div>
             <div style="font-size:12px;">${highestBranch ? highestBranch.weeklyQty.toLocaleString() : '-'}</div>
          </div>
          <div style="text-align:center;">
             <div class="card-title">أقل الفروع تجهيزاً</div>
             <div style="color:#ef4444; font-weight:900; font-size:16px;">${lowestBranch ? lowestBranch.branch : '-'}</div>
             <div style="font-size:12px;">${lowestBranch ? lowestBranch.weeklyQty.toLocaleString() : '-'}</div>
          </div>
        </div>
      </div>

      <div class="section-title">التفاصيل حسب الفروع</div>
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px;">
        ${branchesHtml}
      </div>
    </div>
  `;
}

export function generateDetailedTablePdf(allRows: any[], periodText: string, title: string): string {
  const tableRows = allRows.map((row, index) => {
    const isSumRow = String(row.product).includes('المجموع') || row.isGrandTotal;
    
    return `
      <tr style="${isSumRow ? 'background-color: #fffbeb; font-weight: bold;' : ''}">
        <td style="text-align: right; padding-right: 10px;">${row.division || ''}</td>
        <td>${row.branch || ''}</td>
        <td>${row.gasOutlets || ''}</td>
        <td>${row.gasOilOutlets || ''}</td>
        <td>${row.whiteOilOutlets || ''}</td>
        <td>${row.govStations || ''}</td>
        <td>${row.privateStations || ''}</td>
        <td style="color: #10b981; font-weight: bold;">${row.product || ''}</td>
        <td style="color: #ef4444; font-weight: bold;">${(Number(row.weeklyQty) || 0).toLocaleString()}</td>
        <td>${(Number(row.previousWeekQty) || 0).toLocaleString()}</td>
        <td style="color: #0ea5e9; font-weight: bold;">${(Number(row.dailyAverage) || 0).toLocaleString()}</td>
        <td style="color: #3b82f6;">${row.govWeeklyQty ? (Number(row.govWeeklyQty) || 0).toLocaleString() : ''}</td>
        <td style="color: #10b981;">${row.privateWeeklyQty ? (Number(row.privateWeeklyQty) || 0).toLocaleString() : ''}</td>
        <td style="font-size: 8px;">${row.supplySource || ''}</td>
        <td style="font-size: 8px;">${row.notes || ''}</td>
      </tr>
    `;
  }).join('');

  return `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${title} - ${periodText}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: 'Cairo', sans-serif; background: #fff; color: #0f172a; margin: 0; padding: 0; }
    .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
    .header h1 { margin: 0; font-size: 20px; color: #1e3a8a; font-weight: 900; }
    .header h3 { margin: 5px 0 0; font-size: 14px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; text-align: center; }
    th { background: #f1f5f9; color: #334155; font-weight: 900; padding: 6px 4px; border: 1px solid #cbd5e1; }
    td { padding: 5px 4px; border: 1px solid #e2e8f0; }
    tr:nth-child(even) { background: #f8fafc; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${title} (التفصيلي)</h1>
    <h3>${periodText}</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="text-align: right; padding-right: 10px; width: 10%;">الشعبة</th>
        <th style="width: 10%;">الفرع / المحافظة</th>
        <th>عدد منافذ الغاز</th>
        <th>زيت الغاز</th>
        <th>النفط الأبيض</th>
        <th>محطات حكومي</th>
        <th>محطات أهلي</th>
        <th>المنتوج</th>
        <th>مجهزة أسبوعياً</th>
        <th>تجهيز أسبوع سابق</th>
        <th>المعدل اليومي</th>
        <th>تجهيز حكومي</th>
        <th>تجهيز أهلي</th>
        <th>جهة التجهيز</th>
        <th>ملاحظات</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows}
    </tbody>
  </table>
</body>
</html>
  `;
}

export function printDetailedTablePdf(allRows: any[], periodText: string, title: string) {
  const html = generateDetailedTablePdf(allRows, periodText, title);
  const printWindow = window.open('', '', 'width=1200,height=800');
  if (!printWindow) {
    globalShowAlert('يرجى السماح بالنوافذ المنبثقة للطباعة');
    return;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.setTimeout(() => {
    printWindow.print();
  }, 1000);
}
