export function buildInfographicPdfHtml(productsList: any[], periodText: string): string {
  const regions = [
    {
      id: 'r1',
      name: 'أولاً: المنطقة الغربية وفروع ديالى وكركوك',
      branches: ['الأنبار', 'صلاح الدين', 'نينوى', 'كركوك', 'ديالى'],
      color: '#1e3a8a', // blue-900
      lightColor: '#eff6ff'
    },
    {
      id: 'r2',
      name: 'ثانياً: المنطقة الجنوبية وفرع واسط',
      branches: ['البصرة', 'ميسان', 'ذي قار', 'واسط'],
      color: '#065f46', // emerald-900
      lightColor: '#ecfdf5'
    },
    {
      id: 'r3',
      name: 'ثالثاً: منطقة الفرات الأوسط',
      branches: ['النجف', 'النجف الاشرف', 'كربلاء', 'كربلاء المقدسة', 'الديوانية', 'بابل', 'المثنى', 'السماوة'],
      color: '#0f766e', // teal-700
      lightColor: '#f0fdfa'
    },
    {
      id: 'r4',
      name: 'رابعاً: مركز العاصمة بغداد',
      branches: ['بغداد'],
      color: '#374151', // gray-700
      lightColor: '#f3f4f6'
    }
  ];

  const gasStationSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:24px;height:24px;"><path d="M3 22v-8c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v8"/><path d="M14 22v-4c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v4"/><path d="M21 22H3"/><path d="M12 2h-4a2 2 0 0 0-2 2v8"/><path d="M18 10V4a2 2 0 0 0-2-2h-2"/><path d="M12 10V6"/><circle cx="8" cy="18" r="2"/></svg>`;
  const truckSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:24px;height:24px;"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`;
  const rigSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:24px;height:24px;"><path d="M12 2L8 8h8l-4-6z"/><path d="M4 22h16"/><path d="M8 8v14"/><path d="M16 8v14"/><path d="M8 12h8"/><path d="M8 16h8"/></svg>`;

  let htmlParts: string[] = [];
  
  productsList.forEach(prod => {
    // Skip empty products or total sum row if any
    if (!prod.totalWeeklyQty) return;

    let pagesHtml = `
      <div class="page">
        <div class="header">
          <div class="header-title">شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي</div>
          <div class="header-subtitle">موقف ${periodText} لمنوج ${prod.name}</div>
        </div>
        <div class="stats-overview">
          <div class="stat-box" style="flex:2">
             <div class="stat-label">المجموع الكلي المجهز</div>
             <div class="stat-value">${prod.totalWeeklyQty.toLocaleString()} لتر</div>
             <div class="stat-diff" dir="ltr">${(prod.totalWeeklyQty - prod.totalPreviousWeekQty) > 0 ? '+' : ''}${(prod.totalWeeklyQty - prod.totalPreviousWeekQty).toLocaleString()} مقارنة بالأسبوع السابق</div>
          </div>
          <div class="stat-box" style="flex:1">
             <div class="stat-label">المعدل اليومي الكلي</div>
             <div class="stat-value">${prod.totalDailyAverage.toLocaleString()} لتر</div>
          </div>
          <div class="stat-box" style="flex:1">
             <div class="stat-label">تجهيز الأسبوع السابق</div>
             <div class="stat-value">${prod.totalPreviousWeekQty.toLocaleString()} لتر</div>
          </div>
        </div>
        <div class="regions-container">
    `;

    regions.forEach(region => {
      // Filter branches for this region
      const rBranches = prod.branches.filter((b: any) => region.branches.some(rb => b.branch.includes(rb) || rb.includes(b.branch)));
      if (rBranches.length === 0) return;

      const maxQty = Math.max(...rBranches.map((b: any) => b.weeklyQty), 1);
      
      let regionTotalQty = 0;
      let regionGovStations = 0;
      let regionPrivStations = 0;
      
      let branchesHtml = '';
      
      // Sort descending
      rBranches.sort((a: any, b: any) => b.weeklyQty - a.weeklyQty);
      
      rBranches.forEach((b: any) => {
        regionTotalQty += b.weeklyQty;
        regionGovStations += b.govStations;
        regionPrivStations += b.privateStations;
        
        const percent = Math.min((b.weeklyQty / maxQty) * 100, 100);
        const trips = Math.round(b.weeklyQty / 36000); // Approximate truck trips
        
        branchesHtml += `
          <div class="branch-card">
            <div class="branch-header">${b.branch}</div>
            <div class="branch-bar-bg">
              <div class="branch-bar-fill" style="width: ${percent}%; background: ${region.color}"></div>
            </div>
            <div class="branch-qty">${b.weeklyQty.toLocaleString()} <span style="font-size:10px;color:#64748b">لتر</span></div>
            <div class="branch-details">
              <span>${truckSvg} <strong style="color:#0f172a">${trips.toLocaleString()}</strong> نقلة</span>
              <span>${gasStationSvg} <strong style="color:#0f172a">${b.govStations + b.privateStations}</strong> محطة</span>
            </div>
            <div class="station-split">
               <span>حكومي: <strong>${b.govStations}</strong></span> | <span>أهلي: <strong>${b.privateStations}</strong></span>
            </div>
          </div>
        `;
      });

      pagesHtml += `
        <div class="region-section" style="border-color: ${region.color}">
          <div class="region-title" style="background: ${region.color}">
            <div style="display:flex; align-items:center; gap:8px;">${rigSvg} ${region.name}</div>
          </div>
          <div class="region-summary" style="background: ${region.lightColor}">
             <span>إجمالي تجهيز المنطقة: <strong style="font-size:16px; color:${region.color}">${regionTotalQty.toLocaleString()} لتر</strong></span>
             <span>إجمالي المحطات: <strong style="font-size:16px; color:${region.color}">${regionGovStations + regionPrivStations} محطة</strong></span>
             <span>الأعلى تجهيزاً: <strong>${rBranches[0].branch}</strong></span>
          </div>
          <div class="branches-grid">
            ${branchesHtml}
          </div>
        </div>
      `;
    });

    pagesHtml += `
        </div>
        <div class="footer">
          تم الإنشاء بواسطة نظام قسم التنسيق والمتابعة المركزي - مؤشرات التوزيع المتقدمة
        </div>
      </div>
    `;
    
    htmlParts.push(pagesHtml);
  });

  const html = `
    <!doctype html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8"/>
      <title>الموقف التحليلي الانفوجرافيك</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 0;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body {
          margin: 0;
          padding: 0;
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background: #e2e8f0;
          color: #1e293b;
        }
        .page {
          width: 210mm;
          min-height: 297mm;
          background: #ffffff;
          margin: 0 auto;
          page-break-after: always;
          position: relative;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .header {
          background: #0f172a;
          color: #ffffff;
          padding: 25px 20px;
          text-align: center;
          border-bottom: 6px solid #3b82f6;
          position: relative;
        }
        .header::after {
           content: '';
           position: absolute;
           bottom: -6px;
           left: 0;
           width: 30%;
           height: 6px;
           background: #10b981;
        }
        .header-title {
          font-size: 26px;
          font-weight: 900;
          margin-bottom: 8px;
          text-shadow: 0 2px 4px rgba(0,0,0,0.5);
        }
        .header-subtitle {
          font-size: 18px;
          font-weight: bold;
          color: #93c5fd;
        }
        .stats-overview {
          display: flex;
          justify-content: center;
          gap: 15px;
          padding: 20px 15px;
          background: #f8fafc;
          border-bottom: 2px solid #cbd5e1;
        }
        .stat-box {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 15px;
          text-align: center;
          box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);
        }
        .stat-label {
          font-size: 14px;
          color: #64748b;
          font-weight: bold;
          margin-bottom: 8px;
        }
        .stat-value {
          font-size: 24px;
          font-weight: 900;
          color: #0f172a;
        }
        .stat-diff {
          font-size: 13px;
          color: #10b981;
          font-weight: bold;
          margin-top: 8px;
          background: #ecfdf5;
          display: inline-block;
          padding: 4px 10px;
          border-radius: 20px;
        }
        .regions-container {
          padding: 20px 15px;
          flex-grow: 1;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .region-section {
          border: 2px solid;
          border-radius: 12px;
          overflow: hidden;
          background: #ffffff;
          box-shadow: 0 4px 10px rgba(0,0,0,0.03);
        }
        .region-title {
          color: #ffffff;
          padding: 12px 20px;
          font-size: 18px;
          font-weight: 900;
        }
        .region-summary {
          padding: 12px 20px;
          font-size: 14px;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .branches-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 15px;
          padding: 20px;
        }
        .branch-card {
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 15px;
          background: #f8fafc;
          transition: all 0.3s;
        }
        .branch-header {
          font-size: 18px;
          font-weight: 900;
          color: #0f172a;
          margin-bottom: 10px;
          text-align: center;
        }
        .branch-bar-bg {
          height: 12px;
          background: #e2e8f0;
          border-radius: 6px;
          margin-bottom: 12px;
          overflow: hidden;
        }
        .branch-bar-fill {
          height: 100%;
          border-radius: 6px;
        }
        .branch-qty {
          font-size: 18px;
          font-weight: 900;
          margin-bottom: 12px;
          color: #0f172a;
          text-align: center;
        }
        .branch-details {
          display: flex;
          justify-content: space-around;
          font-size: 12px;
          color: #475569;
          margin-bottom: 10px;
          background: #ffffff;
          padding: 8px;
          border-radius: 6px;
          border: 1px solid #e2e8f0;
        }
        .branch-details span {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .branch-details svg {
          width: 16px !important;
          height: 16px !important;
          color: #64748b;
        }
        .station-split {
          font-size: 12px;
          color: #64748b;
          text-align: center;
          background: #e2e8f0;
          padding: 6px;
          border-radius: 6px;
          display: flex;
          justify-content: space-around;
        }
        .footer {
          text-align: center;
          padding: 15px;
          background: #0f172a;
          color: #94a3b8;
          font-size: 12px;
          font-weight: bold;
          margin-top: auto;
        }
      </style>
    </head>
    <body>
      ${htmlParts.join('')}
    </body>
    </html>
  `;
  return html;
}
