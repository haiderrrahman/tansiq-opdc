const fs = require('fs');
const filePath = 'src/app/track/[id]/page.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// 1. We need to add handleMarkComplete
const handleMarkCompleteStr = `    const handleMarkComplete = async () => {
        setActionTakenInput('نعم');
        setSubmitting(true);
        try {
            const docRef = doc(db, 'admin_inquiries', params.id);
            await updateDoc(docRef, {
                actionTaken: 'نعم',
                actionTakenBy: 'المراجع (عبر QR)',
                actionTakenDate: new Date().toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' }),
                actionTakenTimestamp: Date.now()
            });
            setInquiry((prev: any) => ({
                ...prev,
                actionTaken: 'نعم',
                actionTakenBy: 'المراجع (عبر QR)'
            }));
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء التحديث.');
        }
        setSubmitting(false);
    };`;

content = content.replace('const isComplete = inquiry.actionTaken === \'نعم\';', handleMarkCompleteStr + '\n\n    const isComplete = inquiry.actionTaken === \'نعم\';');

// 2. We replace the top banner
const oldBanner = `{/* Status Banner */}
                    <div className={\`p-4 flex items-center justify-center gap-2 font-black text-lg shadow-sm z-10 \${isComplete ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}\`}>
                        {isComplete ? <CheckCircle2 className="w-6 h-6" /> : <Loader2 className="w-6 h-6 animate-spin" />}
                        {isComplete ? 'المعاملة مكتملة - تم الإجراء' : 'المعاملة قيد الإجراء'}
                    </div>`;

const newBanner = `{/* Status Banner */}
                    <div className={\`p-4 flex flex-col md:flex-row items-center justify-between gap-4 font-black shadow-sm z-10 \${isComplete ? 'bg-emerald-500 text-white' : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'}\`}>
                        <div className="flex items-center gap-2 text-lg">
                            {isComplete ? <CheckCircle2 className="w-6 h-6" /> : null}
                            <span>{isComplete ? 'المعاملة مكتملة - تم الإجراء' : 'المعاملة قيد الإجراء'}</span>
                        </div>
                        
                        {!isComplete && (
                            <div className="flex flex-col sm:flex-row items-center gap-3 bg-white/20 px-5 py-2.5 rounded-2xl w-full md:w-auto">
                                <span className="text-sm sm:text-base font-bold text-white whitespace-nowrap">هل اكتملت المراجعة؟</span>
                                <button 
                                    type="button"
                                    onClick={handleMarkComplete}
                                    disabled={submitting}
                                    className="flex items-center justify-center gap-2 bg-white text-emerald-600 px-6 py-2 rounded-xl shadow-sm hover:bg-emerald-50 transition-colors w-full sm:w-auto"
                                >
                                    {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                                    <span className="text-sm font-black whitespace-nowrap">نعم، تم إنجازها</span>
                                </button>
                            </div>
                        )}
                    </div>`;
                    
content = content.replace(oldBanner, newBanner);

// 3. Remove the old input checkbox from the bottom form
const oldInputArea = `{!isComplete && (
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-l from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 p-5 rounded-2xl border-2 border-amber-300 dark:border-amber-700/50 shadow-md">
                                        <div className="flex items-center gap-2">
                                            <span className="text-lg font-black text-amber-800 dark:text-amber-400">هل اكتملت المراجعة؟</span>
                                            <span className="text-sm font-bold text-amber-600 dark:text-amber-500">(يرجى التأكيد)</span>
                                        </div>
                                        <label className={\`flex justify-center items-center gap-3 cursor-pointer px-6 py-3.5 rounded-xl shadow-sm border-2 transition-all \${actionTakenInput === 'نعم' ? 'bg-emerald-50 border-emerald-500 dark:bg-emerald-900/30 dark:border-emerald-500' : 'bg-white border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 dark:bg-slate-800 dark:border-slate-600 dark:hover:border-emerald-500 dark:hover:bg-emerald-900/20'}\`}>
                                            <input type="radio" name="actionTakenInput" value="نعم" checked={actionTakenInput === 'نعم'} onChange={(e) => setActionTakenInput(e.target.value)} className="w-6 h-6 text-emerald-600 accent-emerald-600 cursor-pointer" />
                                            <span className={\`text-base font-black \${actionTakenInput === 'نعم' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}\`}>نعم، تم إنجازها</span>
                                        </label>
                                    </div>
                                )}`;

content = content.replace(oldInputArea, "");

fs.writeFileSync(filePath, content);
console.log("Updated track page");
