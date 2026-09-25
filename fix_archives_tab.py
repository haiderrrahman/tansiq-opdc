import re

with open('src/app/departments/logistics/components/ArchivesTab.tsx', 'r') as f:
    content = f.read()

# Add import for BranchMailSystem
content = content.replace("import { useLocalFolder } from '@/hooks/useLocalFolder';",
                          "import { useLocalFolder } from '@/hooks/useLocalFolder';\nimport BranchMailSystem from '@/components/BranchMailSystem';\nimport { useAuth } from '@/modules/auth/AuthContext';")

# Inside ArchivesTab component, update state and permissions
content = content.replace("export default function ArchivesTab({ dbUser }: any) {",
                          "export default function ArchivesTab({ dbUser, theme }: any) {\n  const { profile, user } = useAuth() as any;")

content = content.replace("const [view, setView] = useState<'all' | 'incoming' | 'outgoing'>('all');",
                          "const [view, setView] = useState<'incoming' | 'outgoing'>('incoming');")

# Permission checks
perm_checks = """
  const hasIncomingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_incoming_mail;
  const hasOutgoingSystemPerm = dbUser?.role === 'admin' || dbUser?.permissions?.logistics_outgoing_mail;
  const hasLocalArchivePerm = dbUser?.role === 'admin' || dbUser?.permissions?.archive;
"""
content = content.replace("const canEdit = dbUser?.role === 'admin' || dbUser?.permissions?.archive === 'edit';",
                          "const canEdit = dbUser?.role === 'admin' || dbUser?.permissions?.archive === 'edit';\n" + perm_checks)


# Replace the old view tabs with the two main tabs
old_tabs = """          <div className={`flex rounded-xl p-0.5 border self-start ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700/40' : 'bg-slate-100 border-slate-200'}`}>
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

new_tabs = """          <div className={`flex w-full sm:w-auto rounded-xl p-1 border ${theme === 'dark' ? 'bg-slate-900/80 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
            {[
              { k: 'incoming', l: 'البريد الوارد', i: <ArrowDownToLine className="w-4 h-4"/> },
              { k: 'outgoing', l: 'البريد الصادر', i: <ArrowUpFromLine className="w-4 h-4"/> },
            ].map(t => (
              <button key={t.k} onClick={() => setView(t.k as any)}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-black transition-all ${view === t.k ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20' : theme === 'dark' ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-800 hover:bg-white'}`}>
                {t.i} {t.l}
              </button>
            ))}
          </div>"""

content = content.replace(old_tabs, new_tabs)

# Inject BranchMailSystem before the table if permission allows
# Find the start of the Table section:
# {/* ── Table ── */}
# <div className={`overflow-x-auto rounded-2xl border shadow-xl

branch_mail_injection = """
      {/* ── Branch Mail System (Transferred Mail) ── */}
      {view === 'incoming' && hasIncomingSystemPerm && (
        <div className={`rounded-3xl p-6 shadow-xl border mb-6 ${theme === 'dark' ? 'bg-white/5 border-slate-700/50' : 'bg-white border-slate-200'}`}>
            <BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="incoming" theme={theme} />
        </div>
      )}
      {view === 'outgoing' && hasOutgoingSystemPerm && (
        <div className={`rounded-3xl p-6 shadow-xl border mb-6 ${theme === 'dark' ? 'bg-white/5 border-slate-700/50' : 'bg-white border-slate-200'}`}>
            <BranchMailSystem departmentName="شعبة المتابعة اللوجستية" mode="outgoing" theme={theme} />
        </div>
      )}

      {hasLocalArchivePerm && (
        <>
          <div className="flex items-center gap-2 mb-2 px-1">
             <Archive className="w-5 h-5 text-emerald-500" />
             <h3 className={`font-black text-lg ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>الأرشفة المحلية ({view === 'incoming' ? 'الوارد' : 'الصادر'})</h3>
          </div>
"""

content = content.replace("{/* ── Table ── */}\n      <div className={`overflow-x-auto rounded-2xl border shadow-xl", branch_mail_injection + "\n      <div className={`overflow-x-auto rounded-2xl border shadow-xl")

# Close the fragment at the end of the table
# The table ends around here:
#       </div>
#
#       {/* ── Folder Files Quick Attach (when row selected) ── */}

content = content.replace("      {/* ── Folder Files Quick Attach (when row selected) ── */}", "        </>\n      )}\n\n      {/* ── Folder Files Quick Attach (when row selected) ── */}")

# Remove or hide "showStats" since it might not be as relevant or needs to be wrapped. Let's wrap stats and table in hasLocalArchivePerm.
# But wait, stats are at the top. Let's just wrap stats.
content = content.replace("{/* ── Stats ── */}\n      {showStats && (", "{/* ── Stats ── */}\n      {showStats && hasLocalArchivePerm && (")

# Scanner Panel is also for local archive
content = content.replace("{/* ── Scanner Panel ── */}\n      {showScanner && (", "{/* ── Scanner Panel ── */}\n      {showScanner && hasLocalArchivePerm && (")

# Search and filter panel is also for local archive
content = content.replace("{/* ── Search & Filter ── */}\n      <div className={`rounded-[1.25rem] border p-3 space-y-2", "{/* ── Search & Filter ── */}\n      {hasLocalArchivePerm && (\n      <div className={`rounded-[1.25rem] border p-3 space-y-2")

# And close the search and filter panel wrapper
content = content.replace("</div>\n\n      {/* ── Branch Mail System (Transferred Mail) ── */}", "</div>\n      )}\n\n      {/* ── Branch Mail System (Transferred Mail) ── */}")

# Re-read to ensure it matches correctly. Wait, I added BranchMailSystem comment just now!
# I'll just write the python script to correctly modify it.

with open('src/app/departments/logistics/components/ArchivesTab.tsx', 'w') as f:
    f.write(content)

