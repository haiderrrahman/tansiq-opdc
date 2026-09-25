import re

with open('src/app/departments/logistics/components/ArchivesTab.tsx', 'r') as f:
    text = f.read()

# 1. Imports
text = text.replace(
    "import { useLocalFolder } from '@/hooks/useLocalFolder';",
    "import { useLocalFolder } from '@/hooks/useLocalFolder';\nimport BranchMailSystem from '@/components/BranchMailSystem';\nimport { useAuth } from '@/modules/auth/AuthContext';"
)

# 2. Signature and perms
old_sig = "export default function ArchivesTab({ dbUser }: any) {"
new_sig = """export default function ArchivesTab({ dbUser, theme }: any) {
  const { profile, user } = useAuth() as any;
  const hasIncomingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_incoming_mail;
  const hasOutgoingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_outgoing_mail;
  const hasLocalArchivePerm = dbUser?.role === 'admin' || dbUser?.permissions?.archive;"""
text = text.replace(old_sig, new_sig)

# 3. View state
text = text.replace(
    "const [view, setView] = useState<'all' | 'incoming' | 'outgoing'>('all');",
    "const [view, setView] = useState<'incoming' | 'outgoing'>('incoming');"
)

# 4. In render, inject the view tabs at the very top.
# Look for: <div className="space-y-4 animate-in fade-in duration-300" dir="rtl">
#       {/* ── Header ── */}
injection = """<div className="space-y-4 animate-in fade-in duration-300" dir="rtl">

      <div className={`flex w-full sm:w-auto rounded-xl p-1 border ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
        {[
          { k: 'incoming', l: 'البريد الوارد', i: <ArrowDownToLine className="w-4 h-4"/> },
          { k: 'outgoing', l: 'البريد الصادر', i: <ArrowUpFromLine className="w-4 h-4"/> },
        ].map(t => (
          <button key={t.k} onClick={() => setView(t.k as any)}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-black transition-all ${view === t.k ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20' : theme === 'dark' ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-800 hover:bg-white'}`}>
            {t.i} {t.l}
          </button>
        ))}
      </div>

      {view === 'incoming' && hasIncomingSystemPerm && (
        <div className={`rounded-3xl p-6 shadow-xl border mb-6 ${theme === 'dark' ? 'bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
            <BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="incoming" theme={theme} />
        </div>
      )}
      {view === 'outgoing' && hasOutgoingSystemPerm && (
        <div className={`rounded-3xl p-6 shadow-xl border mb-6 ${theme === 'dark' ? 'bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}`}>
            <BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="outgoing" theme={theme} />
        </div>
      )}

      {hasLocalArchivePerm && (
        <>
          {/* ── Header ── */}"""

text = text.replace("""<div className="space-y-4 animate-in fade-in duration-300" dir="rtl">

      {/* ── Header ── */}""", injection)

# 5. Hide the old view tabs inside Search & Filter
old_tabs = """          {/* View tabs */}
          <div className={`flex rounded-xl p-0.5 border self-start ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700/40' : 'bg-slate-100 border-slate-200'}`}>
            {[
              { k: 'all', l: 'الكل', i: <Archive className="w-3 h-3"/> },
              { k: 'incoming', l: 'الوارد', i: <ArrowDownToLine className="w-3 h-3"/> },
              { k: 'outgoing', l: 'الصادر', i: <ArrowUpFromLine className="w-3 h-3"/> },
            ].map(t => (
              <button key={t.k} onClick={() => setView(t.k as any)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-black transition-all ${view === t.k ? 'bg-emerald-600 text-white shadow' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'}`}>
                {t.i} {t.l}
              </button>
            ))}
          </div>"""

text = text.replace(old_tabs, "")

# 6. Add closing bracket for hasLocalArchivePerm right before the final </div> of ArchivesTab
text = text.replace("""      {/* ── Folder Files Quick Attach (when row selected) ── */}""", """        </>
      )}

      {/* ── Folder Files Quick Attach (when row selected) ── */}""")

with open('src/app/departments/logistics/components/ArchivesTab.tsx', 'w') as f:
    f.write(text)

