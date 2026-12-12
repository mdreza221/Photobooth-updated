export type PhotoWindow = { x: number; y: number; width: number; height: number };
export type BoothTemplate = { image: string; name: string; width?: number; windows: PhotoWindow[] };

export function validateTemplate(template: BoothTemplate) {
  if (!template || typeof template.name !== "string" || !/^data:image\/(png|jpeg);base64,/.test(template.image) || template.windows?.length !== 3) throw new Error("Please upload a PNG or JPG template with three photo openings.");
  for (const frame of template.windows) {
    if (![frame.x, frame.y, frame.width, frame.height].every(Number.isFinite) || frame.x < 0 || frame.y < 0 || frame.width <= 0 || frame.height <= 0 || frame.x + frame.width > 600.01 || frame.y + frame.height > 1800.01) throw new Error("Keep all three photo openings within the template.");
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ponds-booth-templates", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("templates");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Could not open saved templates on this device."));
  });
}

export async function loadBoothTemplate(): Promise<BoothTemplate | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("templates").objectStore("templates").get("active");
      request.onsuccess = () => {
        try { if (request.result) validateTemplate(request.result); resolve(request.result || null); }
        catch (error) { reject(error); }
      };
      request.onerror = () => reject(new Error("Could not load the saved template."));
    });
  } finally { db.close(); }
}

export async function saveBoothTemplate(template: BoothTemplate | null): Promise<void> {
  if (template) validateTemplate(template);
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("templates", "readwrite");
      const store = transaction.objectStore("templates");
      if (template) store.put(template, "active"); else store.delete("active");
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(new Error("Could not save this template. Check available storage and try again."));
    });
  } finally { db.close(); }
}
