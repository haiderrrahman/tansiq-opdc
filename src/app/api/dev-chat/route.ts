import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb, getAdminStorage } from '@/lib/firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';

interface DevChatMemoryStore {
  threads: Map<string, any>;
  messages: Map<string, any[]>;
}

function getMemoryStore(): DevChatMemoryStore {
  if (!(globalThis as any).__devChatMemoryStore) {
    (globalThis as any).__devChatMemoryStore = {
      threads: new Map(),
      messages: new Map()
    };
  }
  return (globalThis as any).__devChatMemoryStore;
}

function sanitizeData(data: any): any {
  if (data === null || data === undefined) return null;
  if (typeof data !== 'object') return data;
  if (data instanceof Date) return data;
  if (Array.isArray(data)) return data.map(sanitizeData).filter(v => v !== undefined);
  
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) {
      clean[key] = sanitizeData(val);
    }
  }
  return clean;
}

function getStorageBucket() {
  try {
    return getAdminStorage().bucket();
  } catch {
    return null;
  }
}

async function persistThreadToStorage(threadId: string, messages: any[], threadData?: any) {
  const bucket = getStorageBucket();
  if (!bucket) return;
  try {
    const file = bucket.file(`dev_chats_store/${threadId}.json`);
    const payload = {
      threadId,
      threadData: threadData || {},
      messages: (messages || []).slice(-150),
      updatedAt: new Date().toISOString()
    };
    await file.save(Buffer.from(JSON.stringify(payload)), {
      contentType: 'application/json',
      resumable: false
    });
  } catch (err) {
    console.warn('Storage persistThread notice:', err);
  }
}

async function loadThreadFromStorage(threadId: string): Promise<{ messages: any[]; threadData?: any } | null> {
  const bucket = getStorageBucket();
  if (!bucket) return null;
  try {
    const file = bucket.file(`dev_chats_store/${threadId}.json`);
    const [exists] = await file.exists();
    if (!exists) return null;
    const [content] = await file.download();
    return JSON.parse(content.toString('utf-8'));
  } catch (err) {
    console.warn('Storage loadThread notice:', err);
    return null;
  }
}

async function persistAllThreadsToStorage(threads: any[]) {
  const bucket = getStorageBucket();
  if (!bucket) return;
  try {
    const file = bucket.file('dev_chats_store/_all_threads.json');
    await file.save(Buffer.from(JSON.stringify((threads || []).slice(0, 50))), {
      contentType: 'application/json',
      resumable: false
    });
  } catch (err) {
    console.warn('Storage persistAllThreads notice:', err);
  }
}

