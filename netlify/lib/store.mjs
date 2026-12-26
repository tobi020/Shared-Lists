import { getStore } from '@netlify/blobs'

/** Kleiner Schlüssel-Wert-Speicher bei Netlify (JSON-Werte). */
export function openStore() {
  const s = getStore({ name: 'reminders', consistency: 'strong' })
  return {
    get: key => s.get(key, { type: 'json' }),
    set: (key, value) => s.setJSON(key, value),
    delete: key => s.delete(key),
    list: async prefix => (await s.list({ prefix })).blobs.map(b => b.key),
  }
}
