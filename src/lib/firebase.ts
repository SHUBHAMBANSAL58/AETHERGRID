import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AlertNotificationItem,
  AlertRuleItem,
  CopilotThreadSummary,
  GeoLocation,
  SavedComparisonItem,
  SavedLocationItem,
  UserPreferences,
} from '../types/aethergrid';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection offline: verify firebase-applet-config.json.');
    }
    return false;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAccount() {
  return signOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export async function syncUserProfile(
  user: User,
  prefs: UserPreferences
): Promise<UserPreferences> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email || 'user@example.com',
        displayName: (user.displayName || user.email || 'Researcher').slice(0, 100),
        tempUnit: prefs.tempUnit,
        windUnit: prefs.windUnit,
        theme: prefs.theme,
        defaultLocationName: prefs.defaultLocationName.slice(0, 120),
        defaultLat: prefs.defaultLat,
        defaultLon: prefs.defaultLon,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return prefs;
    }
    const data = snap.data();
    return {
      ...prefs,
      tempUnit: data.tempUnit === 'F' ? 'F' : 'C',
      windUnit: data.windUnit === 'ms' || data.windUnit === 'mph' ? data.windUnit : 'kmh',
      theme: data.theme === 'light' ? 'light' : 'dark',
      defaultLocationName: typeof data.defaultLocationName === 'string' ? data.defaultLocationName : prefs.defaultLocationName,
      defaultLat: typeof data.defaultLat === 'number' ? data.defaultLat : prefs.defaultLat,
      defaultLon: typeof data.defaultLon === 'number' ? data.defaultLon : prefs.defaultLon,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserPreferencesToCloud(user: User, prefs: UserPreferences) {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email || 'user@example.com',
        displayName: (user.displayName || user.email || 'Researcher').slice(0, 100),
        tempUnit: prefs.tempUnit,
        windUnit: prefs.windUnit,
        theme: prefs.theme,
        defaultLocationName: (prefs.defaultLocationName || 'New Delhi').slice(0, 120),
        defaultLat: prefs.defaultLat,
        defaultLon: prefs.defaultLon,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(ref, {
      displayName: (user.displayName || user.email || 'Researcher').slice(0, 100),
      tempUnit: prefs.tempUnit,
      windUnit: prefs.windUnit,
      theme: prefs.theme,
      defaultLocationName: (prefs.defaultLocationName || 'New Delhi').slice(0, 120),
      defaultLat: prefs.defaultLat,
      defaultLon: prefs.defaultLon,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSavedLocations(uid: string): Promise<SavedLocationItem[]> {
  const path = `users/${uid}/saved_locations`;
  try {
    const q = query(collection(db, 'users', uid, 'saved_locations'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name),
        country: String(data.country || ''),
        admin1: typeof data.admin1 === 'string' ? data.admin1 : undefined,
        lat: Number(data.lat),
        lon: Number(data.lon),
        timezone: typeof data.timezone === 'string' ? data.timezone : undefined,
        label: typeof data.label === 'string' ? data.label : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveLocationToCloud(uid: string, loc: GeoLocation, label = 'Monitored') {
  const docId = sanitizeId(`${loc.name}_${loc.lat.toFixed(2)}_${loc.lon.toFixed(2)}`);
  const path = `users/${uid}/saved_locations/${docId}`;
  try {
    const ref = doc(db, 'users', uid, 'saved_locations', docId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      return docId;
    }
    await setDoc(ref, {
      userId: uid,
      name: (loc.name.trim() || 'Unknown Location').slice(0, 120),
      country: (loc.country || 'Unknown').slice(0, 100),
      admin1: (loc.admin1 || '').slice(0, 100),
      lat: loc.lat,
      lon: loc.lon,
      timezone: (loc.timezone || 'UTC').slice(0, 80),
      label: (label.trim() || 'Monitored').slice(0, 60),
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeLocationFromCloud(uid: string, locationId: string) {
  const path = `users/${uid}/saved_locations/${locationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'saved_locations', locationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAlertRules(uid: string): Promise<AlertRuleItem[]> {
  const path = `users/${uid}/alert_rules`;
  try {
    const q = query(collection(db, 'users', uid, 'alert_rules'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        locationName: String(data.locationName),
        lat: Number(data.lat),
        lon: Number(data.lon),
        metric: data.metric,
        operator: data.operator,
        threshold: Number(data.threshold),
        enabled: Boolean(data.enabled),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAlertRuleInCloud(uid: string, rule: Omit<AlertRuleItem, 'id'>) {
  const docId = sanitizeId(`rule_${Date.now()}`);
  const path = `users/${uid}/alert_rules/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'alert_rules', docId), {
      userId: uid,
      locationName: (rule.locationName.trim() || 'Unknown Location').slice(0, 120),
      lat: rule.lat,
      lon: rule.lon,
      metric: rule.metric,
      operator: rule.operator,
      threshold: rule.threshold,
      enabled: rule.enabled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAlertRuleInCloud(uid: string, rule: AlertRuleItem) {
  const path = `users/${uid}/alert_rules/${rule.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'alert_rules', rule.id), {
      enabled: !rule.enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAlertRuleInCloud(uid: string, ruleId: string) {
  const path = `users/${uid}/alert_rules/${ruleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'alert_rules', ruleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function logNotificationToCloud(uid: string, item: Omit<AlertNotificationItem, 'id'>) {
  const docId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${uid}/notifications/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', docId), {
      userId: uid,
      ruleId: sanitizeId(item.ruleId),
      locationName: (item.locationName.trim() || 'Unknown Location').slice(0, 120),
      metric: (item.metric.trim() || 'aqi').slice(0, 40),
      observedValue: item.observedValue,
      threshold: item.threshold,
      severity: item.severity,
      message: (item.message.trim() || 'Threshold alert triggered.').slice(0, 400),
      read: item.read,
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function logMLExperimentToCloud(
  uid: string,
  payload: {
    modelType: 'anomaly_zscore' | 'temperature_ols' | 'aqi_correlation' | 'forecast_eval';
    modelVersion: string;
    locationName: string;
    summary: string;
  }
) {
  const docId = sanitizeId(`exp_${Date.now()}`);
  const path = `users/${uid}/ml_experiments/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'ml_experiments', docId), {
      userId: uid,
      modelType: payload.modelType,
      modelVersion: (payload.modelVersion.trim() || 'v1').slice(0, 40),
      locationName: (payload.locationName.trim() || 'Unknown Location').slice(0, 120),
      summary: (payload.summary.trim() || 'Experiment evaluation recorded.').slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function logReportToCloud(
  uid: string,
  payload: {
    reportType: 'weather' | 'air_quality' | 'comparison' | 'risk' | 'historical';
    format: 'csv' | 'json' | 'pdf_print';
    locationName: string;
    period: string;
  }
) {
  const docId = sanitizeId(`rep_${Date.now()}`);
  const path = `users/${uid}/generated_reports/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'generated_reports', docId), {
      userId: uid,
      reportType: payload.reportType,
      format: payload.format,
      locationName: (payload.locationName.trim() || 'Unknown Location').slice(0, 120),
      period: (payload.period.trim() || 'current').slice(0, 80),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSavedComparisons(uid: string): Promise<SavedComparisonItem[]> {
  const path = `users/${uid}/saved_comparisons`;
  try {
    const q = query(collection(db, 'users', uid, 'saved_comparisons'), orderBy('createdAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Comparison'),
        cityKeys: Array.isArray(data.cityKeys) ? data.cityKeys.map(String) : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveComparisonToCloud(
  uid: string,
  title: string,
  cityKeys: string[]
): Promise<string> {
  const docId = sanitizeId(`cmp_${Date.now()}`);
  const path = `users/${uid}/saved_comparisons/${docId}`;
  try {
    const validKeys = cityKeys.map((k) => k.slice(0, 120)).filter(Boolean).slice(0, 6);
    await setDoc(doc(db, 'users', uid, 'saved_comparisons', docId), {
      userId: uid,
      title: (title.trim() || 'City Comparison').slice(0, 120),
      cityKeys: validKeys,
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSavedComparison(uid: string, comparisonId: string) {
  const path = `users/${uid}/saved_comparisons/${comparisonId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'saved_comparisons', comparisonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCopilotThreads(uid: string): Promise<CopilotThreadSummary[]> {
  const path = `users/${uid}/copilot_threads`;
  try {
    const q = query(collection(db, 'users', uid, 'copilot_threads'), orderBy('updatedAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Copilot Session'),
        locationName: String(data.locationName || 'Unknown'),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCopilotThreadInCloud(
  uid: string,
  title: string,
  locationName: string
): Promise<string> {
  const docId = sanitizeId(`thread_${Date.now()}`);
  const path = `users/${uid}/copilot_threads/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'copilot_threads', docId), {
      userId: uid,
      title: (title.trim() || 'Copilot Session').slice(0, 140),
      locationName: (locationName.trim() || 'Unknown Location').slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function appendCopilotMessageInCloud(
  uid: string,
  threadId: string,
  payload: { role: 'user' | 'assistant'; content: string; sources?: string[] }
): Promise<string> {
  const msgId = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const safeThreadId = sanitizeId(threadId);
  const path = `users/${uid}/copilot_threads/${safeThreadId}/messages/${msgId}`;
  try {
    const safeSources = (payload.sources ?? []).slice(0, 10).map((s) => String(s).slice(0, 120));
    await setDoc(doc(db, 'users', uid, 'copilot_threads', safeThreadId, 'messages', msgId), {
      userId: uid,
      threadId: safeThreadId,
      role: payload.role,
      content: (payload.content.trim() || 'Empty message').slice(0, 8000),
      sources: safeSources,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid, 'copilot_threads', safeThreadId), {
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCopilotMessages(
  uid: string,
  threadId: string
): Promise<{ id: string; role: 'user' | 'assistant'; content: string; sources: string[] }[]> {
  const safeThreadId = sanitizeId(threadId);
  const path = `users/${uid}/copilot_threads/${safeThreadId}/messages`;
  try {
    const q = query(collection(db, 'users', uid, 'copilot_threads', safeThreadId, 'messages'), orderBy('createdAt', 'asc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role === 'user' ? 'user' : 'assistant',
        content: String(data.content || ''),
        sources: Array.isArray(data.sources) ? data.sources.map(String) : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudioRecordInCloud(
  uid: string,
  payload: {
    category:
      | 'decision'
      | 'svg_layer'
      | 'doc_analysis'
      | 'research'
      | 'transcript'
      | 'embedding_item'
      | 'music_track'
      | 'video_clip';
    title: string;
    locationName: string;
    summary: string;
    payloadJson: string;
  }
): Promise<string> {
  const docId = sanitizeId(`rec_${payload.category}_${Date.now()}`);
  const path = `users/${uid}/studio_records/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studio_records', docId), {
      userId: uid,
      category: payload.category,
      title: (payload.title.trim() || 'Studio Artifact').slice(0, 140),
      locationName: (payload.locationName.trim() || 'Unknown Location').slice(0, 120),
      summary: (payload.summary.trim() || payload.title.trim() || 'Saved studio artifact').slice(0, 4000),
      payloadJson: payload.payloadJson.slice(0, 65000),
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchStudioRecords(uid: string): Promise<
  {
    id: string;
    category:
      | 'decision'
      | 'svg_layer'
      | 'doc_analysis'
      | 'research'
      | 'transcript'
      | 'embedding_item'
      | 'music_track'
      | 'video_clip';
    title: string;
    locationName: string;
    summary: string;
    payloadJson: string;
    createdAt?: string;
  }[]
> {
  const path = `users/${uid}/studio_records`;
  try {
    const q = query(collection(db, 'users', uid, 'studio_records'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        category: data.category,
        title: String(data.title || ''),
        locationName: String(data.locationName || 'Unknown'),
        summary: String(data.summary || ''),
        payloadJson: String(data.payloadJson || '{}'),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteStudioRecordInCloud(uid: string, recordId: string) {
  const safeId = sanitizeId(recordId);
  const path = `users/${uid}/studio_records/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studio_records', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