async function loadAllThreadsFromStorage(): Promise<any[] | null> {
  const bucket = getStorageBucket();
  if (!bucket) return null;
  try {
    const file = bucket.file('dev_chats_store/_all_threads.json');
    const [exists] = await file.exists();
    if (!exists) return null;
    const [content] = await file.download();
    return JSON.parse(content.toString('utf-8'));
  } catch (err) {
    console.warn('Storage loadAllThreads notice:', err);
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'send_message', threadId } = body;

    if (!threadId) {
      return NextResponse.json({ success: false, error: 'threadId is required' }, { status: 400 });
    }

    const store = getMemoryStore();
    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch (e) {
      console.warn('Firebase admin initialization notice:', e);
    }

    if (action === 'send_message') {
      const { msgPayload, threadUpdate } = body;

      const cleanMsg = sanitizeData(msgPayload || {});
      const nowIso = new Date().toISOString();
      const generatedMsgId = cleanMsg.id || `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      const msgForArray = {
        id: generatedMsgId,
        ...cleanMsg,
        createdAt: cleanMsg.createdAt || nowIso
      };

      const cleanThread = sanitizeData(threadUpdate || {});
      cleanThread.id = threadId;
      cleanThread.lastMessage = cleanThread.lastMessage || cleanMsg.text || (cleanMsg.attachment?.type === 'audio' ? '🎙️ رسالة صوتية' : '📎 ملف مرفق');
      cleanThread.lastSenderRole = cleanThread.lastSenderRole || cleanMsg.senderRole || 'employee';
      cleanThread.updatedAt = nowIso;
      cleanThread.lastMessageAt = nowIso;

      // 1. الحفظ الفوري في الذاكرة السريعة
      const curMsgs = store.messages.get(threadId) || [];
      const filtered = curMsgs.filter(m => m.id !== generatedMsgId);
      filtered.push(msgForArray);
      store.messages.set(threadId, filtered);

      const existingThread = store.threads.get(threadId) || {};
      const updatedThread = {
        ...existingThread,
        ...cleanThread
      };
      store.threads.set(threadId, updatedThread);

      // 2. الحفظ في Firebase Storage كنسخة احتياطية دائمة لا تعتمد على كوتا قراءة فايربيس
      persistThreadToStorage(threadId, filtered, updatedThread).catch(() => {});
      persistAllThreadsToStorage(Array.from(store.threads.values())).catch(() => {});

      // 3. الحفظ في Firestore
      if (adminDb) {
        try {
          const threadRef = adminDb.collection('developer_chats').doc(threadId);
          
          delete cleanMsg.createdAt;
          cleanMsg.createdAt = FieldValue.serverTimestamp();
          cleanMsg.clientAt = msgForArray.clientAt || Date.now();

          const addMsgPromise = threadRef.collection('messages').doc(generatedMsgId).set(cleanMsg, { merge: true }).catch(() => null);

          delete cleanThread.updatedAt;
          delete cleanThread.lastMessageAt;
          delete cleanThread.messages;
          cleanThread.updatedAt = FieldValue.serverTimestamp();
          cleanThread.lastMessageAt = FieldValue.serverTimestamp();

          if (cleanThread.lastSenderRole === 'programmer') {
            cleanThread.unreadByEmployee = FieldValue.increment(1);
          } else {
            cleanThread.unreadByProgrammer = FieldValue.increment(1);
          }

          const setThreadPromise = threadRef.set(cleanThread, { merge: true }).catch(() => null);

          await Promise.allSettled([addMsgPromise, setThreadPromise]);
        } catch (fsErr) {
          console.warn('Firestore write skipped due to quota limit, preserved in storage & memory:', fsErr);
        }
      }

      return NextResponse.json({ success: true, messageId: generatedMsgId });
    }

    if (action === 'ai_response') {
      const { aiMsgPayload } = body;
      const cleanAiMsg = sanitizeData(aiMsgPayload || {});
      const nowIso = new Date().toISOString();
      const generatedMsgId = cleanAiMsg.id || `ai_${Date.now()}`;

      const aiMsgForArray = {
        id: generatedMsgId,
        ...cleanAiMsg,
        createdAt: cleanAiMsg.createdAt || nowIso
      };

      // 1. حفظ رد الذكاء في الذاكرة السريعة
      const curMsgs = store.messages.get(threadId) || [];
      curMsgs.push(aiMsgForArray);
      store.messages.set(threadId, curMsgs);

      const existingThread = store.threads.get(threadId) || {};
      const updatedThread = {
        ...existingThread,
        id: threadId,
        lastMessage: `🤖 ${(cleanAiMsg.text || '').substring(0, 45)}...`,
        lastSenderRole: 'assistant',
        updatedAt: nowIso
      };
      store.threads.set(threadId, updatedThread);

      // 2. حفظ في Firebase Storage
      persistThreadToStorage(threadId, curMsgs, updatedThread).catch(() => {});
      persistAllThreadsToStorage(Array.from(store.threads.values())).catch(() => {});

      // 3. حفظ في Firestore
      if (adminDb) {
        try {
          delete cleanAiMsg.createdAt;
          cleanAiMsg.createdAt = FieldValue.serverTimestamp();

          const threadRef = adminDb.collection('developer_chats').doc(threadId);
          await threadRef.collection('messages').add(cleanAiMsg).catch(() => null);
          await threadRef.set({
            lastMessage: `🤖 ${(cleanAiMsg.text || '').substring(0, 45)}...`,
            lastSenderRole: 'assistant',
            updatedAt: FieldValue.serverTimestamp(),
            lastMessageAt: FieldValue.serverTimestamp(),
            messages: FieldValue.arrayUnion(aiMsgForArray)
          }, { merge: true }).catch(() => null);
        } catch (fsErr) {
          console.warn('Firestore AI save notice (storage & memory preserved):', fsErr);
        }
      }

      return NextResponse.json({ success: true, messageId: generatedMsgId });
    }

    if (action === 'update_status') {
      const { status } = body;
      const existingThread = store.threads.get(threadId) || {};
      const updated = { ...existingThread, id: threadId, status, updatedAt: new Date().toISOString() };
      store.threads.set(threadId, updated);
      persistAllThreadsToStorage(Array.from(store.threads.values())).catch(() => {});

      if (adminDb) {
        try {
          await adminDb.collection('developer_chats').doc(threadId).set({
            status,
            updatedAt: FieldValue.serverTimestamp()
          }, { merge: true });
        } catch {}
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'mark_read') {
      const { readerRole, newStatus } = body;
      const existingThread = store.threads.get(threadId) || {};
      const nowIso = new Date().toISOString();

      if (readerRole === 'programmer') {
        existingThread.unreadByProgrammer = 0;
        existingThread.programmerLastReadAt = nowIso;
        if (newStatus) existingThread.status = newStatus;
      } else {
        existingThread.unreadByEmployee = 0;
        existingThread.employeeLastReadAt = nowIso;
      }
      store.threads.set(threadId, existingThread);

      // تحديث حالة القراءة للرسائل المرسلة من الطرف المقابل
      const curMsgs = store.messages.get(threadId) || [];
      const shouldMarkMessage = (m: any) => {
        if (readerRole === 'programmer') {
          return (m.senderRole === 'employee' || !m.senderRole);
        } else {
          return (m.senderRole === 'programmer' || m.senderRole === 'assistant' || !m.senderRole);
        }
      };

      let hasMsgUpdates = false;
      const updatedMsgs = curMsgs.map(m => {
        if (shouldMarkMessage(m) && !m.read) {
          hasMsgUpdates = true;
          return { ...m, read: true, readAt: nowIso };
        }
        return m;
      });
      if (hasMsgUpdates) {
        store.messages.set(threadId, updatedMsgs);
        persistThreadToStorage(threadId, updatedMsgs, existingThread).catch(() => {});
      }

      persistAllThreadsToStorage(Array.from(store.threads.values())).catch(() => {});

      if (adminDb) {
        try {
          const updateData: Record<string, any> = readerRole === 'programmer'
            ? { 
                unreadByProgrammer: 0, 
                programmerLastReadAt: FieldValue.serverTimestamp() 
              }
            : { 
                unreadByEmployee: 0, 
                employeeLastReadAt: FieldValue.serverTimestamp() 
              };
          if (readerRole === 'programmer' && newStatus) {
            updateData.status = newStatus;
          }

          // تحديث مصفوفة messages في الوثيقة الرئيسية developer_chats/{threadId}
          try {
            const threadDocRef = adminDb.collection('developer_chats').doc(threadId);
            const threadDocSnap = await threadDocRef.get();
            if (threadDocSnap.exists && Array.isArray(threadDocSnap.data()?.messages)) {
              const docMsgs = threadDocSnap.data().messages.map((m: any) => {
                if (shouldMarkMessage(m) && !m.read) {
                  return { ...m, read: true, readAt: nowIso };
                }
                return m;
              });
              updateData.messages = docMsgs;
            }
          } catch {}

          await adminDb.collection('developer_chats').doc(threadId).set(updateData, { merge: true });

          // تحديث حالة read: true للرسائل في المجموعة الفرعية Firestore
          const msgsSnap = await adminDb.collection('developer_chats').doc(threadId)
            .collection('messages')
            .where('read', '==', false)
            .limit(50)
            .get()
            .catch(() => null);

          if (msgsSnap && !msgsSnap.empty) {
            const batch = adminDb.batch();
            msgsSnap.docs.forEach((docSnap: any) => {
              const data = docSnap.data();
              if (shouldMarkMessage(data)) {
                batch.update(docSnap.ref, { 
                  read: true, 
                  readAt: FieldValue.serverTimestamp() 
                });
              }
            });
            await batch.commit().catch(() => {});
          }
        } catch (dbErr) {
          console.warn('Firestore mark_read notice:', dbErr);
        }
      }
      return NextResponse.json({ success: true, readAt: nowIso });
    }

    if (action === 'edit_message') {
      const { messageId, newText } = body;
      if (!messageId || newText === undefined) {
        return NextResponse.json({ success: false, error: 'messageId and newText are required' }, { status: 400 });
      }

      const curMsgs = store.messages.get(threadId) || [];
      const updatedMsgs = curMsgs.map(m => {
        if (m.id === messageId) {
          return {
            ...m,
            text: newText,
            isEdited: true,
            editedAt: new Date().toISOString()
          };
        }
        return m;
      });
      store.messages.set(threadId, updatedMsgs);

      const curThread = store.threads.get(threadId) || {};
      if (updatedMsgs.length > 0 && updatedMsgs[updatedMsgs.length - 1].id === messageId) {
        curThread.lastMessage = newText;
        store.threads.set(threadId, curThread);
      }
      persistThreadToStorage(threadId, updatedMsgs, curThread).catch(() => {});

      if (adminDb) {
        try {
          const docRef = adminDb.collection('developer_chats').doc(threadId);
          const docSnap = await docRef.get();
          if (docSnap.exists) {
            const data = docSnap.data() || {};
            const docMsgs = (data.messages || []).map((m: any) => {
              if (m.id === messageId) {
                return {
                  ...m,
                  text: newText,
                  isEdited: true,
                  editedAt: new Date().toISOString()
                };
              }
              return m;
            });

            const updateData: any = {
              messages: docMsgs,
              updatedAt: FieldValue.serverTimestamp()
            };
            if (data.lastMessage && docMsgs.length > 0 && docMsgs[docMsgs.length - 1].id === messageId) {
              updateData.lastMessage = newText;
            }

            await docRef.set(updateData, { merge: true });

            const subDoc = docRef.collection('messages').doc(messageId);
            const subSnap = await subDoc.get();
            if (subSnap.exists) {
              await subDoc.update({
                text: newText,
                isEdited: true,
                editedAt: new Date().toISOString()
              });
            }
          }
        } catch (fsErr) {
          console.warn('Firestore edit_message notice:', fsErr);
        }
      }

      return NextResponse.json({ success: true, messageId, newText });
    }

    if (action === 'toggle_reaction') {
      const { messageId, emoji } = body;
      const curMsgs = store.messages.get(threadId) || [];
      const updated = curMsgs.map(m => {
        if (m.id === messageId) {
          const reactions = { ...(m.reactions || {}) };
          if (reactions[emoji]) delete reactions[emoji];
          else reactions[emoji] = 1;
          return { ...m, reactions };
        }
        return m;
      });
      store.messages.set(threadId, updated);
      persistThreadToStorage(threadId, updated).catch(() => {});

      if (adminDb) {
        try {
          const threadRef = adminDb.collection('developer_chats').doc(threadId);
          const snap = await threadRef.get();
          if (snap.exists) {
            const data = snap.data();
            if (Array.isArray(data?.messages)) {
              const fsUpdated = data.messages.map((m: any) => {
                if (m.id === messageId) {
                  const reactions = { ...(m.reactions || {}) };
                  if (reactions[emoji]) delete reactions[emoji];
                  else reactions[emoji] = 1;
                  return { ...m, reactions };
                }
                return m;
              });
              await threadRef.set({ messages: fsUpdated }, { merge: true });
            }
          }
        } catch (fsErr) {
          console.warn('Firestore toggle_reaction notice:', fsErr);
        }
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'delete_thread') {
      store.threads.delete(threadId);
      store.messages.delete(threadId);
      const remainingThreads = Array.from(store.threads.values());
      persistAllThreadsToStorage(remainingThreads).catch(() => {});

      const bucket = getStorageBucket();
      if (bucket) {
        try {
          await bucket.file(`dev_chats_store/${threadId}.json`).delete({ ignoreNotFound: true });
        } catch {}
      }

      if (adminDb) {
        try {
          const msgsSnap = await adminDb.collection('developer_chats').doc(threadId).collection('messages').get();
          const batch = adminDb.batch();
          msgsSnap.docs.forEach((doc: any) => batch.delete(doc.ref));
          batch.delete(adminDb.collection('developer_chats').doc(threadId));
          await batch.commit();
        } catch (fsErr) {
          console.warn('Firestore delete thread error:', fsErr);
        }
      }

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('API /dev-chat error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const store = getMemoryStore();

  try {
    const { searchParams } = new URL(req.url);
    const threadId = searchParams.get('threadId');
    const mode = searchParams.get('mode'); // 'threads' or 'messages'

    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch {}

    if (mode === 'threads') {
      let threads: any[] = [];
      let firestoreOk = false;

      if (adminDb) {
        try {
          const snap = await adminDb
            .collection('developer_chats')
            .orderBy('updatedAt', 'desc')
            .limit(50)
            .get();

          threads = snap.docs
            .filter((d: any) => !String(d.id || '').startsWith('__'))
            .map((d: any) => ({
            id: d.id,
            ...d.data(),
            updatedAt: d.data().updatedAt?.toDate?.() ? d.data().updatedAt.toDate().toISOString() : null,
            lastMessageAt: d.data().lastMessageAt?.toDate?.() ? d.data().lastMessageAt.toDate().toISOString() : null,
          }));

          threads.forEach((t: any) => store.threads.set(t.id, { ...(store.threads.get(t.id) || {}), ...t }));
          firestoreOk = true;
          persistAllThreadsToStorage(threads).catch(() => {});
        } catch (err: any) {
          console.warn('Firestore threads query failed (trying storage/memory fallback):', err?.message);
        }
      }

      if (!firestoreOk || threads.length === 0) {
        const fromStorage = await loadAllThreadsFromStorage();
        if (fromStorage && Array.isArray(fromStorage) && fromStorage.length > 0) {
          fromStorage.forEach((t: any) => store.threads.set(t.id, { ...(store.threads.get(t.id) || {}), ...t }));
        }
        threads = Array.from(store.threads.values()).sort((a, b) => {
          const tA = new Date(a.updatedAt || 0).getTime();
          const tB = new Date(b.updatedAt || 0).getTime();
          return tB - tA;
        });
      }

      return NextResponse.json({ success: true, threads });
    }

    if (threadId) {
      let messages: any[] = [];
      let firestoreOk = false;

      if (adminDb) {
        try {
          const snap = await adminDb
            .collection('developer_chats')
            .doc(threadId)
            .collection('messages')
            .orderBy('createdAt', 'asc')
            .limit(100)
            .get();

          messages = snap.docs.map((d: any) => ({
            id: d.id,
            ...d.data(),
            createdAt: d.data().createdAt?.toDate?.() ? d.data().createdAt.toDate().toISOString() : null,
          }));

          try {
            const threadDoc = await adminDb.collection('developer_chats').doc(threadId).get();
            if (threadDoc.exists && Array.isArray(threadDoc.data()?.messages)) {
              const docMsgs = threadDoc.data().messages;
              const existingIds = new Set(messages.map(m => m.id || m.text));
              docMsgs.forEach((dm: any) => {
                if (!existingIds.has(dm.id || dm.text)) {
                  messages.push(dm);
                }
              });
            }
          } catch {}

          if (messages.length > 0) {
            firestoreOk = true;
            const currentMem = store.messages.get(threadId) || [];
            const map = new Map<string, any>();
            currentMem.forEach(m => map.set(m.id || m.text, m));
            messages.forEach((m: any) => map.set(m.id || m.text, m));
            messages = Array.from(map.values()).sort((a, b) => {
              const tA = new Date(a.createdAt || 0).getTime();
              const tB = new Date(b.createdAt || 0).getTime();
              return tA - tB;
            });
            store.messages.set(threadId, messages);
            persistThreadToStorage(threadId, messages).catch(() => {});
          }
        } catch (err: any) {
          console.warn(`Firestore messages query failed for ${threadId} (trying storage/memory fallback):`, err?.message);
        }
      }

      if (!firestoreOk || messages.length === 0) {
        const fromStorage = await loadThreadFromStorage(threadId);
        if (fromStorage && Array.isArray(fromStorage.messages) && fromStorage.messages.length > 0) {
          const curMem = store.messages.get(threadId) || [];
          const map = new Map<string, any>();
          fromStorage.messages.forEach((m: any) => map.set(m.id || m.text, m));
          curMem.forEach(m => map.set(m.id || m.text, m));
          messages = Array.from(map.values()).sort((a, b) => {
            const tA = new Date(a.createdAt || 0).getTime();
            const tB = new Date(b.createdAt || 0).getTime();
            return tA - tB;
          });
          store.messages.set(threadId, messages);
        } else {
          messages = store.messages.get(threadId) || [];
        }
      }

      return NextResponse.json({ success: true, messages });
    }

    return NextResponse.json({ success: false, error: 'threadId or mode=threads required' }, { status: 400 });
  } catch (error: any) {
    console.error('API GET /dev-chat general error:', error);
    const { searchParams } = new URL(req.url);
    const threadId = searchParams.get('threadId');
    if (threadId) {
      return NextResponse.json({ success: true, messages: store.messages.get(threadId) || [], fromMemory: true });
    }
    return NextResponse.json({ success: true, threads: Array.from(store.threads.values()), fromMemory: true });
  }
}
