const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../src/components/InquiriesModule.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const targetContainer = `            {/* Hidden Print Container */}
            <div id="print-table-container" className="hidden absolute top-0 left-0 w-[1200px] z-[-50] bg-white text-black p-8 pt-4" dir="rtl" style={{ fontFamily: "Arial, sans-serif" }}>
                <div className="flex justify-between items-start mb-10 pb-4 border-b-2 border-black">
                    <div className="text-right flex flex-col items-start w-1/3">
                        <img src="/logo.png" alt="OPDC Logo" className="w-20 h-20 mb-2" />
                        <h2 className="text-lg font-bold text-emerald-800">شركة توزيع المنتجات النفطية</h2>
                        <h3 className="text-lg font-bold text-emerald-800 mt-1">قسم التنسيق والمتابعة المركزي</h3>
                        <h3 className="text-xl font-bold mt-6">الى / السيد مدير القسم المحترم</h3>
                    </div>
                    
                    <div className="text-center flex flex-col items-center w-1/3">
                        <h2 className="text-xl font-bold">جمهورية العراق | وزارة النفط</h2>
                        <h2 className="text-md font-bold mt-1" dir="ltr">Republic of Iraq | Ministry of oil</h2>
                        
                        <h3 className="text-xl font-bold mt-12 underline">
                            م/ متابعة سجل الاستعلامات بتاريخ {filterType === 'daily' ? new Date().toLocaleDateString('ar-IQ') : filterType === 'all' ? 'جميع السجلات' : \`\${startDate} الى \${endDate}\`}
                        </h3>
                    </div>

                    <div className="text-left flex flex-col items-start w-1/3 pl-4">
                        {/* Empty left side */}
                    </div>
                </div>
                <table className="w-full text-right text-base border-collapse border border-black">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-3 border border-black font-bold">ت</th>
                            <th className="p-3 border border-black font-bold">الاسم</th>
                            <th className="p-3 border border-black font-bold">رقم الهوية</th>
                            <th className="p-3 border border-black font-bold">رقم الهاتف</th>
                            <th className="p-3 border border-black font-bold">الجهة</th>
                            <th className="p-3 border border-black font-bold">الهدف من المراجعة</th>
                            <th className="p-3 border border-black font-bold">تاريخ المراجعة</th>
                            <th className="p-3 border border-black font-bold">المدخل</th>
                            <th className="p-3 border border-black font-bold">الإجراء</th>
                            <th className="p-3 border border-black font-bold">ملاحظات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredInquiries.length === 0 ? (
                            <tr><td colSpan={9} className="p-4 text-center border border-black font-bold">لا توجد سجلات مطابقة.</td></tr>
                        ) : filteredInquiries.map((m, i) => (
                            <tr key={m.id || i}>
                                <td className="p-3 border border-black font-bold text-center">{i + 1}</td>
                                <td className="p-3 border border-black font-bold">{m.visitorName}</td>
                                <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorId || '-'}</td>
                                <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorPhone || '-'}</td>
                                <td className="p-3 border border-black">{m.destination}{m.detailedDestination ? \` - \${m.detailedDestination}\` : ''}</td>
                                <td className="p-3 border border-black">{m.purpose || '-'}</td>
                                <td className="p-3 border border-black" dir="ltr">{formatBaghdadTime(m)}</td>
                                <td className="p-3 border border-black">{resolveUserName(m.createdBy)}</td>
                                <td className="p-3 border border-black">
                                    {m.actionTaken === 'نعم' ? 'منجز' : m.actionTaken === 'لا' ? 'غير منجز' : m.actionTaken}
                                    {m.actionTaken === 'نعم' && m.actionTakenBy && \` (بواسطة: \${resolveUserName(m.actionTakenBy)})\`}
                                </td>
                                <td className="p-3 border border-black">{m.notes || '-'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>`;

