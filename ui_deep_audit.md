# UI Audit Findings

- **./src/app/auth/login/page.tsx:55** (Hardcoded hex without dark mode: bg-[#050810])
  `<div className="flex min-h-screen items-center justify-center bg-[#050810] relative overflow-hidden"...`
- **./src/app/auth/login/page.tsx:62** (text-white without dark equivalent on a non-colored background)
  `<h1 className="text-2xl font-black text-white tracking-tighter">نظام قسم <br/><span className="bg-gr...`
- **./src/app/auth/login/page.tsx:69** (text-white without dark equivalent on a non-colored background)
  `<button type="submit" disabled={loading} className="w-full h-14 rounded-2xl text-white text-base fon...`
- **./src/app/departments/admin/page.tsx:96** (text-white without dark equivalent on a non-colored background)
  `<div><h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight drop-shadow-md">شعبة ا...`
- **./src/app/departments/admin/page.tsx:116** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><BookOpen className="w-5 h-5 t...`
- **./src/app/departments/admin/page.tsx:123** (text-white without dark equivalent on a non-colored background)
  `<h4 className="font-black text-white mb-2 text-lg">{item.title}</h4>`
- **./src/app/departments/admin/page.tsx:135** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><Megaphone className="w-5 h-5 ...`
- **./src/app/departments/admin/page.tsx:144** (text-white without dark equivalent on a non-colored background)
  `<td className="p-4 text-white">{circ.title}</td><td className="p-4 text-slate-400">{circ.source}</td...`
- **./src/app/departments/admin/page.tsx:157** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><PenTool className="w-5 h-5 te...`
- **./src/app/departments/admin/page.tsx:165** (text-white without dark equivalent on a non-colored background)
  `<p className="text-xs text-slate-400 font-bold mb-3">الكمية: <span className="text-white">{stat.quan...`
- **./src/app/departments/admin/page.tsx:176** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><Mail className="w-5 h-5 text-...`
- **./src/app/departments/admin/page.tsx:186** (text-white without dark equivalent on a non-colored background)
  `<td className="p-4 text-white">{m.subject}</td><td className="p-4 text-slate-400">{m.number}</td><td...`
- **./src/app/departments/admin/page.tsx:201** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-2xl font-black text-white">الاستمارات وملء المعلومات</h3>`
- **./src/app/departments/admin/page.tsx:255** (text-white without dark equivalent on a non-colored background)
  `<button type="submit" className={`px-5 py-2.5 bg-${btnColor}-600 text-white font-black rounded-xl sh...`
- **./src/app/departments/admin/page.tsx:267** (bg-white without dark equivalent)
  `<div className={`absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur...`
- **./src/app/departments/admin/page.tsx:270** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-sm sm:text-base font-black text-white leading-snug drop-shadow-md">{title}</h3>`
- **./src/app/departments/admin/page.tsx:278** (Hardcoded hex without dark mode: bg-[#0f172a])
  `return <Suspense fallback={<div className="h-screen bg-[#0f172a]" />}><AdminContent /></Suspense>;`
- **./src/app/departments/central/page.tsx:55** (text-white without dark equivalent on a non-colored background)
  `<div><h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-sl...`
- **./src/app/departments/central/page.tsx:65** (bg-white without dark equivalent)
  `{activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-prin...`
- **./src/app/departments/central/page.tsx:83** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border ...`
- **./src/app/departments/central/page.tsx:85** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent | text-white without dark equivalent on a non-colored background)
  `return <Link href={href} prefetch={true} className={`group relative p-6 rounded-[2.5rem] border shad...`
- **./src/app/departments/contracts/page.tsx:55** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none ${theme === 'dark' ...`
- **./src/app/departments/contracts/page.tsx:86** (Hardcoded hex without dark mode: bg-[#0f172a])
  `export default function ContractsPage() { return <Suspense fallback={<div className="h-screen bg-[#0...`
- **./src/app/departments/fuel-reports/page.tsx:261** (Hardcoded hex without dark mode: bg-[#0f172a] | text-white without dark equivalent on a non-colored background)
  `<div className={`min-h-screen p-4 sm:p-6 lg:p-8 transition-colors duration-300 ${theme === 'dark' ? ...`
- **./src/app/departments/fuel-reports/page.tsx:263** (bg-white without dark equivalent)
  `<div className={`rounded-[2rem] border p-5 shadow-xl ${theme === 'dark' ? 'bg-slate-900/70 border-sl...`
- **./src/app/departments/fuel-reports/page.tsx:267** (text-white without dark equivalent on a non-colored background)
  `<input type="month" value={selectedMonth} onChange={(e)=>setSelectedMonth(e.target.value)} className...`
- **./src/app/departments/fuel-reports/page.tsx:268** (text-white without dark equivalent on a non-colored background)
  `{activeReport && isWeeklyReport(activeReport) && <select value={selectedWeek} onChange={(e)=>setSele...`
- **./src/app/departments/fuel-reports/page.tsx:287** (bg-white without dark equivalent)
  `<button type="button" onClick={() => setWeeklyViewMode('tables')} className={`px-6 py-3 rounded-xl f...`
- **./src/app/departments/fuel-reports/page.tsx:288** (bg-white without dark equivalent)
  `<button type="button" onClick={() => setWeeklyViewMode('dashboard')} className={`px-6 py-3 rounded-x...`
- **./src/app/departments/fuel-reports/page.tsx:569** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`relative overflow-hidden rounded-[2.5rem] p-8 border shadow-2xl backdrop-blur-2xl $...`
- **./src/app/departments/fuel-reports/page.tsx:581** (bg-white without dark equivalent | text-white without dark equivalent on a non-colored background)
  `<button onClick={() => printDetailedTablePdf(allRows, periodText, report.title)} className={`px-5 py...`
- **./src/app/departments/fuel-reports/page.tsx:585** (bg-white without dark equivalent)
  `<div className={`p-3 rounded-2xl border backdrop-blur-md hidden print:block ${theme === 'dark' ? 'bg...`
- **./src/app/departments/fuel-reports/page.tsx:595** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl overflow-hidden print:break-be...`
- **./src/app/departments/fuel-reports/page.tsx:596** (bg-white without dark equivalent)
  `<div className={`p-6 border-b flex items-center gap-3 print:hidden ${theme === 'dark' ? 'border-whit...`
- **./src/app/departments/fuel-reports/page.tsx:603** (Hardcoded hex without dark mode: bg-[#0f172a])
  `<tr className={`${theme === 'dark' ? 'text-slate-400 bg-[#0f172a] print:bg-slate-100 print:text-slat...`
- **./src/app/departments/fuel-reports/page.tsx:644** (bg-white without dark equivalent)
  `<tr key={index} className={`transition-colors ${theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-sl...`
- **./src/app/departments/fuel-reports/page.tsx:645** (bg-white without dark equivalent)
  `{isNewDivision && <td rowSpan={divisionRowSpan} className={`p-3 print:p-1 print:border font-black al...`
- **./src/app/departments/fuel-reports/page.tsx:704** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`relative overflow-hidden rounded-[2.5rem] p-8 border shadow-2xl backdrop-blur-2xl $...`
- **./src/app/departments/fuel-reports/page.tsx:717** (bg-white without dark equivalent | text-white without dark equivalent on a non-colored background)
  `<button onClick={printTotalPdf} className={`px-5 py-3 rounded-2xl font-black flex items-center justi...`
- **./src/app/departments/fuel-reports/page.tsx:726** (bg-white without dark equivalent)
  `<div className={`p-3 rounded-2xl border backdrop-blur-md hidden print:block ${theme === 'dark' ? 'bg...`
- **./src/app/departments/fuel-reports/page.tsx:738** (bg-white without dark equivalent)
  `<div className={`p-6 rounded-[2rem] border backdrop-blur-xl relative overflow-hidden group transitio...`
- **./src/app/departments/fuel-reports/page.tsx:747** (bg-white without dark equivalent)
  `<div key={kpi.name} className={`p-6 rounded-[2rem] border backdrop-blur-xl relative overflow-hidden ...`
- **./src/app/departments/fuel-reports/page.tsx:765** (Hardcoded hex without dark mode: bg-[#0f172a])
  `<div className={`p-6 rounded-[2rem] border backdrop-blur-xl shadow-2xl relative overflow-hidden flex...`
- **./src/app/departments/fuel-reports/page.tsx:783** (Hardcoded hex without dark mode: bg-[#0f172a])
  `<div className={`p-6 rounded-[2rem] border backdrop-blur-xl shadow-2xl relative overflow-hidden flex...`
- **./src/app/departments/fuel-reports/page.tsx:803** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`col-span-1 lg:col-span-2 p-6 rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl r...`
- **./src/app/departments/fuel-reports/page.tsx:826** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`rounded-[2.5rem] border backdrop-blur-2xl shadow-2xl overflow-hidden print:break-be...`
- **./src/app/departments/fuel-reports/page.tsx:827** (bg-white without dark equivalent)
  `<div className={`p-6 border-b flex items-center gap-3 print:hidden ${theme === 'dark' ? 'border-whit...`
- **./src/app/departments/fuel-reports/page.tsx:834** (bg-white without dark equivalent)
  `<tr className={`${theme === 'dark' ? 'text-slate-400 bg-white/5' : 'text-slate-500 bg-slate-100'}`}>`
- **./src/app/departments/fuel-reports/page.tsx:862** (Hardcoded hex without dark mode: bg-[#0f172a] | bg-white without dark equivalent)
  `<tr key={`${branch.branch}-entry-${index}`} className={`transition-colors ${theme === 'dark' ? 'hove...`
- **./src/app/departments/fuel-reports/page.tsx:863** (bg-white without dark equivalent)
  `{renderDivisionCell && <td rowSpan={divisionRowSpan} className={`p-3 font-black align-middle text-ri...`
- **./src/app/departments/fuel-reports/page.tsx:890** (text-white without dark equivalent on a non-colored background)
  `<tr className={`font-black text-lg shadow-inner ${theme === 'dark' ? 'bg-gradient-to-r from-cyan-900...`
- **./src/app/departments/fuel-reports/page.tsx:893** (bg-white without dark equivalent)
  `<span className={`px-3 py-1 rounded-full text-sm ${theme === 'dark' ? 'bg-white/20' : 'bg-slate-900/...`
- **./src/app/departments/fuel-reports/page.tsx:923** (bg-white without dark equivalent)
  `return <div className="space-y-8 no-print">{groupedReports.map((group:any) => <section key={group.ti...`
- **./src/app/departments/fuel-reports/page.tsx:936** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `return <Link key={report.key} href={`/departments/fuel-reports?report=${report.key}`} prefetch={true...`
- **./src/app/departments/fuel-reports/page.tsx:941** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black leading-snug mt-2 transition-colors ${theme === 'dark' ? 'text-sl...`
- **./src/app/departments/fuel-reports/page.tsx:1231** (bg-white without dark equivalent)
  `className={`px-5 py-2.5 rounded-xl text-sm font-black transition-all ${activeGroupIndex === i ? 'bg-...`
- **./src/app/departments/fuel-reports/page.tsx:1237** (text-white without dark equivalent on a non-colored background)
  `<button onClick={printDashboard} className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to...`
- **./src/app/departments/fuel-reports/page.tsx:1243** (bg-white without dark equivalent)
  `<div className={`p-6 md:p-8 rounded-[2.5rem] border shadow-2xl ${theme === 'dark' ? 'bg-slate-900/60...`
- **./src/app/departments/fuel-reports/page.tsx:1252** (text-white without dark equivalent on a non-colored background)
  `<div className={`text-3xl md:text-4xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900...`
- **./src/app/departments/fuel-reports/page.tsx:1259** (text-white without dark equivalent on a non-colored background)
  `<div className={`text-3xl md:text-4xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900...`
- **./src/app/departments/fuel-reports/page.tsx:1263** (text-white without dark equivalent on a non-colored background)
  `<div className={`text-3xl md:text-4xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900...`
- **./src/app/departments/fuel-reports/page.tsx:1306** (bg-white without dark equivalent)
  `<div key={idx} className={`p-6 rounded-[2rem] border shadow-lg transition-transform hover:-translate...`
- **./src/app/departments/fuel-reports/page.tsx:1309** (text-white without dark equivalent on a non-colored background)
  `<div className="text-2xl font-black text-white">{p.weeklyQty.toLocaleString()} <span className="text...`
- **./src/app/departments/fuel-reports/page.tsx:1377** (bg-white without dark equivalent)
  `<div key={bIdx} className={`p-4 rounded-xl border flex flex-col gap-3 transition-colors hover:border...`
- **./src/app/departments/fuel-reports/page.tsx:1379** (text-white without dark equivalent on a non-colored background)
  `<span className={`text-lg font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{b.name...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:50** (bg-white without dark equivalent)
  `<div className="p-2 rounded-xl bg-white/10 flex-shrink-0">{icon}</div>`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:91** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-lg font-black text-white">{title}</h3>`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:118** (text-white without dark equivalent on a non-colored background)
  `<p className="text-sm font-black text-white">مجلد السكنر</p>`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:221** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-lg font-black text-white flex items-center gap-2">`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:257** (text-white without dark equivalent on a non-colored background)
  `<td className="p-2 text-right text-white font-bold max-w-[200px] truncate">{r.subject}</td>`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:472** (bg-white without dark equivalent)
  `<div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rou...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:478** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>نظام الأر...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:529** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`rounded-[1.25rem] border p-3 space-y-2 ${theme === 'dark' ? 'bg-[#0a0f1c]/60 border...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:550** (text-white without dark equivalent on a non-colored background)
  `className={`w-full h-9 rounded-xl pr-9 pl-3 text-xs font-bold focus:outline-none focus:border-emeral...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:602** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`overflow-x-auto rounded-2xl border shadow-xl ${theme === 'dark' ? 'border-slate-700...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:645** (text-white without dark equivalent on a non-colored background)
  `<td className={`p-2.5 font-bold leading-relaxed whitespace-pre-wrap max-w-[220px] ${theme === 'dark'...`
- **./src/app/departments/logistics/components/ArchivesTab.tsx:699** (text-white without dark equivalent on a non-colored background)
  `className="p-1.5 bg-sky-500/20 text-sky-400 rounded-lg hover:bg-sky-500 hover:text-white transition-...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:427** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><Users className="w-5 h-5 text...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:443** (text-white without dark equivalent on a non-colored background)
  `<button onClick={handlePrint} className="px-4 py-2.5 bg-slate-700 text-white rounded-xl font-black t...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:472** (bg-white without dark equivalent)
  `<div className="bg-white rounded-[2.5rem] p-6 shadow-xl border border-slate-200 mb-6 interactive-das...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:479** (text-white without dark equivalent on a non-colored background)
  `<div onClick={() => toggleFilter('completed')} className={`cursor-pointer bg-gradient-to-l from-emer...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:481** (bg-white without dark equivalent)
  `<div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0 re...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:482** (text-white without dark equivalent on a non-colored background)
  `<div className="absolute -left-2 -bottom-6 text-8xl font-black text-white/20 z-0">{stats.completed}<...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:485** (text-white without dark equivalent on a non-colored background)
  `<div onClick={() => toggleFilter('under-approval')} className={`cursor-pointer bg-gradient-to-l from...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:487** (bg-white without dark equivalent)
  `<div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0 re...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:488** (text-white without dark equivalent on a non-colored background)
  `<div className="absolute -left-2 -bottom-6 text-8xl font-black text-white/20 z-0">{stats.underApprov...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:491** (text-white without dark equivalent on a non-colored background)
  `<div onClick={() => toggleFilter('pending')} className={`cursor-pointer bg-gradient-to-l from-rose-5...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:493** (bg-white without dark equivalent)
  `<div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0 re...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:494** (text-white without dark equivalent on a non-colored background)
  `<div className="absolute -left-2 -bottom-6 text-8xl font-black text-white/20 z-0">{stats.inProgress ...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:603** (text-white without dark equivalent on a non-colored background)
  `{canEditComms && <button onClick={() => { setEditingItem(c); setCNameInput(c.name||''); setCHeadInpu...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:649** (text-white without dark equivalent on a non-colored background)
  `<button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} classNa...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:651** (text-white without dark equivalent on a non-colored background)
  `<button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === t...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:702** (text-white without dark equivalent on a non-colored background)
  `<button onClick={() => setSelectedCommittee(null)} className="px-4 py-2 bg-slate-700 text-white roun...`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:857** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-2">{icon} {title}</h3>`
- **./src/app/departments/logistics/components/CommitteesTab.tsx:864** (text-white without dark equivalent on a non-colored background)
  `<button type="submit" className={`px-8 py-3 bg-${color}-600 text-white font-black rounded-xl shadow-...`
- **./src/app/departments/logistics/components/GeneratorsTab.tsx:110** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><Zap className="w-5 h-5 text-e...`
- **./src/app/departments/logistics/components/GeneratorsTab.tsx:113** (text-white without dark equivalent on a non-colored background)
  `<button onClick={handlePrint} className="px-5 py-2.5 bg-slate-700 text-white rounded-xl font-black t...`
- **./src/app/departments/logistics/components/GeneratorsTab.tsx:132** (text-white without dark equivalent on a non-colored background)
  `<td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-white">{g.province}</td>`
- **./src/app/departments/logistics/components/GeneratorsTab.tsx:139** (text-white without dark equivalent on a non-colored background)
  `{canEditGens && <button onClick={() => { setEditingItem(g); setShowGenForm(true); }} className="p-1....`
- **./src/app/departments/logistics/components/GeneratorsTab.tsx:180** (text-white without dark equivalent on a non-colored background)
  `<div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:124** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><FileText className={`w-5 h-5 ...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:128** (text-white without dark equivalent on a non-colored background)
  `<button onClick={handlePrint} className="px-5 py-2.5 bg-slate-700 text-white rounded-xl font-black t...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:129** (text-white without dark equivalent on a non-colored background)
  `{canEdit && <button onClick={() => { setEditingItem(null); setRepSourceInput(''); setRepSubjInput(''...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:147** (text-white without dark equivalent on a non-colored background)
  `<td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-white">{r.department}</t...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:149** (text-white without dark equivalent on a non-colored background)
  `<td className="p-3 border border-slate-200/50 dark:border-slate-700/50 leading-relaxed whitespace-pr...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:155** (text-white without dark equivalent on a non-colored background)
  `{r.attachmentUrl && <button onClick={() => setPreviewFile(r.attachmentUrl)} className="p-1.5 bg-slat...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:156** (text-white without dark equivalent on a non-colored background)
  `{canEdit && <button onClick={() => { setEditingItem(r); setRepSourceInput(r.source||''); setRepSubjI...`
- **./src/app/departments/logistics/components/ReportsTab.tsx:189** (bg-white without dark equivalent)
  `<iframe src={previewFile} className="w-full h-[80vh] rounded bg-white"></iframe>`
- **./src/app/departments/logistics/components/ReportsTab.tsx:205** (text-white without dark equivalent on a non-colored background)
  `<div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/...`
- **./src/app/departments/logistics/page.tsx:64** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`h-14 w-14 rounded-2xl flex items-center justify-center shadow-xl border ${theme ===...`
- **./src/app/departments/logistics/page.tsx:68** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-2xl font-black transition-colors ${theme === 'dark' ? 'text-white' : 'text-slat...`
- **./src/app/departments/logistics/page.tsx:76** (bg-white without dark equivalent)
  `<div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ?...`
- **./src/app/departments/logistics/page.tsx:87** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `{!unauthorizedTab && activeTab === 'committees' && <div className={`rounded-3xl p-6 shadow-xl border...`
- **./src/app/departments/logistics/page.tsx:88** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `{!unauthorizedTab && activeTab === 'generators' && <div className={`rounded-3xl p-6 shadow-xl border...`
- **./src/app/departments/logistics/page.tsx:89** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `{!unauthorizedTab && activeTab === 'minister' && <div className={`rounded-3xl p-6 shadow-xl border $...`
- **./src/app/departments/logistics/page.tsx:90** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `{!unauthorizedTab && activeTab === 'deputy' && <div className={`rounded-3xl p-6 shadow-xl border ${t...`
- **./src/app/departments/logistics/page.tsx:91** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `{!unauthorizedTab && activeTab === 'archive' && <div className={`rounded-3xl p-6 shadow-xl border ${...`
- **./src/app/departments/logistics/page.tsx:102** (bg-white without dark equivalent)
  `<div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-...`
- **./src/app/departments/logistics/page.tsx:104** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-110 transition-transform duratio...`
- **./src/app/departments/logistics/page.tsx:107** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black leading-snug transition-colors ${theme === 'dark' ? 'text-white' ...`
- **./src/app/departments/logistics/page.tsx:117** (Hardcoded hex without dark mode: bg-[#0f172a])
  `<Suspense fallback={<div className="min-h-screen bg-[#0f172a] w-full flex items-center justify-cente...`
- **./src/app/departments/middle-euphrates/page.tsx:55** (text-white without dark equivalent on a non-colored background)
  `<div><h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-sl...`
- **./src/app/departments/middle-euphrates/page.tsx:65** (bg-white without dark equivalent)
  `{activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-prin...`
- **./src/app/departments/middle-euphrates/page.tsx:83** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border ...`
- **./src/app/departments/middle-euphrates/page.tsx:85** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent | text-white without dark equivalent on a non-colored background)
  `return <Link href={href} prefetch={true} className={`group relative p-6 rounded-[2.5rem] border shad...`
- **./src/app/departments/performance/page.tsx:70** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none ${theme === 'dark' ...`
- **./src/app/departments/performance/page.tsx:109** (Hardcoded hex without dark mode: bg-[#0f172a])
  `export default function PerformancePage() { return <Suspense fallback={<div className="h-screen bg-[...`
- **./src/app/departments/private-transport/page.tsx:78** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none ${theme === 'dark' ...`
- **./src/app/departments/private-transport/page.tsx:95** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-9...`
- **./src/app/departments/private-transport/page.tsx:101** (bg-white without dark equivalent)
  `<Link href="/departments/private-transport?tab=drivers" className={`group relative p-6 rounded-[2.5r...`
- **./src/app/departments/private-transport/page.tsx:102** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duratio...`
- **./src/app/departments/private-transport/page.tsx:105** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black leading-snug mt-4 ${theme === 'dark' ? 'text-white' : 'text-slate...`
- **./src/app/departments/private-transport/page.tsx:109** (bg-white without dark equivalent)
  `<Link href="/departments/private-transport?tab=reliability" className={`group relative p-6 rounded-[...`
- **./src/app/departments/private-transport/page.tsx:110** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duratio...`
- **./src/app/departments/private-transport/page.tsx:113** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black leading-snug mt-4 ${theme === 'dark' ? 'text-white' : 'text-slate...`
- **./src/app/departments/private-transport/page.tsx:129** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-2xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>موقف الس...`
- **./src/app/departments/private-transport/page.tsx:136** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-base font-black mb-4 flex items-center gap-2 ${theme === 'dark' ? 'text-white' ...`
- **./src/app/departments/private-transport/page.tsx:155** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>قائمة السواق ({fi...`
- **./src/app/departments/private-transport/page.tsx:181** (text-white without dark equivalent on a non-colored background)
  `<td className="p-3 text-white font-black">{d.driverName || '-'}</td>`
- **./src/app/departments/private-transport/page.tsx:210** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-2xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>موقف اعت...`
- **./src/app/departments/private-transport/page.tsx:217** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-base font-black mb-4 flex items-center gap-2 ${theme === 'dark' ? 'text-white' ...`
- **./src/app/departments/private-transport/page.tsx:244** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>قائمة الحوضيات ({...`
- **./src/app/departments/reports/page.tsx:246** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `const input = `w-full rounded-xl px-3 py-2.5 text-sm font-bold border outline-none ${theme === 'dark...`
- **./src/app/departments/reports/page.tsx:258** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-3xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>لوحة الم...`
- **./src/app/departments/reports/page.tsx:262** (text-white without dark equivalent on a non-colored background)
  `<button onClick={handlePrint} className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text...`
- **./src/app/departments/reports/page.tsx:294** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black mb-4 self-start ${theme === 'dark' ? 'text-white' : 'text-slate-9...`
- **./src/app/departments/reports/page.tsx:298** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black mb-4 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>توزي...`
- **./src/app/departments/reports/page.tsx:324** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-lg font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>تفاصيل ال...`
- **./src/app/departments/reports/page.tsx:379** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white">{editingItem ? 'تعديل الكتاب' : 'إضافة كتاب رسمي'}</h3...`
- **./src/app/departments/reports/page.tsx:386** (text-white without dark equivalent on a non-colored background)
  `<input name="subject" required defaultValue={editingItem?.subject || ''} className="w-full bg-slate-...`
- **./src/app/departments/reports/page.tsx:390** (text-white without dark equivalent on a non-colored background)
  `<input name="numberDate" required defaultValue={editingItem?.numberDate || ''} placeholder="مثال: 12...`
- **./src/app/departments/reports/page.tsx:394** (text-white without dark equivalent on a non-colored background)
  `<input name="from" required defaultValue={editingItem?.from || ''} className="w-full bg-slate-950/70...`
- **./src/app/departments/reports/page.tsx:398** (text-white without dark equivalent on a non-colored background)
  `<input name="to" required defaultValue={editingItem?.to || ''} className="w-full bg-slate-950/70 bor...`
- **./src/app/departments/reports/page.tsx:402** (text-white without dark equivalent on a non-colored background)
  `<select name="status" defaultValue={editingItem?.status || 'قيد الإنجاز'} className="w-full bg-slate...`
- **./src/app/departments/reports/page.tsx:408** (text-white without dark equivalent on a non-colored background)
  `<textarea name="reason" rows={3} defaultValue={editingItem?.reason || ''} className="w-full bg-slate...`
- **./src/app/departments/reports/page.tsx:412** (text-white without dark equivalent on a non-colored background)
  `<button type="button" onClick={() => { setShowForm(false); setEditingItem(null); }} className="px-6 ...`
- **./src/app/departments/southern/components/AdminSecurity.tsx:22** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `return <button type="button" onClick={onClick} className={`group p-6 rounded-[2rem] transition-all t...`
- **./src/app/departments/southern/components/FactoriesDepts.tsx:22** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `return <button type="button" onClick={onClick} className={`group p-6 rounded-[2rem] transition-all t...`
- **./src/app/departments/southern/components/ProductsMovement.tsx:22** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `return <button type="button" onClick={onClick} className={`group p-6 rounded-[2rem] transition-all t...`
- **./src/app/departments/southern/components/SharedReportViewer.tsx:363** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-lg lg:text-xl font-black text-white flex items-center gap-2 leading-8"><FileText...`
- **./src/app/departments/southern/components/SharedReportViewer.tsx:371** (text-white without dark equivalent on a non-colored background)
  `<button type="button" onClick={handleSavePdf} className="px-4 py-2.5 rounded-xl bg-slate-700 hover:b...`
- **./src/app/departments/southern/components/SharedReportViewer.tsx:382** (text-white without dark equivalent on a non-colored background)
  `<div className="p-5 text-center border-b border-slate-200 dark:border-slate-700"><h2 className="text...`
- **./src/app/departments/southern/components/SharedReportViewer.tsx:416** (text-white without dark equivalent on a non-colored background)
  `<td className="border border-slate-200 dark:border-slate-700 p-2 font-bold text-white align-middle">...`
- **./src/app/departments/southern/components/SharedReportViewer.tsx:554** (text-white without dark equivalent on a non-colored background)
  `<td className="border border-slate-200 dark:border-slate-700 p-2 font-bold text-white align-middle">...`
- **./src/app/departments/southern/components/StationsGenerators.tsx:22** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `return <button type="button" onClick={onClick} className={`group p-6 rounded-[2rem] transition-all t...`
- **./src/app/departments/southern/page.tsx:55** (text-white without dark equivalent on a non-colored background)
  `<div><h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-sl...`
- **./src/app/departments/southern/page.tsx:65** (bg-white without dark equivalent)
  `{activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-prin...`
- **./src/app/departments/southern/page.tsx:83** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border ...`
- **./src/app/departments/southern/page.tsx:85** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent | text-white without dark equivalent on a non-colored background)
  `return <Link href={href} prefetch={true} className={`group relative p-6 rounded-[2.5rem] border shad...`
- **./src/app/departments/tankers/page.tsx:88** (text-white without dark equivalent on a non-colored background)
  `<div><h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight drop-shadow-md">شعبة م...`
- **./src/app/departments/tankers/page.tsx:100** (bg-white without dark equivalent)
  `<div className="absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-...`
- **./src/app/departments/tankers/page.tsx:105** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-sm sm:text-base font-black text-white leading-snug drop-shadow-md">نظام متابعة ا...`
- **./src/app/departments/tankers/page.tsx:126** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><MessageSquare className="w-5 ...`
- **./src/app/departments/tankers/page.tsx:161** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><AlertTriangle className="w-5 ...`
- **./src/app/departments/tankers/page.tsx:174** (text-white without dark equivalent on a non-colored background)
  `<h4 className="font-black text-white">تصحيح {req.type}</h4>`
- **./src/app/departments/tankers/page.tsx:225** (bg-white without dark equivalent)
  `<div className={`absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur...`
- **./src/app/departments/tankers/page.tsx:228** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-sm sm:text-base font-black text-white leading-snug drop-shadow-md">{title}</h3>`
- **./src/app/departments/tankers/page.tsx:242** (Hardcoded hex without dark mode: bg-[#0f172a])
  `return <Suspense fallback={<div className="h-screen bg-[#0f172a]" />}><TankersContent /></Suspense>;`
- **./src/app/departments/western/page.tsx:55** (text-white without dark equivalent on a non-colored background)
  `<div><h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-sl...`
- **./src/app/departments/western/page.tsx:65** (bg-white without dark equivalent)
  `{activeTab === 'home' && <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-prin...`
- **./src/app/departments/western/page.tsx:83** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `function Panel({ children, theme }: any) { return <div className={`rounded-3xl p-6 shadow-xl border ...`
- **./src/app/departments/western/page.tsx:85** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent | text-white without dark equivalent on a non-colored background)
  `return <Link href={href} prefetch={true} className={`group relative p-6 rounded-[2.5rem] border shad...`
- **./src/app/error.tsx:5** (Hardcoded hex without dark mode: bg-[#050810] | text-white without dark equivalent on a non-colored background)
  `<div dir="rtl" className="min-h-screen bg-[#050810] text-white flex items-center justify-center p-6"...`
- **./src/app/global-error.tsx:6** (Hardcoded hex without dark mode: bg-[#050810] | text-white without dark equivalent on a non-colored background)
  `<body className="min-h-screen bg-[#050810] text-white flex items-center justify-center p-6">`
- **./src/app/layout.tsx:55** (Duplicate dark classes)
  `<body className="antialiased bg-white dark:bg-white dark:bg-slate-900 text-slate-900 dark:text-slate...`
- **./src/app/page.tsx:74** (text-white without dark equivalent on a non-colored background)
  `<h2 className={`text-2xl sm:text-4xl font-black tracking-tight drop-shadow-lg transition-colors ${th...`
- **./src/app/page.tsx:76** (bg-white without dark equivalent)
  `<div className={`inline-block mt-3 px-6 sm:px-8 py-2 sm:py-2.5 backdrop-blur-xl border rounded-full ...`
- **./src/app/page.tsx:87** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<div className={`p-3 sm:p-4 rounded-2xl border shadow-xl group-hover:scale-110 transition-transform ...`
- **./src/app/page.tsx:88** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-[11px] sm:text-base font-black leading-snug drop-shadow-md transition-colors ${...`
- **./src/app/page.tsx:91** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<span className={`px-3 py-1 sm:px-4 sm:py-1.5 text-[9px] sm:text-xs font-bold rounded-full border fl...`
- **./src/app/page.tsx:122** (bg-white without dark equivalent)
  `<div className={`w-full max-w-md overflow-hidden border relative p-6 sm:p-8 text-center flex flex-co...`
- **./src/app/page.tsx:123** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<button onClick={() => setShowAbout(false)} className={`absolute top-5 left-5 p-2 rounded-xl transit...`
- **./src/app/page.tsx:127** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-xl font-black mb-2 transition-colors ${theme === 'dark' ? 'text-white' : 'text-...`
- **./src/app/page.tsx:130** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<div className={`p-5 rounded-2xl border mb-6 w-full shadow-inner transition-colors ${theme === 'dark...`
- **./src/app/page.tsx:131** (text-white without dark equivalent on a non-colored background)
  `<div className={`border-t pt-6 w-full transition-colors ${theme === 'dark' ? 'border-slate-700/50' :...`
- **./src/app/ui-test/page.tsx:19** (Hardcoded hex without dark mode: bg-[#050810] | text-white without dark equivalent on a non-colored background)
  `<div className={`min-h-screen p-8 transition-colors ${theme === 'dark' ? 'bg-[#050810] text-white' :...`
- **./src/app/users/page.tsx:199** (Hardcoded hex without dark mode: bg-[#050810])
  `<div className="flex h-screen items-center justify-center bg-[#050810]">`
- **./src/app/users/page.tsx:213** (text-white without dark equivalent on a non-colored background)
  `<h2 className="text-3xl font-black text-white">إدارة المستخدمين والصلاحيات</h2>`
- **./src/app/users/page.tsx:268** (text-white without dark equivalent on a non-colored background)
  `<td className="p-4 text-white">{u.name || '-'}</td>`
- **./src/app/users/page.tsx:322** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-2">`
- **./src/app/users/page.tsx:332** (text-white without dark equivalent on a non-colored background)
  `<input name="name" required defaultValue={editingUser?.name || ''} className="w-full bg-slate-950/70...`
- **./src/app/users/page.tsx:337** (text-white without dark equivalent on a non-colored background)
  `<input name="username" required defaultValue="" pattern="[a-z0-9_.]+" title="أحرف لاتينية صغيرة وأرق...`
- **./src/app/users/page.tsx:344** (text-white without dark equivalent on a non-colored background)
  `<input name="password" type={showPassword ? 'text' : 'password'} required minLength={6} className="w...`
- **./src/app/users/page.tsx:353** (text-white without dark equivalent on a non-colored background)
  `<select name="role" defaultValue={editingUser?.role || 'viewer'} className="w-full bg-slate-950/70 b...`
- **./src/app/users/page.tsx:359** (text-white without dark equivalent on a non-colored background)
  `<select name="isActive" defaultValue={editingUser?.isActive !== false ? 'true' : 'false'} className=...`
- **./src/app/users/page.tsx:372** (text-white without dark equivalent on a non-colored background)
  `<select name={`perm_${p.key}`} defaultValue={editingUser?.permissions?.[p.key] || 'none'} className=...`
- **./src/app/users/page.tsx:383** (text-white without dark equivalent on a non-colored background)
  `<button type="button" onClick={() => { setShowModal(false); setEditingUser(null); }} className="px-6...`
- **./src/components/CommitteesManager.tsx:162** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-2xl font-black text-white flex items-center gap-3">`
- **./src/components/CommitteesManager.tsx:165** (text-white without dark equivalent on a non-colored background)
  `<p className="text-sm font-bold text-slate-400 mt-2">نوع اللجنة: <span className="text-cyan-300">{se...`
- **./src/components/CommitteesManager.tsx:167** (text-white without dark equivalent on a non-colored background)
  `<button onClick={() => setSelectedCommittee(null)} className="px-5 py-2.5 bg-slate-700 hover:bg-slat...`
- **./src/components/CommitteesManager.tsx:180** (text-white without dark equivalent on a non-colored background)
  `<h4 className="text-xl font-black text-white">إجراءات التحقيق والعمل (الجلسات)</h4>`
- **./src/components/CommitteesManager.tsx:181** (text-white without dark equivalent on a non-colored background)
  `{canEdit && <button onClick={() => setShowActionForm(true)} className="px-5 py-2 bg-gradient-to-r fr...`
- **./src/components/CommitteesManager.tsx:216** (text-white without dark equivalent on a non-colored background)
  `<div><h3 className="text-2xl font-black text-white">إدارة اللجان والتقارير</h3><p className="text-sm...`
- **./src/components/CommitteesManager.tsx:218** (text-white without dark equivalent on a non-colored background)
  `<button onClick={handlePrint} className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-white roun...`
- **./src/components/CommitteesManager.tsx:222** (text-white without dark equivalent on a non-colored background)
  `<button onClick={() => { setIsEditing(false); setShowCommitteeForm(true); }} className="px-5 py-2.5 ...`
- **./src/components/CommitteesManager.tsx:261** (text-white without dark equivalent on a non-colored background)
  `<td className="p-4 text-white">{c.name}</td>`
- **./src/components/CommitteesManager.tsx:296** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><Users className="w-5 h-5 text...`
- **./src/components/CommitteesManager.tsx:367** (text-white without dark equivalent on a non-colored background)
  `<button type="submit" className="px-8 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 text-white fon...`
- **./src/components/CommitteesManager.tsx:379** (text-white without dark equivalent on a non-colored background)
  `<h3 className="text-xl font-black text-white flex items-center gap-3"><Plus className="w-5 h-5 text-...`
- **./src/components/CommitteesManager.tsx:424** (text-white without dark equivalent on a non-colored background)
  `<button type="submit" className="px-8 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white...`
- **./src/components/DashboardLayout.tsx:109** (Hardcoded hex without dark mode: bg-[#0a0f1c] | text-white without dark equivalent on a non-colored background)
  `<div className={`min-h-screen flex items-center justify-center ${theme === 'dark' ? 'bg-[#0a0f1c] te...`
- **./src/components/DashboardLayout.tsx:164** (Hardcoded hex without dark mode: bg-[#050810])
  `<div className={`flex h-screen font-sans overflow-hidden relative antialiased transition-colors dura...`
- **./src/components/DashboardLayout.tsx:190** (Hardcoded hex without dark mode: bg-[#0a0f1c] | bg-white without dark equivalent)
  `<div className={`flex h-24 items-center justify-between border-b p-4 min-w-[16rem] relative ${theme ...`
- **./src/components/DashboardLayout.tsx:195** (bg-white without dark equivalent)
  `<button onClick={() => setIsMobileMenuOpen(false)} className={`lg:hidden absolute left-4 p-2 rounded...`
- **./src/components/DashboardLayout.tsx:334** (bg-white without dark equivalent)
  `<header className={`sticky top-0 z-40 h-20 flex-shrink-0 flex items-center justify-between px-4 sm:p...`
- **./src/components/DashboardLayout.tsx:337** (bg-white without dark equivalent)
  `<button onClick={() => { setIsSidebarOpen(!isSidebarOpen); setIsMobileMenuOpen(!isMobileMenuOpen); }...`
- **./src/components/DashboardLayout.tsx:341** (bg-white without dark equivalent)
  `<button onClick={toggleTheme} className={`p-2.5 rounded-full transition-all flex items-center justif...`
- **./src/components/DashboardLayout.tsx:344** (Hardcoded hex without dark mode: bg-[#0a0f1c])
  `<div onClick={() => setShowProfileModal(true)} className={`flex items-center gap-2 p-1 pl-3 rounded-...`
- **./src/components/DashboardLayout.tsx:345** (bg-white without dark equivalent)
  `<div className={`h-9 w-9 rounded-full border-2 shadow-sm flex items-center justify-center overflow-h...`
- **./src/components/DashboardLayout.tsx:357** (text-white without dark equivalent on a non-colored background)
  `<span className={`hidden sm:block text-[11px] font-black tracking-wide ${theme === 'dark' ? 'text-wh...`
- **./src/components/DashboardLayout.tsx:427** (bg-white without dark equivalent)
  `<div className={`w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden border flex flex-col ${...`
- **./src/components/DashboardLayout.tsx:429** (text-white without dark equivalent on a non-colored background)
  `<h3 className={`text-xl font-black flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text...`
- **./src/components/DashboardLayout.tsx:442** (Hardcoded hex without dark mode: bg-[#0a0f1c] | text-white without dark equivalent on a non-colored background)
  `<input type="password" placeholder="أدخل كلمة المرور الجديدة" value={newPassword} onChange={(e) => s...`
- **./src/components/DashboardLayout.tsx:444** (text-white without dark equivalent on a non-colored background)
  `<button type="submit" disabled={loading} className="w-full py-3 rounded-2xl bg-gradient-to-r from-cy...`
- **./src/components/UI.tsx:26** (Hardcoded hex without dark mode: bg-[#0f172a])
  `<div className="bg-[#0f172a] rounded-[2rem] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col o...`
- **./src/components/UI.tsx:31** (Hardcoded hex without dark mode: bg-[#0f172a] | text-white without dark equivalent on a non-colored background)
  `<div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-[#0f172a] text-white">{children}</div...`
