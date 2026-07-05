export function generateInfographicPdf(productsList: any[], periodText: string) {
  // We want to combine Benzene types (محسن, عادي, سوبر, ممتاز) into one page.
  const benzeneNames = ['بنزين محسن', 'بنزين عادي', 'بنزين سوبر', 'بنزين ممتاز', 'محسن', 'عادي', 'سوبر', 'ممتاز'];
  
  const benzeneProducts = productsList.filter(p => benzeneNames.some(bn => p.name.includes(bn)));
  const otherProducts = productsList.filter(p => !benzeneNames.some(bn => p.name.includes(bn)));

  let htmlParts: string[] = [];

  const CSS = `
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    html, body { 
      width: 100%; 
      height: 100%;
      margin: 0; 
      padding: 0;
      direction: rtl; 
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
      color: #1e293b; 
      background: #f8fafc; 
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page { 
      page-break-after: always; 
      position: relative; 
      padding: 15px; 
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .page:last-child { page-break-after: auto; }
    
    .header-box {
      background: linear-gradient(135deg, #1e3a8a, #0f172a);
      color: white;
      border-radius: 12px;
      padding: 15px 25px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      box-shadow: 0 4px 6px rgba(0,0,0,0.1);
    }
    .header-box h1 { margin: 0; font-size: 20px; font-weight: 900; color: #f8fafc; }
    .header-box h2 { margin: 5px 0 0 0; font-size: 16px; font-weight: 700; color: #bae6fd; }
    
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 15px;
      margin-bottom: 20px;
    }
    .summary-card {
      background: white;
      border-radius: 12px;
      padding: 15px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.05);
      border: 1px solid #e2e8f0;
      text-align: center;
      position: relative;
      overflow: hidden;
    }
    .summary-card::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0; height: 4px;
      background: #3b82f6;
    }
    .summary-card .label { font-size: 12px; color: #64748b; font-weight: bold; margin-bottom: 5px; }
    .summary-card .value { font-size: 22px; font-weight: 900; color: #0f172a; }
    .summary-card .diff { font-size: 12px; font-weight: bold; margin-top: 5px; }
    .diff.positive { color: #10b981; }
    .diff.negative { color: #ef4444; }
    
    .regions-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      grid-template-rows: auto auto;
      gap: 15px;
      flex-grow: 1;
    }
    
    .region-card {
      background: white;
      border-radius: 12px;
      border: 1px solid #cbd5e1;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .region-header {
      background: #f1f5f9;
      padding: 10px 15px;
      font-size: 16px;
      font-weight: 900;
      color: #0f172a;
      border-bottom: 2px solid #38bdf8;
      display: flex;
      align-items: center;
    }
    .region-header .icon { margin-left: 10px; font-size: 18px; }
    
    .region-content {
      padding: 15px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex-grow: 1;
    }
    
    .branch-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
    }
    .branch-name { font-weight: 900; font-size: 14px; width: 100px; color: #1e293b; }
    .branch-stat { display: flex; flex-direction: column; align-items: center; flex: 1; text-align: center; }
    .branch-stat .lbl { font-size: 9px; color: #64748b; font-weight: bold; }
    .branch-stat .val { font-size: 13px; font-weight: 900; color: #0369a1; }
    
    .stations-badge {
      display: flex; gap: 5px; font-size: 11px; font-weight: bold; width: 90px; justify-content: flex-end;
    }
    .stations-badge div {
      padding: 3px 6px; border-radius: 4px; display: inline-block;
    }
    .gov-badge { background: #dbeafe; color: #1d4ed8; }
    .priv-badge { background: #fef3c7; color: #b45309; }

    .chart-bar {
      height: 6px;
      background: #e2e8f0;
      border-radius: 3px;
      width: 100%;
      max-width: 80px;
      overflow: hidden;
      margin-top: 4px;
    }
    .chart-fill {
      height: 100%;
      background: #38bdf8;
    }
    
    .footer {
      text-align: center;
      padding-top: 10px;
      font-size: 10px;
      color: #94a3b8;
      font-weight: bold;
    }

    .mini-products-grid {
      display: flex; gap: 5px; flex-wrap: wrap; margin-top: 5px;
    }
    .mini-product { background: #e0f2fe; color: #0284c7; padding: 2px 5px; font-size: 9px; border-radius: 4px; font-weight: bold; }
  `;

  // Helper to get grouped branches
  const getRegions = (branches: any[]) => {
    const r1 = branches.filter(b => ['الأنبار', 'صلاح الدين', 'نينوى', 'كركوك', 'ديالى'].includes(b.branch));
    const r2 = branches.filter(b => ['البصرة', 'ميسان', 'ذي قار', 'واسط'].includes(b.branch));
    const r3 = branches.filter(b => ['بابل', 'كربلاء المقدسة', 'كربلاء', 'النجف الأشرف', 'النجف', 'الديوانية', 'المثنى'].includes(b.branch));
    const r4 = branches.filter(b => ['بغداد'].includes(b.branch));

    // Fallback for branches that don't match exact names
    const mapped = [...r1, ...r2, ...r3, ...r4].map(b => b.branch);
    const others = branches.filter(b => !mapped.includes(b.branch) && b.branch !== 'المجموع الكلي للشعب');

    if (others.length > 0) {
      others.forEach(o => {
        if (o.division === 'المنطقة الغربية') r1.push(o);
        else if (o.division === 'المنطقة الجنوبية') r2.push(o);
        else if (o.division === 'الفرات الأوسط') r3.push(o);
        else r4.push(o);
      });
    }

    return [
      { id: 'r1', title: 'أولاً: المنطقة الغربية وفروع ديالى وكركوك', icon: '📍', branches: r1 },
      { id: 'r2', title: 'ثانياً: المنطقة الجنوبية وفرع واسط', icon: '🚢', branches: r2 },
      { id: 'r3', title: 'ثالثاً: منطقة الفرات الأوسط', icon: '🚛', branches: r3 },
      { id: 'r4', title: 'رابعاً: مركز العاصمة بغداد', icon: '🏢', branches: r4 },
    ];
  };

  const renderPage = (title: string, products: any[]) => {
    // Aggregate data for this page
    let totalQty = 0;
    let prevQty = 0;
    let dailyAvg = 0;
    let govStations = 0;
    let privStations = 0;
    let maxBranch = { name: '-', qty: 0 };
    let minBranch = { name: '-', qty: Infinity };

    let govQty = 0;
    let privQty = 0;
    
    // Combine branches from all products on this page
    const branchMap = new Map<string, any>();

    products.forEach(p => {
      totalQty += p.totalWeeklyQty || 0;
      prevQty += p.totalPreviousWeekQty || 0;
      dailyAvg += p.totalDailyAverage || 0;

      p.branches.forEach((b: any) => {
        if (b.branch === 'المجموع الكلي للشعب') return;
        
        if (!branchMap.has(b.branch)) {
          branchMap.set(b.branch, {
            branch: b.branch,
            division: b.division,
            weeklyQty: 0,
            previousWeekQty: 0,
            dailyAverage: 0,
            govStations: b.govStations || 0,
            privateStations: b.privateStations || 0,
            govWeeklyQty: 0,
            privateWeeklyQty: 0,
            productsDetail: [],
          });
        }
        const bm = branchMap.get(b.branch);
        bm.weeklyQty += b.weeklyQty || 0;
        bm.previousWeekQty += b.previousWeekQty || 0;
        bm.dailyAverage += b.dailyAverage || 0;
        bm.govWeeklyQty += b.govWeeklyQty || 0;
        bm.privateWeeklyQty += b.privateWeeklyQty || 0;
        if (b.weeklyQty > 0) {
          bm.productsDetail.push({ name: p.name, qty: b.weeklyQty });
        }
      });
    });

    let maxGovBranch = { name: '-', qty: 0 };
    let maxPrivBranch = { name: '-', qty: 0 };

    const allBranches = Array.from(branchMap.values());
    allBranches.forEach(b => {
      govStations += b.govStations;
      privStations += b.privateStations;
      govQty += b.govWeeklyQty;
      privQty += b.privateWeeklyQty;
      if (b.weeklyQty > maxBranch.qty) { maxBranch = { name: b.branch, qty: b.weeklyQty }; }
      if (b.weeklyQty < minBranch.qty) { minBranch = { name: b.branch, qty: b.weeklyQty }; }
      
      if (b.govWeeklyQty > maxGovBranch.qty) { maxGovBranch = { name: b.branch, qty: b.govWeeklyQty }; }
      if (b.privateWeeklyQty > maxPrivBranch.qty) { maxPrivBranch = { name: b.branch, qty: b.privateWeeklyQty }; }
    });

    if (minBranch.qty === Infinity) minBranch.qty = 0;

    const diff = totalQty - prevQty;
    const diffText = diff > 0 ? `+${diff.toLocaleString()}` : diff.toLocaleString();
    const diffClass = diff >= 0 ? 'positive' : 'negative';

    const regions = getRegions(allBranches);

    // Find the max branch weekly qty overall to scale the mini bar charts
    const maxOverallQty = Math.max(...allBranches.map(b => b.weeklyQty), 1);

    const regionsHtml = regions.map(r => {
      const branchesHtml = r.branches.sort((a,b) => b.weeklyQty - a.weeklyQty).map(b => {
        const bDiff = b.weeklyQty - b.previousWeekQty;
        const fillPercent = Math.min(100, (b.weeklyQty / maxOverallQty) * 100);
        
        // Show mini product tags if there's more than 1 product (i.e. Benzene)
        const productsTags = products.length > 1 
          ? `<div class="mini-products-grid">${b.productsDetail.map((pd:any) => `<span class="mini-product">${pd.name.replace('بنزين', '')}: ${(pd.qty/1000000).toFixed(1)}M</span>`).join('')}</div>`
          : '';

        return `
          <div class="branch-row">
            <div style="display:flex; flex-direction:column; width: 130px;">
              <div class="branch-name">${b.branch}</div>
              ${productsTags}
            </div>
            <div class="branch-stat">
              <span class="lbl">مجهزة أسبوعياً</span>
              <span class="val">${b.weeklyQty.toLocaleString()}</span>
              <div class="chart-bar"><div class="chart-fill" style="width: ${fillPercent}%"></div></div>
            </div>
            <div class="branch-stat">
              <span class="lbl">المعدل اليومي</span>
              <span class="val">${b.dailyAverage.toLocaleString()}</span>
            </div>
            <div class="branch-stat">
              <span class="lbl">الفرق عن السابق</span>
              <span class="val ${bDiff >= 0 ? 'positive' : 'negative'}">${bDiff > 0 ? '+' : ''}${bDiff.toLocaleString()}</span>
            </div>
            <div class="stations-badge">
              <div class="gov-badge">${b.govStations} ح</div>
              <div class="priv-badge">${b.privateStations} أ</div>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="region-card">
          <div class="region-header">
            <span class="icon">${r.icon}</span>
            ${r.title}
          </div>
          <div class="region-content">
            ${branchesHtml}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="page">
        <div class="header-box">
          <div>
            <h1>شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي</h1>
            <h2>الموقف التحليلي التفصيلي / ${periodText} - ${title}</h2>
          </div>
          <div style="text-align: left;">
            <div style="font-size: 12px; opacity: 0.8;">الكمية المجهزة الكلية</div>
            <div style="font-size: 26px; font-weight: 900; color: #bae6fd;">${totalQty.toLocaleString()} <span style="font-size:14px">لتر</span></div>
          </div>
        </div>

        <div class="summary-grid">
          <div class="summary-card">
            <div class="label">تجهيز الأسبوع السابق</div>
            <div class="value">${prevQty.toLocaleString()}</div>
            <div class="diff ${diffClass}">الفرق: <span dir="ltr">${diffText}</span></div>
          </div>
          <div class="summary-card">
            <div class="label">المعدل اليومي الكلي</div>
            <div class="value">${dailyAvg.toLocaleString()}</div>
            <div style="font-size: 12px; margin-top:5px; color:#64748b;">لجميع الفروع المذكورة</div>
          </div>
          <div class="summary-card">
            <div style="display:flex; justify-content:space-between; text-align:center;">
              <div style="flex:1;">
                <div class="label">أكثر الفروع تجهيزاً</div>
                <div class="value" style="color:#10b981; font-size:16px;">${maxBranch.name}</div>
                <div style="font-size:12px; font-weight:bold;">${maxBranch.qty.toLocaleString()}</div>
              </div>
              <div style="border-left: 1px solid #e2e8f0; margin: 0 10px;"></div>
              <div style="flex:1;">
                <div class="label">أقل الفروع تجهيزاً</div>
                <div class="value" style="color:#ef4444; font-size:16px;">${minBranch.name}</div>
                <div style="font-size:12px; font-weight:bold;">${minBranch.qty.toLocaleString()}</div>
              </div>
            </div>
          </div>
          <div class="summary-card" style="display:flex; align-items:center; justify-content:space-around; padding: 10px;">
            <div style="text-align:right; width: 100%;">
               <div class="label" style="margin-bottom:8px; text-align:center;">إحصائيات تجهيز المحطات</div>
               <div style="display:flex; justify-content:space-between; margin-bottom:5px; border-bottom: 1px dashed #cbd5e1; padding-bottom:5px;">
                 <div>
                   <div style="font-size:11px; font-weight:bold; color:#1d4ed8;">🔵 حكومي: ${govStations} محطة</div>
                   <div style="font-size:12px; font-weight:900;">${govQty.toLocaleString()}</div>
                 </div>
                 <div style="text-align:left;">
                   <div style="font-size:9px; color:#64748b;">الأعلى تجهيزاً</div>
                   <div style="font-size:11px; font-weight:bold; color:#10b981;">${maxGovBranch.name}</div>
                 </div>
               </div>
               <div style="display:flex; justify-content:space-between;">
                 <div>
                   <div style="font-size:11px; font-weight:bold; color:#b45309;">🟠 أهلي: ${privStations} محطة</div>
                   <div style="font-size:12px; font-weight:900;">${privQty.toLocaleString()}</div>
                 </div>
                 <div style="text-align:left;">
                   <div style="font-size:9px; color:#64748b;">الأعلى تجهيزاً</div>
                   <div style="font-size:11px; font-weight:bold; color:#10b981;">${maxPrivBranch.name}</div>
                 </div>
               </div>
            </div>
          </div>
        </div>

        <div class="regions-grid">
          ${regionsHtml}
        </div>

        <div class="footer">
          تم توليد هذا الإنفوجرافيك تلقائياً عبر نظام التنسيق والمتابعة المركزي - مصمم للعرض والطباعة
        </div>
      </div>
    `;
  };

  if (benzeneProducts.length > 0) {
    htmlParts.push(renderPage('البنزين بأنواعه (محسن، سوبر، عادي، ممتاز)', benzeneProducts));
  }

  otherProducts.forEach(p => {
    htmlParts.push(renderPage(p.name, [p]));
  });

  return `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>الموقف التحليلي التفصيلي - إنفوجرافيك</title>
  <style>${CSS}</style>
</head>
<body>
  ${htmlParts.join('')}
  <script>
    window.onload = () => {
      window.print();
      window.onafterprint = () => window.close();
    };
  </script>
</body>
</html>`;
}
