import type { ChatMessage } from "./protocol";

const DB_NAME = "asaron_db";
const DB_VERSION = 1;
const CONVERSATIONS_STORE = "conversations";
const MESSAGES_STORE = "messages";
const TRANSLATION_CACHE_STORE = "translation_cache";

export interface ConversationRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredMessageRecord extends ChatMessage {
  conversationId: string;
}

interface TranslationCacheRecord {
  key: string;
  translatedText: string;
  createdAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CONVERSATIONS_STORE)) {
        const convStore = db.createObjectStore(CONVERSATIONS_STORE, { keyPath: "id" });
        convStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(MESSAGES_STORE)) {
        const msgStore = db.createObjectStore(MESSAGES_STORE, { keyPath: "id" });
        msgStore.createIndex("conversationId", "conversationId", { unique: false });
      }
      if (!db.objectStoreNames.contains(TRANSLATION_CACHE_STORE)) {
        db.createObjectStore(TRANSLATION_CACHE_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = action(store);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
        req.onsuccess = () => resolve(req.result);
      })
  );
}

export async function listConversations(): Promise<ConversationRecord[]> {
  const all = await runTx<ConversationRecord[]>(CONVERSATIONS_STORE, "readonly", (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function upsertConversation(conv: ConversationRecord): Promise<void> {
  await runTx(CONVERSATIONS_STORE, "readwrite", (s) => s.put(conv));
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const msgs = await getConversationMessages(conversationId);
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([CONVERSATIONS_STORE, MESSAGES_STORE], "readwrite");
    tx.objectStore(CONVERSATIONS_STORE).delete(conversationId);
    const msgStore = tx.objectStore(MESSAGES_STORE);
    for (const msg of msgs) {
      msgStore.delete(msg.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to delete conversation"));
  });
}

export async function getConversationMessages(conversationId: string): Promise<ChatMessage[]> {
  const db = await openDatabase();
  const rows = await new Promise<StoredMessageRecord[]>((resolve, reject) => {
    const tx = db.transaction(MESSAGES_STORE, "readonly");
    const index = tx.objectStore(MESSAGES_STORE).index("conversationId");
    const req = index.getAll(IDBKeyRange.only(conversationId));
    req.onerror = () => reject(req.error ?? new Error("Failed to read messages"));
    req.onsuccess = () => resolve(req.result as StoredMessageRecord[]);
  });
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveConversationMessage(
  conversationId: string,
  message: ChatMessage
): Promise<void> {
  const record: StoredMessageRecord = { ...message, conversationId };
  await runTx(MESSAGES_STORE, "readwrite", (s) => s.put(record));
}

export async function getCachedTranslation(key: string): Promise<string | null> {
  const row = await runTx<TranslationCacheRecord | undefined>(
    TRANSLATION_CACHE_STORE,
    "readonly",
    (s) => s.get(key)
  );
  return row?.translatedText ?? null;
}

export async function setCachedTranslation(key: string, translatedText: string): Promise<void> {
  await runTx(TRANSLATION_CACHE_STORE, "readwrite", (s) =>
    s.put({ key, translatedText, createdAt: Date.now() })
  );
}
