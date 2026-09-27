const fs = require('fs');
const path = require('path');

const filePath = path.join(process.cwd(), 'src/app/users/page.tsx');
let code = fs.readFileSync(filePath, 'utf8');

// 1. Add Key icon to imports
if (!code.includes('Key')) {
  code = code.replace("History  } from 'lucide-react'", "History, Key  } from 'lucide-react'");
}

// 2. Add state for loading
if (!code.includes('const [isResettingBulk, setIsResettingBulk]')) {
  code = code.replace(
    /const \[searchQuery, setSearchQuery\] = useState\(''\);/,
    `const [searchQuery, setSearchQuery] = useState('');\n  const [isResettingBulk, setIsResettingBulk] = useState(false);\n  const [resettingUser, setResettingUser] = useState<string | null>(null);`
  );
}

// 3. Add handleResetPassword function
if (!code.includes('handleResetPassword')) {
  code = code.replace(
    /const toggleActive = async \(user: User\) => \{/,
    `const handleResetPassword = async (userId: string) => {
    if (!window.confirm('هل أنت متأكد من إعادة تعيين كلمة المرور إلى (11112222) لهذا الحساب؟')) return;
    setResettingUser(userId);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': \`Bearer \${await auth.currentUser?.getIdToken()}\`
        },
        body: JSON.stringify({ uid: userId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast(data.message, 'success');
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setResettingUser(null);
    }
  };

  const handleBulkReset = async () => {
    if (!window.confirm('تحذير: سيتم تصفير كلمة المرور إلى (11112222) لجميع الحسابات التي لم تقم بتسجيل الدخول مطلقاً. هل أنت متأكد؟')) return;
    setIsResettingBulk(true);
    try {
      const res = await fetch('/api/admin/bulk-reset-passwords', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': \`Bearer \${await auth.currentUser?.getIdToken()}\`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast(data.message, 'success');
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setIsResettingBulk(false);
    }
  };

  const toggleActive = async (user: User) => {`
  );
}

// 4. Add the individual reset button
if (!code.includes('handleResetPassword(u.id)')) {
  code = code.replace(
    /title="تعديل الحساب"><Edit className="w-4 h-4" \/><\/button>/,
    `title="تعديل الحساب"><Edit className="w-4 h-4" /></button>
                          <button 
                            onClick={() => handleResetPassword(u.id)} 
                            disabled={resettingUser === u.id}
                            className="p-2 rounded-lg bg-orange-100 text-orange-600 hover:bg-orange-600 hover:text-white dark:bg-orange-500/20 dark:text-orange-400 dark:hover:bg-orange-600 transition-colors disabled:opacity-50" 
                            title="إعادة تعيين كلمة المرور (11112222)">
                            <Key className="w-4 h-4" />
                          </button>`
  );
}

// 5. Add the bulk reset button next to add user
if (!code.includes('handleBulkReset')) {
  code = code.replace(
    /<button onClick=\{.*? setShowModal\(true\); \}\} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black flex items-center gap-2 shadow-lg shadow-indigo-500\/30">/,
    `<button onClick={handleBulkReset} disabled={isResettingBulk} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-black flex items-center gap-2 shadow-lg shadow-rose-500/30 disabled:opacity-50 ml-3">
                  <Key className={\`w-4 h-4 \${isResettingBulk ? 'animate-spin' : ''}\`} /> {isResettingBulk ? 'جاري التصفير...' : 'تصفير الحسابات غير المسجلة'}
                </button>
                <button onClick={() => { setEditingUser(null); setShowModal(true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black flex items-center gap-2 shadow-lg shadow-indigo-500/30">`
  );
}

fs.writeFileSync(filePath, code);
console.log("Patched UsersManager");
