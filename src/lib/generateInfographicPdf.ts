export function generateInfographicHtml(productsList: any[], branchStationsMap: Map<string, any>, periodText: string) {
  const isBenzene = (name: string) => name.includes('بنزين');
  
  const benzeneProducts = productsList.filter(p => isBenzene(p.name));
  const otherProducts = productsList.filter(p => !isBenzene(p.name));

  let htmlParts: string[] = [];

  // Generate Benzene Page
  if (benzeneProducts.length > 0) {
    htmlParts.push(generateBenzenePage(benzeneProducts, periodText, branchStationsMap));
  }

  // Generate Other Products Pages
  otherProducts.forEach(prod => {
    htmlParts.push(generateSingleProductPage(prod, periodText, branchStationsMap));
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
        .header h4 { margin: 0; color: #64748b; font-size: 14px; }
        .header h1 { margin: 5px 0; color: #1e3a8a; font-size: 22px; font-weight: 900; }
        .header h3 { margin: 0; color: #3b82f6; font-size: 16px; }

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

        .card-title { font-size: 12px; color: #64748b; font-weight: 700; margin-bottom: 8px; }
        .card-value { font-size: 20px; font-weight: 900; color: #0f172a; margin-bottom: 5px; }
        .card-sub { font-size: 11px; font-weight: 700; }
        .text-green { color: #10b981; }
        .text-red { color: #ef4444; }

        .section-title {
          font-size: 16px;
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
        .product-card h3 { margin: 0 0 10px; color: #0f172a; font-size: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; }
        .stat-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 4px;}
        .stat-row:last-child { border: none; }
        .stat-label { color: #475569; font-weight: 700; }
        .stat-val { color: #0f172a; font-weight: 900; }

        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px; text-align: center; }
        th { background: #f1f5f9; color: #1e3a8a; font-weight: 800; }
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

function generateBenzenePage(benzeneProducts: any[], periodText: string, branchStationsMap: Map<string, any>) {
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
        <div class="stat-row">
          <span class="stat-label">تجهيز حكومي:</span>
          <span class="stat-val">${prodGovQty > 0 ? prodGovQty.toLocaleString() : 'غير متوفر'}</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">تجهيز أهلي:</span>
          <span class="stat-val">${prodPrivQty > 0 ? prodPrivQty.toLocaleString() : 'غير متوفر'}</span>
        </div>
        <div class="stat-row" style="margin-top:10px; border:none;">
          <div style="flex:1; text-align:center;">
            <div style="color:#10b981; font-size:10px;">أعلى فرع</div>
            <div style="font-weight:900; font-size:11px;">${prod.highestBranch ? prod.highestBranch.branch : '-'}</div>
          </div>
          <div style="flex:1; text-align:center;">
            <div style="color:#ef4444; font-size:10px;">أقل فرع</div>
            <div style="font-weight:900; font-size:11px;">${prod.lowestBranch ? prod.lowestBranch.branch : '-'}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="page">
      <div class="header">
        <h4>شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h4>
        <h1>مؤشرات توزيع المنتجات النفطية - البنزين بأنواعه</h1>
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

      <div class="cards-row">
        <div class="card green" style="display:flex; align-items:center; justify-content:space-around;">
          <div style="text-align:right;">
            <div class="card-title" style="margin:0;">إحصائيات المحطات</div>
            <div style="font-size:12px; font-weight:800; color:#1e40af;">حكومي: ${totalGov} محطة</div>
            <div style="font-size:12px; font-weight:800; color:#10b981;">أهلي: ${totalPriv} محطة</div>
          </div>
          <div style="font-size:24px; font-weight:900; color:#0f172a;">${totalStations}</div>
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

function generateSingleProductPage(prod: any, periodText: string, branchStationsMap: Map<string, any>) {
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

  const highestBranch = prod.highestBranch;
  const lowestBranch = prod.lowestBranch;

  // Group branches by division for the regional layout
  const divisionsMap = new Map<string, any[]>();
  prod.branches.forEach((b: any) => {
    const div = b.division || 'أخرى';
    if (!divisionsMap.has(div)) divisionsMap.set(div, []);
    divisionsMap.get(div)!.push(b);
  });

  const regionsHtml = Array.from(divisionsMap.entries()).map(([divName, branches]) => {
    // Determine a color based on division name
    let colorClass = 'blue';
    if (divName.includes('شمال')) colorClass = 'orange';
    else if (divName.includes('جنوب')) colorClass = 'green';
    else if (divName.includes('وسط')) colorClass = 'purple';
    else if (divName.includes('مركز')) colorClass = 'red';

    const branchCards = branches.map(b => {
      const diff = b.weeklyQty - b.previousWeekQty;
      const isP = diff > 0;
      return `
        <div style="background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:10px; margin-bottom:10px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #f1f5f9; padding-bottom:5px; margin-bottom:5px;">
            <div style="font-weight:900; color:#0f172a; font-size:14px;">${b.branch}</div>
            <div style="font-size:10px; background:#f8fafc; padding:2px 6px; border-radius:4px; border:1px solid #cbd5e1;">محطات: ${b.govStations} حكومي / ${b.privateStations} أهلي</div>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <div style="text-align:center;">
              <div style="color:#64748b; font-size:10px; font-weight:bold;">المجهزة أسبوعياً</div>
              <div style="font-weight:900; color:#1e3a8a;">${b.weeklyQty.toLocaleString()}</div>
            </div>
            <div style="text-align:center;">
              <div style="color:#64748b; font-size:10px; font-weight:bold;">الأسبوع السابق</div>
              <div style="font-weight:900; color:#475569;">${b.previousWeekQty.toLocaleString()}</div>
            </div>
            <div style="text-align:center;">
              <div style="color:#64748b; font-size:10px; font-weight:bold;">الفرق</div>
              <div class="${isP ? 'diff-pos' : 'diff-neg'}">${isP ? '+' : ''}${diff.toLocaleString()}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="card ${colorClass}" style="flex:1; min-width:300px; margin-bottom:15px;">
        <div style="font-weight:900; font-size:16px; margin-bottom:15px; color:#1e3a8a; border-bottom:2px dashed #cbd5e1; padding-bottom:8px;">${divName}</div>
        ${branchCards}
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

      <div class="cards-row">
        <div class="card green" style="display:flex; align-items:center; justify-content:space-around;">
          <div style="text-align:right;">
            <div class="card-title" style="margin:0;">إحصائيات المحطات</div>
            <div style="font-size:12px; font-weight:800; color:#1e40af;">حكومي: ${totalGov} محطة</div>
            <div style="font-size:12px; font-weight:800; color:#10b981;">أهلي: ${totalPriv} محطة</div>
          </div>
          <div style="font-size:24px; font-weight:900; color:#0f172a;">${totalStations}</div>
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

      <div class="section-title">التفاصيل حسب المناطق والفروع (الانتشار الجغرافي)</div>
      <div style="display:flex; flex-wrap:wrap; gap:15px;">
        ${regionsHtml}
      </div>
    </div>
  `;
}
