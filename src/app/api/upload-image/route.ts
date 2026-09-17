import { NextRequest, NextResponse } from 'next/server';
import { getAdminStorage } from '@/lib/firebaseAdmin';

export async function POST(req: NextRequest) {
  try {
    const { base64, path } = await req.json();

    if (!base64 || !path) {
      return NextResponse.json({ error: 'Missing base64 data or path' }, { status: 400 });
    }

    // base64 comes as data:image/jpeg;base64,xxxx
    const base64Data = base64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(base64Data, 'base64');
    
    const mimeTypeMatch = base64.match(/^data:(image\/\w+);base64,/);
    const contentType = mimeTypeMatch ? mimeTypeMatch[1] : 'image/jpeg';

    const bucket = getAdminStorage().bucket();
    const file = bucket.file(path);

    await file.save(buffer, {
      metadata: {
        contentType: contentType,
      },
    });

    // Generate Firebase Storage compatible public URL
    const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media`;

    return NextResponse.json({ url: publicUrl }, { status: 200 });

  } catch (error: any) {
    console.error('Error uploading image via API:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
