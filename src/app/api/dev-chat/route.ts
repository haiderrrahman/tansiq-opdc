import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';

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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'send_message', threadId } = body;

    if (!threadId) {
      return NextResponse.json({ success: false, error: 'threadId is required' }, { status: 400 });
    }

    const adminDb = getAdminDb();

    if (action === 'send_message') {
      const { msgPayload, threadUpdate } = body;

      const cleanMsg = sanitizeData(msgPayload || {});
      delete cleanMsg.createdAt;
      cleanMsg.createdAt = FieldValue.serverTimestamp();

      const msgDocRef = await adminDb
        .collection('developer_chats')
        .doc(threadId)
        .collection('messages')
        .add(cleanMsg);

      const msgForArray = {
        id: msgDocRef.id,
        ...sanitizeData(msgPayload || {}),
        createdAt: new Date().toISOString()
      };

      const cleanThread = sanitizeData(threadUpdate || {});
      delete cleanThread.updatedAt;
      delete cleanThread.lastMessageAt;
      cleanThread.updatedAt = FieldValue.serverTimestamp();
      cleanThread.lastMessageAt = FieldValue.serverTimestamp();

      cleanThread.lastMessage = cleanThread.lastMessage || cleanMsg.text || (cleanMsg.attachment?.type === 'audio' ? '🎙️ رسالة صوتية' : '📎 ملف مرفق');
      cleanThread.lastSenderRole = cleanThread.lastSenderRole || cleanMsg.senderRole || 'employee';

      // Increment counters safely
      if (cleanThread.lastSenderRole === 'programmer') {
        cleanThread.unreadByEmployee = FieldValue.increment(1);
      } else {
        cleanThread.unreadByProgrammer = FieldValue.increment(1);
      }

      cleanThread.messages = FieldValue.arrayUnion(msgForArray);

      await adminDb
        .collection('developer_chats')
        .doc(threadId)
        .set(cleanThread, { merge: true });

      return NextResponse.json({ success: true, messageId: msgDocRef.id });
    }

    if (action === 'ai_response') {
      const { aiMsgPayload } = body;
      const cleanAiMsg = sanitizeData(aiMsgPayload || {});
      cleanAiMsg.createdAt = FieldValue.serverTimestamp();

      const aiDocRef = await adminDb
        .collection('developer_chats')
        .doc(threadId)
        .collection('messages')
        .add(cleanAiMsg);

      const aiMsgForArray = {
        id: aiDocRef.id,
        ...sanitizeData(aiMsgPayload || {}),
        createdAt: new Date().toISOString()
      };

      await adminDb
        .collection('developer_chats')
        .doc(threadId)
        .set({
          lastMessage: `🤖 ${(cleanAiMsg.text || '').substring(0, 45)}...`,
          lastSenderRole: 'assistant',
          updatedAt: FieldValue.serverTimestamp(),
          lastMessageAt: FieldValue.serverTimestamp(),
          messages: FieldValue.arrayUnion(aiMsgForArray)
        }, { merge: true });

      return NextResponse.json({ success: true, messageId: aiDocRef.id });
    }

    if (action === 'update_status') {
      const { status, statusMessage } = body;
      await adminDb.collection('developer_chats').doc(threadId).set({
        status,
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });

      if (statusMessage) {
        const cleanStatusMsg = sanitizeData(statusMessage);
        cleanStatusMsg.createdAt = FieldValue.serverTimestamp();
        await adminDb
          .collection('developer_chats')
          .doc(threadId)
          .collection('messages')
          .add(cleanStatusMsg);
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'mark_read') {
      const { readerRole } = body; // 'programmer' or 'employee'
      const updateData: Record<string, any> = {};
      if (readerRole === 'programmer') {
        updateData.unreadByProgrammer = 0;
      } else {
        updateData.unreadByEmployee = 0;
      }
      await adminDb.collection('developer_chats').doc(threadId).set(updateData, { merge: true });
      return NextResponse.json({ success: true });
    }

    if (action === 'toggle_reaction') {
      const { messageId, emoji, userName } = body;
      if (!messageId || !emoji) {
        return NextResponse.json({ success: false, error: 'messageId and emoji required' }, { status: 400 });
      }
      const msgRef = adminDb.collection('developer_chats').doc(threadId).collection('messages').doc(messageId);
      const msgSnap = await msgRef.get();
      if (msgSnap.exists) {
        const existingReactions = msgSnap.data()?.reactions || {};
        const currentCount = existingReactions[emoji] || 0;
        const newReactions = { ...existingReactions };
        if (currentCount > 0) {
          delete newReactions[emoji];
        } else {
          newReactions[emoji] = 1;
        }
        await msgRef.update({ reactions: newReactions });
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
  try {
    const { searchParams } = new URL(req.url);
    const threadId = searchParams.get('threadId');
    const mode = searchParams.get('mode'); // 'threads' or 'messages'

    const adminDb = getAdminDb();

    if (mode === 'threads') {
      const snap = await adminDb
        .collection('developer_chats')
        .orderBy('updatedAt', 'desc')
        .get();

      const threads = snap.docs.map(d => ({
        id: d.id,
        ...d.data(),
        updatedAt: d.data().updatedAt?.toDate?.() ? d.data().updatedAt.toDate().toISOString() : null,
        lastMessageAt: d.data().lastMessageAt?.toDate?.() ? d.data().lastMessageAt.toDate().toISOString() : null,
      }));

      return NextResponse.json({ success: true, threads });
    }

    if (threadId) {
      const snap = await adminDb
        .collection('developer_chats')
        .doc(threadId)
        .collection('messages')
        .orderBy('createdAt', 'asc')
        .get();

      const messages = snap.docs.map(d => ({
        id: d.id,
        ...d.data(),
        createdAt: d.data().createdAt?.toDate?.() ? d.data().createdAt.toDate().toISOString() : null,
      }));

      return NextResponse.json({ success: true, messages });
    }

    return NextResponse.json({ success: false, error: 'threadId or mode=threads required' }, { status: 400 });
  } catch (error: any) {
    console.error('API GET /dev-chat error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Internal error' }, { status: 500 });
  }
}
