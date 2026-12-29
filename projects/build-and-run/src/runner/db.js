export async function library(method, ...args) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("mini-project-hub-v1", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("projects", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "projects",
        method === "getAll" ? "readonly" : "readwrite",
      );
      const req = tx.objectStore("projects")[method](...args);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
