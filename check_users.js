import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';
import * as path from 'path';

// read firebase-applet-config.json for project ID
const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// We don't have a service account key here, we are using default credentials or we need to find how it's initialized.
// Actually, this environment might have GOOGLE_APPLICATION_CREDENTIALS set.
try {
  initializeApp({
    projectId: config.projectId
  });
  const db = getFirestore();
  db.collection('users_login').get().then(snap => {
    console.log("Found", snap.size, "users in Firestore users_login collection:");
    snap.forEach(doc => {
      console.log("-", doc.id, "=>", doc.data());
    });
  }).catch(err => {
    console.error("Firestore query failed:", err);
  });
} catch (e) {
  console.error("Init failed:", e);
}
