// Calls to the faculty portal API, which lives in the btc_rag backend
// (faculty.py there), next to the BitResearch chat API.
//
// Every call resolves to { ok, status, ...body } and never throws. A network
// failure comes back as { ok: false, status: 0, message }, so the pages handle
// one shape whatever went wrong.
import { API_BASE } from '../../config/api';

const NETWORK_ERROR = 'Network error. Please check your connection and try again.';
const FALLBACK_ERROR = 'That did not work. Please try again.';

async function call(path, { method = 'GET', body, token, editor } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (editor) headers['X-Editor-Key'] = editorKey();

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, message: NETWORK_ERROR };
  }

  const data = await res.json().catch(() => ({}));
  if (res.ok) return { ...data, ok: true, status: res.status };
  return {
    ok: false,
    status: res.status,
    code: data.code,
    message: data.message || FALLBACK_ERROR,
    field: data.field || '',
  };
}

// ---- Public: the directory ----

export const fetchDirectory = () => call('/api/faculty/directory');

// kind is 'headshots' or 'logos'; name is the file name a directory row gives.
export const imageUrl = (kind, name) =>
  `${API_BASE}/api/faculty/images/${kind}/${encodeURIComponent(name)}`;

// ---- Sign-in ----

// One password, shared by all faculty. The answer carries a session token.
export const signIn = (password) =>
  call('/api/faculty/sign-in', { method: 'POST', body: { password } });

export const signOut = (token) => call('/api/faculty/sign-out', { method: 'POST', token });

// ---- Signed-in: the Portal (course materials and speakers) ----

export const fetchMaterials = (token) => call('/api/faculty/materials', { token });

// The speakers: names, emails and details, no pictures. `mine` marks the ones
// added from this browser.
export const fetchSpeakers = (token) => call('/api/faculty/speakers', { token, editor: true });

// Faculty can add speakers, and edit and remove the ones they added. Each
// answer is the whole list as it now is (the add answer also has the new
// speaker's id). A refusal names the form field it is about in `field`.
// `speaker` holds the form's fields.
export const addSpeaker = (token, speaker) =>
  call('/api/faculty/speakers/add', { method: 'POST', body: { speaker }, token, editor: true });

export const editSpeaker = (token, id, speaker) =>
  call('/api/faculty/speakers/edit', { method: 'POST', body: { id, speaker }, token, editor: true });

export const removeSpeaker = (token, id) =>
  call('/api/faculty/speakers/remove', { method: 'POST', body: { id }, token, editor: true });

// Start a download of one materials file. A browser cannot send the session
// token when it follows a link, so the backend first hands out a link that
// works for two minutes, and the browser then follows that. The file arrives
// as an attachment, so the page stays where it is.
export async function downloadFile(token, path) {
  const res = await call('/api/faculty/materials/link', { method: 'POST', body: { path }, token });
  if (!res.ok) return res;
  const link = document.createElement('a');
  link.href = `${API_BASE}${res.url}`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return res;
}

// The session token is kept in localStorage so a signed-in person stays signed
// in across visits (the backend ends the session after 30 days). The API is on
// another site, so a cookie would be a third-party cookie, which browsers
// block. If storage is unavailable the sign-in simply lasts until the page is
// closed.
const TOKEN_KEY = 'bei.faculty.session.v1';

export function loadToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage blocked: nothing to persist
  }
}

// Faculty may change only the speakers they added. Everyone signs in with the
// one password, so the backend tells them apart by browser: this random key,
// made once and kept in localStorage (signing out keeps it), goes with every
// speaker request, and the backend marks the speakers added with it. If
// storage is blocked the key lasts until the page is closed.
const EDITOR_KEY = 'bei.faculty.editor.v1';
const EDITOR_KEY_FORM = /^[0-9a-f]{64}$/;
let keptInPage = '';

function editorKey() {
  let stored = '';
  try {
    stored = localStorage.getItem(EDITOR_KEY) || '';
  } catch {
    // storage blocked: the page keeps the key
  }
  if (EDITOR_KEY_FORM.test(stored)) {
    keptInPage = stored;
    return stored;
  }
  if (!keptInPage) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    keptInPage = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  try {
    localStorage.setItem(EDITOR_KEY, keptInPage);
  } catch {
    // storage blocked: the page keeps the key
  }
  return keptInPage;
}