const replacement = `            {/* Hidden Print Container */}
            <div id="print-table-container" className="hidden absolute top-0 left-0 w-[1200px] z-[-50] bg-white text-black" dir="rtl" style={{ fontFamily: "Arial, sans-serif" }}>
                {printChunks.length === 0 ? (
                    <div className="print-page-chunk p-8 pt-4 bg-white" style={{ minHeight: '1697px' }}>
                        <div className="flex justify-between items-start mb-10 pb-4 border-b-2 border-black">
                            <div className="text-right flex flex-col items-start w-1/3">
                                <img src="/logo.png" alt="OPDC Logo" className="w-20 h-20 mb-2" />
                                <h2 className="text-lg font-bold text-emerald-800">شركة توزيع المنتجات النفطية</h2>
                                <h3 className="text-lg font-bold text-emerald-800 mt-1">قسم التنسيق والمتابعة المركزي</h3>
                                <h3 className="text-xl font-bold mt-6">الى / السيد مدير القسم المحترم</h3>
                            </div>
                            
                            <div className="text-center flex flex-col items-center w-1/3">
                                <h2 className="text-xl font-bold">جمهورية العراق | وزارة النفط</h2>
                                <h2 className="text-md font-bold mt-1" dir="ltr">Republic of Iraq | Ministry of oil</h2>
                                
                                <h3 className="text-xl font-bold mt-12 underline">
                                    م/ متابعة سجل الاستعلامات بتاريخ {filterType === 'daily' ? new Date().toLocaleDateString('ar-IQ') : filterType === 'all' ? 'جميع السجلات' : \`\${startDate} الى \${endDate}\`}
                                </h3>
                            </div>

                            <div className="text-left flex flex-col items-start w-1/3 pl-4">
                            </div>
                        </div>
                        <table className="w-full text-right text-base border-collapse border border-black">
                            <thead className="bg-gray-100">
                                <tr>
                                    <th className="p-3 border border-black font-bold">ت</th>
                                    <th className="p-3 border border-black font-bold">الاسم</th>
                                    <th className="p-3 border border-black font-bold">رقم الهوية</th>
                                    <th className="p-3 border border-black font-bold">رقم الهاتف</th>
                                    <th className="p-3 border border-black font-bold">الجهة</th>
                                    <th className="p-3 border border-black font-bold">الهدف من المراجعة</th>
                                    <th className="p-3 border border-black font-bold">تاريخ المراجعة</th>
                                    <th className="p-3 border border-black font-bold">المدخل</th>
                                    <th className="p-3 border border-black font-bold">الإجراء</th>
                                    <th className="p-3 border border-black font-bold">ملاحظات</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td colSpan={10} className="p-4 text-center border border-black font-bold">لا توجد سجلات مطابقة.</td></tr>
                            </tbody>
                        </table>
                    </div>
                ) : printChunks.map((chunk, chunkIndex) => (
                    <div key={chunkIndex} className="print-page-chunk p-8 pt-4 bg-white" style={{ minHeight: '1697px' }}>
                        <div className="flex justify-between items-start mb-10 pb-4 border-b-2 border-black">
                            <div className="text-right flex flex-col items-start w-1/3">
                                <img src="/logo.png" alt="OPDC Logo" className="w-20 h-20 mb-2" />
                                <h2 className="text-lg font-bold text-emerald-800">شركة توزيع المنتجات النفطية</h2>
                                <h3 className="text-lg font-bold text-emerald-800 mt-1">قسم التنسيق والمتابعة المركزي</h3>
                                <h3 className="text-xl font-bold mt-6">الى / السيد مدير القسم المحترم</h3>
                            </div>
                            
                            <div className="text-center flex flex-col items-center w-1/3">
                                <h2 className="text-xl font-bold">جمهورية العراق | وزارة النفط</h2>
                                <h2 className="text-md font-bold mt-1" dir="ltr">Republic of Iraq | Ministry of oil</h2>
                                
                                <h3 className="text-xl font-bold mt-12 underline">
                                    م/ متابعة سجل الاستعلامات بتاريخ {filterType === 'daily' ? new Date().toLocaleDateString('ar-IQ') : filterType === 'all' ? 'جميع السجلات' : \`\${startDate} الى \${endDate}\`}
                                </h3>
                                <p className="text-sm mt-2 font-bold">(صفحة {chunkIndex + 1} من {printChunks.length})</p>
                            </div>

                            <div className="text-left flex flex-col items-start w-1/3 pl-4">
                            </div>
                        </div>
                        <table className="w-full text-right text-base border-collapse border border-black">
                            <thead className="bg-gray-100">
                                <tr>
                                    <th className="p-3 border border-black font-bold">ت</th>
                                    <th className="p-3 border border-black font-bold">الاسم</th>
                                    <th className="p-3 border border-black font-bold">رقم الهوية</th>
                                    <th className="p-3 border border-black font-bold">رقم الهاتف</th>
                                    <th className="p-3 border border-black font-bold">الجهة</th>
                                    <th className="p-3 border border-black font-bold">الهدف من المراجعة</th>
                                    <th className="p-3 border border-black font-bold">تاريخ المراجعة</th>
                                    <th className="p-3 border border-black font-bold">المدخل</th>
                                    <th className="p-3 border border-black font-bold">الإجراء</th>
                                    <th className="p-3 border border-black font-bold">ملاحظات</th>
                                </tr>
                            </thead>
                            <tbody>
                                {chunk.map((m, i) => {
                                    const globalIndex = (chunkIndex * chunkSize) + i + 1;
                                    return (
                                        <tr key={m.id || i}>
                                            <td className="p-3 border border-black font-bold text-center">{globalIndex}</td>
                                            <td className="p-3 border border-black font-bold">{m.visitorName}</td>
                                            <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorId || '-'}</td>
                                            <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorPhone || '-'}</td>
                                            <td className="p-3 border border-black">{m.destination}{m.detailedDestination ? \` - \${m.detailedDestination}\` : ''}</td>
                                            <td className="p-3 border border-black">{m.purpose || '-'}</td>
                                            <td className="p-3 border border-black" dir="ltr">{formatBaghdadTime(m)}</td>
                                            <td className="p-3 border border-black">{resolveUserName(m.createdBy)}</td>
                                            <td className="p-3 border border-black">
                                                {m.actionTaken === 'نعم' ? 'منجز' : m.actionTaken === 'لا' ? 'غير منجز' : m.actionTaken}
                                                {m.actionTaken === 'نعم' && m.actionTakenBy && \` (بواسطة: \${resolveUserName(m.actionTakenBy)})\`}
                                            </td>
                                            <td className="p-3 border border-black">{m.notes || '-'}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ))}
            </div>`;

content = content.replace(targetContainer, replacement);

fs.writeFileSync(filePath, content);
console.log('Replaced successfully');
