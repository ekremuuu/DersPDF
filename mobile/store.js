import { openDatabaseSync } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';

const db = openDatabaseSync('derspdf.db');
db.execSync(`
  CREATE TABLE IF NOT EXISTS books (id TEXT PRIMARY KEY, name TEXT, subject TEXT, tag TEXT, counts INTEGER, page INTEGER DEFAULT 1, ink TEXT DEFAULT '{}', used INTEGER, categorized INTEGER DEFAULT 1);
  CREATE TABLE IF NOT EXISTS goals (subject TEXT PRIMARY KEY, minutes INTEGER);
  CREATE TABLE IF NOT EXISTS plan_goals (id TEXT PRIMARY KEY, subject TEXT, tag TEXT DEFAULT '', minutes INTEGER, days TEXT DEFAULT '', reminder_enabled INTEGER DEFAULT 1, reminder_time TEXT DEFAULT '19:00');
  CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY, subject TEXT, tag TEXT, start INTEGER, end INTEGER);
  CREATE TABLE IF NOT EXISTS prefs (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, kind TEXT, message TEXT, created INTEGER);
  CREATE TABLE IF NOT EXISTS signatures (id TEXT PRIMARY KEY, data TEXT, created INTEGER);
  CREATE TABLE IF NOT EXISTS questions (id TEXT PRIMARY KEY, book_id TEXT, page INTEGER, nx REAL, ny REAL, created INTEGER, solved INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS duri_events (id INTEGER PRIMARY KEY, kind TEXT, data TEXT, at INTEGER);
  CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, book_id TEXT, page INTEGER, title TEXT, base INTEGER, step INTEGER DEFAULT 0, due INTEGER, done INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS scratch (book_id TEXT, page INTEGER, data TEXT, updated INTEGER, PRIMARY KEY (book_id, page));
  CREATE TABLE IF NOT EXISTS duri_ledger (id INTEGER PRIMARY KEY, ref TEXT UNIQUE, kind TEXT, amount INTEGER, at INTEGER);
  CREATE TABLE IF NOT EXISTS duri_items (id TEXT PRIMARY KEY, slot TEXT, equipped INTEGER DEFAULT 0, bought INTEGER);
  CREATE TABLE IF NOT EXISTS exam_papers (id TEXT PRIMARY KEY, name TEXT, subject TEXT, minutes INTEGER, key TEXT, answers TEXT, status TEXT DEFAULT 'draft', started INTEGER, finished INTEGER, spent INTEGER DEFAULT 0, result TEXT, created INTEGER);
`);

function ensureColumn(table, col, def) {
  const cols = db.getAllSync(`PRAGMA table_info(${table})`);
  if (!cols.some(c => c.name === col)) {
    db.execSync(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
}

ensureColumn('books', 'categorized', 'INTEGER DEFAULT 1');
ensureColumn('sessions', 'book_id', "TEXT DEFAULT ''");
ensureColumn('questions', 'solved_at', 'INTEGER DEFAULT 0');
ensureColumn('questions', 'reason', "TEXT DEFAULT ''");
ensureColumn('questions', 'zoom', 'REAL');
ensureColumn('exam_papers', 'book_id', "TEXT DEFAULT ''");
ensureColumn('books', 'rotations', "TEXT DEFAULT '{}'");
ensureColumn('books', 'cover_uri', "TEXT DEFAULT ''");
ensureColumn('books', 'cover_style', "TEXT DEFAULT 'pdf'");
ensureColumn('books', 'cover_page', 'INTEGER DEFAULT 1');
// Kayıt türü: 'book' (PDF kitap) ya da 'notebook' (uygulama içi defter).
ensureColumn('books', 'kind', "TEXT DEFAULT 'book'");
ensureColumn('plan_goals', 'days', "TEXT DEFAULT ''");
ensureColumn('plan_goals', 'reminder_enabled', 'INTEGER DEFAULT 1');
ensureColumn('plan_goals', 'reminder_time', "TEXT DEFAULT '19:00'");

// Dizinler sütunlar eklendikten sonra kurulur (eski veritabanlarında book_id sonradan eklenir).
db.execSync(`
  CREATE INDEX IF NOT EXISTS idx_sessions_end ON sessions ("end", start);
  CREATE INDEX IF NOT EXISTS idx_sessions_recent ON sessions (start DESC) WHERE end>start;
  CREATE INDEX IF NOT EXISTS idx_sessions_subject_end ON sessions (subject,end) WHERE end>start;
  CREATE INDEX IF NOT EXISTS idx_sessions_book ON sessions (book_id);
  CREATE INDEX IF NOT EXISTS idx_questions_book ON questions (book_id, solved);
  CREATE INDEX IF NOT EXISTS idx_reviews_due ON reviews (done, due);
  CREATE INDEX IF NOT EXISTS idx_duri_events_at ON duri_events (at);
  CREATE INDEX IF NOT EXISTS idx_exams_book ON exam_papers (book_id, status);
`);

const existingPlans = db.getFirstSync('SELECT COUNT(*) AS n FROM plan_goals')?.n || 0;
if (!existingPlans) {
  const legacy = db.getAllSync('SELECT subject, minutes FROM goals');
  for (const row of legacy) {
    db.runSync('INSERT OR REPLACE INTO plan_goals (id,subject,tag,minutes,days,reminder_enabled,reminder_time) VALUES (?,?,?,?,?,?,?)', row.subject + '::', row.subject, '', row.minutes, '', 1, '19:00');
  }
}

const DEFAULT_SETTINGS = {
  theme: 'light', idleMinutes: 5, responseSeconds: 10, idleCheckEnabled: true, pencilQuickToggle: true,
  readerTimerPinned: false, readerAlarmMinutes: 0, readerAlarmAutoPause: true
};

function getPref(key, fallback) {
  const row = db.getFirstSync('SELECT value FROM prefs WHERE key=?', key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return row.value; }
}

function setPref(key, value) {
  db.runSync('INSERT OR REPLACE INTO prefs (key,value) VALUES (?,?)', key, JSON.stringify(value));
}

const DEFAULT_SUBJECTS = ['Matematik', 'Türkçe'];
const DEFAULT_TAGS = [];

function rememberCategories(subject, tag) {
  for (const [key, name, defaults] of [['subjects', subject, DEFAULT_SUBJECTS], ['tags', tag, DEFAULT_TAGS]]) {
    if (!name || name === '+') continue;
    const names = getPref(key, defaults);
    if (!names.includes(name)) setPref(key, [...names, name]);
  }
}

export function createCategory(kind, name) {
  const clean = name.trim();
  if (!clean || clean === '+' || clean === 'Tümü' || (kind === 'tag' && clean.toLocaleLowerCase('tr') === 'genel')) {
    throw Error('Geçerli bir kategori adı gir.');
  }
  if (kind === 'subject') rememberCategories(clean, '');
  else if (kind === 'tag') rememberCategories('', clean);
}

export function deleteCategory(kind, name) {
  if (!name || name === '+' || kind === 'subject' && DEFAULT_SUBJECTS.includes(name)) return;
  db.withTransactionSync(() => {
    if (kind === 'subject') {
      setPref('subjects', getPref('subjects', DEFAULT_SUBJECTS).filter(v => v !== name));
      setPref('planSubjects', getPref('planSubjects', DEFAULT_SUBJECTS).filter(v => v !== name));
      db.runSync("UPDATE books SET subject='+', tag='' WHERE subject=?", name);
      db.runSync('DELETE FROM plan_goals WHERE subject=?', name);
      db.runSync('DELETE FROM goals WHERE subject=?', name);
    } else if (kind === 'tag') {
      setPref('tags', getPref('tags', DEFAULT_TAGS).filter(v => v !== name));
      db.runSync("UPDATE books SET tag='' WHERE tag=?", name);
      db.runSync('DELETE FROM plan_goals WHERE tag=?', name);
    }
  });
}

export function parseDays(daysStr, baseMinutes) {
  if (!daysStr) return [baseMinutes, baseMinutes, baseMinutes, baseMinutes, baseMinutes, baseMinutes, baseMinutes];
  try {
    const arr = JSON.parse(daysStr);
    if (Array.isArray(arr) && arr.length === 7) return arr.map(v => Math.max(0, Number(v) || 0));
  } catch {}
  return [baseMinutes, baseMinutes, baseMinutes, baseMinutes, baseMinutes, baseMinutes, baseMinutes];
}

export function targetForDay(goalRow, jsDay) {
  const arr = parseDays(goalRow.days, goalRow.minutes);
  return arr[jsDay] ?? goalRow.minutes;
}

export function weeklyTargetForGoal(goalRow) {
  const arr = parseDays(goalRow.days, goalRow.minutes);
  return arr.reduce((sum, m) => sum + m, 0);
}

export function goalWork(goal, totals) {
  return totals.reduce((sum, row) => row.subject === goal.subject && (!goal.tag || row.tag === goal.tag)
    ? sum + row.ms : sum, 0);
}

// A subject-wide goal includes its tags. Extra time in one subject cannot
// complete another subject's goal, and overlapping targets count only once.
export function goalProgress(goals, totals, day) {
  const groups = new Map();
  for (const goal of goals) {
    const minutes = day == null ? weeklyTargetForGoal(goal) : targetForDay(goal, day);
    if (!minutes) continue;
    const left = Math.max(0, minutes * 60000 - goalWork(goal, totals));
    const group = groups.get(goal.subject) || { all: 0, tags: 0, allLeft: 0, tagsLeft: 0 };
    if (day == null) {
      const days = parseDays(goal.days, goal.minutes);
      if (goal.tag) {
        group.tagDays ??= Array(7).fill(0);
        days.forEach((value, i) => { group.tagDays[i] += value; });
      } else {
        group.allDays = days;
        group.worked = goalWork(goal, totals);
      }
    }
    if (goal.tag) {
      group.tags += minutes;
      group.tagsLeft += left;
    } else {
      group.all = minutes;
      group.allLeft = left;
    }
    groups.set(goal.subject, group);
  }
  let minutes = 0, remainingMs = 0;
  for (const g of groups.values()) {
    // A Monday subject target and a Tuesday tag target don't overlap.
    const target = g.allDays && g.tagDays
      ? g.allDays.reduce((sum, value, i) => sum + Math.max(value, g.tagDays[i]), 0)
      : Math.max(g.all, g.tags);
    minutes += target;
    remainingMs += Math.max(g.allDays ? target * 60000 - g.worked : g.allLeft, g.tagsLeft);
  }
  const percent = minutes ? Math.floor((minutes * 60000 - remainingMs) * 100 / (minutes * 60000)) : 0;
  return { minutes, remainingMs, percent };
}

function weekStartMs(now = Date.now()) {
  const d = new Date(now);
  const diff = (d.getDay() + 6) % 7; // Monday = 0
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - diff);
  return +d;
}

function computeStreak(now = Date.now()) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  let streak = 0, dayEnd = now;
  let cursorEnd = Number.MAX_SAFE_INTEGER, cursorStart = Number.MAX_SAFE_INTEGER;
  function previousDay() {
    dayEnd = +day;
    day.setDate(day.getDate() - 1);
  }
  // Walk backwards until a whole day is missing. End times are exclusive.
  for (;;) {
    // Seek through idx_sessions_end instead of rescanning every previous page.
    // Identical intervals cover the same days, so ties can be skipped at a page boundary.
    const rows = db.getAllSync(`SELECT start, end FROM sessions WHERE end > start AND start < ?
      AND (end,start) < (?,?) ORDER BY end DESC, start DESC LIMIT 100`, now, cursorEnd, cursorStart);
    for (const row of rows) {
      if (!streak && row.end <= +day) previousDay();
      if (row.end <= +day) return streak;
      while (row.start < dayEnd) {
        streak++;
        previousDay();
      }
    }
    if (rows.length < 100) return streak;
    const last = rows[rows.length-1];
    cursorEnd = last.end;
    cursorStart = last.start;
  }
}

export const fileFor = id => new File(Paths.document, id + '.pdf');

// Paylaşımdan önce dosyanın gerçekten var ve dolu olduğunu doğrular. iOS'ta eksik dosya
// ham "You don't have access to the provided file" hatası üretir; bunun yerine açık bir mesaj verilir.
export function assertShareable(file) {
  if (!file.exists || !file.size) {
    throw new Error('Paylaşılacak PDF dosyası bulunamadı. Kitabı kitaplıktan kaldırıp yeniden eklemeyi dene.');
  }
  return file;
}

export function restoreBookFile(id, uri) {
  const destination = fileFor(id);
  if (destination.exists) return;
  try {
    new File(uri).copySync(destination);
    if (!destination.exists || !destination.size) throw Error('PDF dosyası kopyalanamadı.');
  } catch (error) {
    try { if (destination.exists) destination.delete(); } catch {}
    throw error;
  }
}

export function importBook(asset, subject, tag, counts, categorized = true, kind = 'book') {
  const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  restoreBookFile(id, asset.uri);
  try {
    db.withTransactionSync(() => {
      rememberCategories(subject, tag);
      db.runSync(
        'INSERT INTO books (id,name,subject,tag,counts,used,categorized,kind) VALUES (?,?,?,?,?,?,?,?)',
        id, asset.name, subject, tag, +counts, 0, +categorized, kind === 'notebook' ? 'notebook' : 'book'
      );
    });
  } catch (e) {
    try { fileFor(id).delete(); } catch {}
    throw e;
  }
  return id;
}

// Galeriden seçilen fotoğrafı uygulamanın belgeler klasörüne kopyalar; kalıcı kapak dosyasının uri'sini döner.
export function saveCoverPhoto(bookId, pickedUri) {
  const ext = (/\.(png|webp|heic|jpe?g)$/i.exec(pickedUri || '')?.[1] || 'jpg').toLowerCase();
  const destination = new File(Paths.document, 'cover-' + bookId + '-' + Date.now().toString(36) + '.' + ext);
  try {
    new File(pickedUri).copySync(destination);
    if (!destination.exists || !destination.size) throw Error('Kapak fotoğrafı kopyalanamadı.');
  } catch (error) {
    try { if (destination.exists) destination.delete(); } catch {}
    throw error;
  }
  return destination.uri;
}

export function moveBook(id, subject, tag, counts, categorized = true) {
  // Retain all past study sessions under their original category; update only future sessions via book metadata.
  db.withTransactionSync(() => {
    rememberCategories(subject, tag);
    db.runSync(
      'UPDATE books SET subject=?, tag=?, counts=?, categorized=? WHERE id=?',
      subject, tag, +counts, +categorized, id
    );
  });
}

export function saveBookCover(id, coverUri, coverPage = 1, coverStyle = 'pdf') {
  const prev = db.getFirstSync('SELECT cover_uri FROM books WHERE id=?', id);
  db.runSync(
    'UPDATE books SET cover_uri=?, cover_page=?, cover_style=? WHERE id=?',
    coverUri || '', Math.max(1, Number(coverPage) || 1), coverStyle || 'pdf', id
  );
  if (prev?.cover_uri && prev.cover_uri !== coverUri && String(prev.cover_uri).startsWith('file://')) {
    try { new File(prev.cover_uri).delete(); } catch {}
  }
}

export function saveBookCoverStyle(id, coverStyle = 'pdf') {
  db.runSync('UPDATE books SET cover_style=? WHERE id=?', coverStyle || 'pdf', id);
}

export function renameBook(id, nextName) {
  const clean = (nextName || '').trim();
  if (!clean) return;
  db.runSync('UPDATE books SET name=? WHERE id=?', clean, id);
}

// Takıldığım sorular: çizimlerden ayrı tutulur, PDF dışa aktarımına girmez.
// nx/ny: sayfa görünüm kutusuna göre 0–1 arası konum.
export function addQuestion(bookId, page, nx, ny, zoom = null) {
  const id = 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  db.runSync('INSERT INTO questions (id,book_id,page,nx,ny,created,solved,zoom) VALUES (?,?,?,?,?,?,0,?)', id, bookId, page, nx, ny, Date.now(), typeof zoom === 'number' ? zoom : null);
  return id;
}

export function openQuestions(bookId = null) {
  const scope = bookId ? 'AND q.book_id=?' : '';
  const args = bookId ? [bookId] : [];
  return db.getAllSync(
    `SELECT q.id, q.book_id AS bookId, q.page, q.nx, q.ny, q.zoom, q.created, b.name, b.subject, COALESCE(b.tag,'') AS tag, b.counts
     FROM questions q JOIN books b ON b.id = q.book_id
     WHERE q.solved=0 ${scope} ORDER BY b.name COLLATE NOCASE, q.page, q.created`, ...args
  );
}

// Takılma nedenleri (isteğe bağlı). Duri haftalık yorumunda ve özet kartlarında kullanılır.
export const QUESTION_REASONS = [
  { id: 'hesap', label: 'Hesap hatası' },
  { id: 'bilgi', label: 'Bilgi eksiği' },
  { id: 'sure', label: 'Süre yetmedi' },
  { id: 'dikkat', label: 'Dikkatsizlik' },
];

export function solveQuestion(id, reason = '') {
  const wasOpen = db.getFirstSync('SELECT solved FROM questions WHERE id=?', id)?.solved === 0;
  if (!wasOpen) return;
  awardPoints('q:' + id, 'question', 10);
  db.runSync('UPDATE questions SET solved=1, solved_at=?, reason=? WHERE id=?', Date.now(), reason || '', id);
  logDuriEvent('question_solved', { reason: reason || '' });
}

// Çözülen sorulardaki nedenlerin dağılımı (sinceMs'den beri).
export function questionStats(sinceMs = 0) {
  const solved = db.getAllSync("SELECT COALESCE(reason,'') AS reason, COUNT(*) AS n FROM questions WHERE solved=1 AND solved_at>=? GROUP BY COALESCE(reason,'')", sinceMs);
  const open = db.getFirstSync('SELECT COUNT(*) AS n FROM questions WHERE solved=0')?.n || 0;
  return { solved, open, solvedTotal: solved.reduce((a, r) => a + r.n, 0) };
}

// Duri'nin hafızası: küçük bir olay günlüğü. Kural tabanlı cümle seçimi bunu okur.
export function logDuriEvent(kind, data = {}) {
  try {
    db.runSync('INSERT INTO duri_events (kind,data,at) VALUES (?,?,?)', kind, JSON.stringify(data), Date.now());
    db.runSync('DELETE FROM duri_events WHERE at<?', Date.now() - 400 * 86400000);
  } catch {}
}

export function duriMemory() {
  const now = Date.now();
  const day = 86400000;
  const last = db.getFirstSync('SELECT MAX(end) AS t FROM sessions WHERE end>start')?.t || 0;
  const weekAgo = now - 7 * day;
  const week = db.getAllSync('SELECT subject, SUM(end-start) AS ms FROM sessions WHERE end>? GROUP BY subject ORDER BY ms DESC', weekAgo);
  const neglected = db.getAllSync(`SELECT DISTINCT g.subject FROM plan_goals g
    WHERE g.subject<>'+' AND g.minutes>0 AND (SELECT MAX(s.end) FROM sessions s
      WHERE s.subject=g.subject AND s.end>s.start)<=? ORDER BY g.subject`, now - 3 * day).map(r => r.subject);
  const reasons = questionStats(weekAgo);
  const topReason = reasons.solved.filter(r => r.reason).sort((a, b) => b.n - a.n)[0] || null;
  const topBook = db.getFirstSync(
    "SELECT b.name AS name, SUM(s.end-s.start) AS ms FROM sessions s JOIN books b ON b.id=s.book_id WHERE s.end>? AND s.book_id<>'' GROUP BY s.book_id ORDER BY ms DESC LIMIT 1", weekAgo);
  return {
    daysSinceStudy: last ? Math.floor((now - last) / day) : null,
    neglected,
    openQuestions: reasons.open,
    solvedThisWeek: reasons.solvedTotal,
    topReason: topReason ? topReason.reason : null,
    weekSubjects: week,
    topBook: topBook?.name || null,
  };
}

export function deleteBook(id) {
  const row = db.getFirstSync('SELECT cover_uri FROM books WHERE id=?', id);
  const reviews = db.getAllSync('SELECT id FROM reviews WHERE book_id=?', id);
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM questions WHERE book_id=?', id);
    db.runSync('DELETE FROM reviews WHERE book_id=?', id);
    db.runSync('DELETE FROM scratch WHERE book_id=?', id);
    db.runSync('DELETE FROM prefs WHERE key=?', 'bm:' + id);
    db.runSync("UPDATE exam_papers SET book_id='' WHERE book_id=?", id);
    db.runSync('DELETE FROM books WHERE id=?', id);
  });
  try { fileFor(id).delete(); } catch {}
  if (row?.cover_uri && String(row.cover_uri).startsWith('file://')) {
    try { new File(row.cover_uri).delete(); } catch {}
  }
  return reviews.map(r => r.id);
}

export function bookAnnotationsState(id) {
  return db.getFirstSync('SELECT page,ink,COALESCE(rotations,\'{}\') AS rotations FROM books WHERE id=?', id) || { page: 1, ink: '{}', rotations: '{}' };
}

export function dashboard() {
  const now = Date.now();
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  const wStart = weekStartMs(now);
  const todayDow = new Date(now).getDay();

  const books = db.getAllSync("SELECT id,name,subject,tag,counts,page,used,rowid AS addedOrder,COALESCE(categorized,1) AS categorized,COALESCE(kind,'book') AS kind,COALESCE(cover_uri,'') AS cover_uri,COALESCE(cover_style,'pdf') AS cover_style,COALESCE(cover_page,1) AS cover_page FROM books ORDER BY used DESC, rowid DESC");
  const goals = db.getAllSync('SELECT subject,tag,minutes,COALESCE(days,\'\') AS days,COALESCE(reminder_enabled,1) AS reminder_enabled,COALESCE(reminder_time,\'19:00\') AS reminder_time FROM plan_goals ORDER BY subject, tag');
  const totals = db.getAllSync(
    'SELECT subject,SUM(MIN(end,?)-MAX(start,?)) AS ms FROM sessions WHERE end>start AND end>? AND start<? GROUP BY subject',
    now, +midnight, +midnight, now
  );
  const detailedTotals = db.getAllSync(
    'SELECT subject,COALESCE(tag,\'\') AS tag,SUM(MIN(end,?)-MAX(start,?)) AS ms,COUNT(*) AS count FROM sessions WHERE end>start AND end>? AND start<? GROUP BY subject,COALESCE(tag,\'\') ORDER BY ms DESC',
    now, +midnight, +midnight, now
  );
  const weeklyTotals = db.getAllSync(
    'SELECT subject,COALESCE(tag,\'\') AS tag,SUM(MIN(end,?)-MAX(start,?)) AS ms FROM sessions WHERE end>start AND end>? AND start<? GROUP BY subject,COALESCE(tag,\'\')',
    now, wStart, wStart, now
  );
  const recentSessions = db.getAllSync(
    'SELECT id,subject,COALESCE(tag,\'\') AS tag,start,end FROM sessions WHERE end>start ORDER BY start DESC LIMIT 8'
  );
  const subjects = getPref('subjects', DEFAULT_SUBJECTS);
  const tags = [...new Set([...getPref('tags', DEFAULT_TAGS), ...books.map(b => b.tag), ...goals.map(g => g.tag)])].filter(Boolean);
  const onboarded = getPref('onboarded', false) === true;
  const settings = { ...DEFAULT_SETTINGS, ...getPref('settings', DEFAULT_SETTINGS) };
  const feedbackItems = db.getAllSync('SELECT id,kind,message,created FROM feedback ORDER BY created DESC LIMIT 10');

  const nowTime = `${String(new Date(now).getHours()).padStart(2, '0')}:${String(new Date(now).getMinutes()).padStart(2, '0')}`;
  const reminders = [];
  for (const g of goals) {
    if (!g.reminder_enabled) continue;
    const todayTarget = targetForDay(g, todayDow);
    if (todayTarget <= 0) continue;
    const workedMs = goalWork(g, detailedTotals);
    const remainingMin = Math.max(0, todayTarget - Math.floor(workedMs / 60000));
    if (remainingMin > 0) {
      reminders.push({
        subject: g.subject,
        tag: g.tag || '',
        remainingMin,
        targetMin: todayTarget,
        time: g.reminder_time || '19:00',
        due: nowTime >= (g.reminder_time || '19:00')
      });
    }
  }

  return {
    books,
    goals,
    totals,
    detailedTotals,
    weeklyTotals,
    recentSessions,
    subjects,
    planSubjects: getPref('planSubjects', null),
    studyProfile: getPref('studyProfile', null),
    tags,
    onboarded,
    settings,
    reminders,
    duriBreak: getPref('duriBreak', null),
    streak: computeStreak(now),
    dayStart: +midnight,
    todayDow,
    feedbackItems
  };
}

// Son çalışılan kitap yalnızca PDF gerçekten açıldığında güncellenir (bkz. markBookUsed).
export function markBookUsed(id) {
  db.runSync('UPDATE books SET used=? WHERE id=?', Date.now(), id);
}

export function readerState(id) {
  return db.getFirstSync('SELECT page,ink,COALESCE(rotations,\'{}\') AS rotations FROM books WHERE id=?', id);
}

export const savePage = (id, page) => db.runSync('UPDATE books SET page=? WHERE id=?', page, id);
export const saveInk = (id, ink) => db.runSync('UPDATE books SET ink=? WHERE id=?', JSON.stringify(ink), id);
export const saveInkRaw = (id, json) => db.runSync('UPDATE books SET ink=? WHERE id=?', json, id);
export const saveRotations = (id, rotations) => db.runSync('UPDATE books SET rotations=? WHERE id=?', JSON.stringify(rotations), id);

export function setGoal(subject, minutes, tag = '', days = null, reminderEnabled = true, reminderTime = '19:00') {
  const cleanTag = (tag || '').trim();
  rememberCategories(subject, cleanTag);
  const daysStr = Array.isArray(days) && days.length === 7 ? JSON.stringify(days.map(v => Math.max(0, Number(v) || 0))) : '';
  db.runSync(
    'INSERT OR REPLACE INTO plan_goals (id,subject,tag,minutes,days,reminder_enabled,reminder_time) VALUES (?,?,?,?,?,?,?)',
    `${subject}::${cleanTag}`, subject, cleanTag, minutes, daysStr, +reminderEnabled, reminderTime || '19:00'
  );
  if (!cleanTag) db.runSync('INSERT OR REPLACE INTO goals VALUES (?,?)', subject, minutes);
}

export function removeGoal(subject, tag = '') {
  const cleanTag = (tag || '').trim();
  db.runSync('DELETE FROM plan_goals WHERE id=?', `${subject}::${cleanTag}`);
  if (!cleanTag) db.runSync('DELETE FROM goals WHERE subject=?', subject);
}

export function resetTestSetup() {
  db.withTransactionSync(() => {
    setPref('onboarded', false);
    setPref('studyProfile', null);
    setPref('planSubjects', []);
  });
}

export function saveSetup({ subjects, customSubjects, plans, profile, pendingTags=[] }) {
  db.withTransactionSync(() => {
    const selected = [...new Set(subjects.map(v => v.trim()).filter(Boolean))];
    setPref('planSubjects', selected);
    if (profile) setPref('studyProfile', profile);
    for (const tag of pendingTags) rememberCategories('', tag);
    for (const subject of customSubjects) rememberCategories(subject, '');
    for (const subject of selected) {
      rememberCategories(subject, '');
      db.runSync('DELETE FROM plan_goals WHERE subject=?', subject);
      db.runSync('DELETE FROM goals WHERE subject=?', subject);
    }
    for (const p of plans) {
      if (p.subject && (p.minutes > 0 || (Array.isArray(p.days) && p.days.some(d => d > 0)))) {
        setGoal(p.subject.trim(), p.minutes || 0, p.tag || '', p.days || null, p.reminder_enabled !== false, p.reminder_time || '19:00');
      }
    }
    setPref('onboarded', true);
  });
}

// Kitabın yer imleri (sayfa numaraları) kitap başına tutulur.
export function bookmarksFor(bookId) {
  const list = getPref('bm:' + bookId, []);
  return Array.isArray(list) ? list : [];
}
export function toggleBookmark(bookId, page) {
  const current = bookmarksFor(bookId);
  const next = current.includes(page) ? current.filter(p => p !== page) : [...current, page].sort((a, b) => a - b);
  setPref('bm:' + bookId, next);
  return next;
}

export function saveSettings(next) {
  const curr = { ...DEFAULT_SETTINGS, ...getPref('settings', DEFAULT_SETTINGS) };
  setPref('settings', { ...curr, ...next });
}

export const saveDuriBreak = value => setPref('duriBreak', value);

export function storeReviewDue(now) {
  const last = getPref('storeReviewRequestedAt', 0);
  if (now - last < 125 * 86400000) return false;
  const days = db.getAllSync(`SELECT DISTINCT date(end / 1000, 'unixepoch', 'localtime') AS day
    FROM sessions WHERE end > ? AND end <= ? AND end-start >= 300000 LIMIT 3`, last, now);
  return days.length === 3;
}
export const markStoreReviewRequested = now => setPref('storeReviewRequestedAt', now);

export function saveFeedback(kind, message) {
  const clean = (message || '').trim();
  if (!clean) return;
  db.runSync('INSERT INTO feedback (kind,message,created) VALUES (?,?,?)', kind || 'Öneri', clean, Date.now());
}

export function startSession(subject, tag, startOverride = null, bookId = '') {
  const start = startOverride || Date.now();
  const row = db.runSync('INSERT INTO sessions (subject,tag,start,end,book_id) VALUES (?,?,?,?,?)', subject, tag, start, Date.now(), bookId || '');
  return { id: row.lastInsertRowId, start };
}

export const checkpoint = id => db.runSync('UPDATE sessions SET end=? WHERE id=?', Date.now(), id);
export const checkpointAt = (id, endMs) => db.runSync('UPDATE sessions SET end=? WHERE id=?', endMs, id);
export const cancelSession = id => db.runSync('DELETE FROM sessions WHERE id=?', id);

// Hareketsizlikle kapanan oturum satırını, geri eklenen süre kadar uzatır (yeni satır açmaz).
export function extendSession(id, durationMs) {
  db.runSync('UPDATE sessions SET end=end+? WHERE id=?', Math.max(0, durationMs), id);
}

export function creditSession(subject, tag, durationMs, bookId = '') {
  const end = Date.now();
  const start = Math.max(0, end - Math.max(0, durationMs));
  db.runSync('INSERT INTO sessions (subject,tag,start,end,book_id) VALUES (?,?,?,?,?)', subject, tag || '', start, end, bookId || '');
}

export function listSignatures() {
  return db.getAllSync('SELECT id, data, created FROM signatures ORDER BY created DESC');
}

export function saveSignature(strokes) {
  const id = 'sig-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  const json = JSON.stringify(strokes);
  db.runSync('INSERT INTO signatures (id,data,created) VALUES (?,?,?)', id, json, Date.now());
  return { id, data: json, created: Date.now() };
}

export function deleteSignature(id) {
  db.runSync('DELETE FROM signatures WHERE id=?', id);
}

// ---- Akıllı tekrar: 1, 3, 7, 14 gün sonra hatırlatma ----
export const REVIEW_STEPS_DAYS = [1, 3, 7, 14];
const DAY_MS = 86400000;

ensureColumn('reviews', 'oneoff', 'INTEGER DEFAULT 0');

// Kullanıcının seçtiği gün tek seferlik hatırlatmadır; sonraki adımlar (1, 3, 7, 14) eklenmez.
export function addReviewTopic(bookId, page, title, firstInDays = REVIEW_STEPS_DAYS[0]) {
  const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const base = Date.now();
  db.runSync('INSERT INTO reviews (id,book_id,page,title,base,step,due,done,oneoff) VALUES (?,?,?,?,?,0,?,0,1)',
    id, bookId, page, title || '', base, base + firstInDays * DAY_MS);
  logDuriEvent('review_planned', { page });
  return id;
}

export function listReviews() {
  return db.getAllSync(
    `SELECT r.id, r.book_id AS bookId, r.page, r.title, r.step, r.due, COALESCE(r.oneoff,0) AS oneoff, b.name, b.subject, COALESCE(b.tag,'') AS tag, b.counts
     FROM reviews r JOIN books b ON b.id=r.book_id WHERE r.done=0 ORDER BY r.due`);
}

export function activeReviewCount() {
  return db.getFirstSync('SELECT COUNT(*) AS n FROM reviews r JOIN books b ON b.id=r.book_id WHERE r.done=0')?.n || 0;
}

// Tekrar yapıldı: bir sonraki aralığa geç. Son adımdan sonra konu tamamlanır.
export function completeReviewStep(id) {
  const row = db.getFirstSync('SELECT base, step, COALESCE(oneoff,0) AS oneoff FROM reviews WHERE id=? AND done=0', id);
  if (!row) return null;
  const next = row.step + 1;
  awardPoints('review:' + id + ':' + next, 'review', 5);
  if (row.oneoff || next >= REVIEW_STEPS_DAYS.length) {
    db.runSync('UPDATE reviews SET step=?, done=1 WHERE id=?', next, id);
    return null;
  }
  const due = Math.max(row.base + REVIEW_STEPS_DAYS[next] * DAY_MS, Date.now() + 3600000);
  db.runSync('UPDATE reviews SET step=?, due=? WHERE id=?', next, due, id);
  return due;
}

export const removeReview = id => db.runSync('DELETE FROM reviews WHERE id=?', id);

// ---- Karalama alanı: kitap ve sayfaya bağlı ----
export function getScratch(bookId, page) {
  const row = db.getFirstSync('SELECT data FROM scratch WHERE book_id=? AND page=?', bookId, page);
  if (!row) return null;
  try { return JSON.parse(row.data); } catch { return null; }
}

export function saveScratch(bookId, page, data) {
  if (!data || !data.strokes || !data.strokes.length) {
    db.runSync('DELETE FROM scratch WHERE book_id=? AND page=?', bookId, page);
    return;
  }
  db.runSync('INSERT OR REPLACE INTO scratch (book_id,page,data,updated) VALUES (?,?,?,?)', bookId, page, JSON.stringify(data), Date.now());
}

export const scratchPages = bookId =>
  db.getAllSync('SELECT page FROM scratch WHERE book_id=? ORDER BY page', bookId).map(r => r.page);

// ---- Deneme sınavı ----
// key: [{a:'A', s:'Matematik'}, ...] her soru için doğru cevap ve ders.
// minutes=0: süresiz (kronometre). bookId: denemenin bağlı olduğu PDF.
export function createExam({ name, minutes, key, bookId = '' }) {
  const id = 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  db.runSync("INSERT INTO exam_papers (id,name,subject,minutes,key,answers,status,created,book_id) VALUES (?,?,?,?,?,?,'draft',?,?)",
    id, name, '', minutes, JSON.stringify(key), JSON.stringify({}), Date.now(), bookId);
  return id;
}

function parseExam(row) {
  if (!row) return null;
  const parse = (v, d) => { try { return JSON.parse(v); } catch { return d; } };
  const key = parse(row.key, []), answers = parse(row.answers, {});
  let result = parse(row.result, null);
  if (row.status === 'done' && result && Array.isArray(key) && key.length) result = scoreExam(key, answers);
  return { ...row, key, answers, result };
}

export const runningExamForBook = bookId =>
  parseExam(db.getFirstSync("SELECT * FROM exam_papers WHERE book_id=? AND status='running' ORDER BY started DESC", bookId));
export const listExams = () => db.getAllSync('SELECT * FROM exam_papers ORDER BY created DESC').map(parseExam);
export const getExam = id => parseExam(db.getFirstSync('SELECT * FROM exam_papers WHERE id=?', id));
export function deleteExam(id) {
  db.withTransactionSync(()=>{
    db.runSync('DELETE FROM exam_papers WHERE id=?', id);
    db.runSync('DELETE FROM prefs WHERE key=?', 'examKeyPage:' + id);
  });
}

// Cevap anahtarının PDF'teki sayfası (ops.): kontrol sırasında okuyucu oraya gider.
export const examKeyPage = id => getPref('examKeyPage:' + id, '');
export const setExamKeyPage = (id, page) => setPref('examKeyPage:' + id, page || '');

export function startExam(id) {
  db.runSync("UPDATE exam_papers SET status='running', started=? WHERE id=?", Date.now(), id);
}

export function saveExamKey(id, key) {
  db.runSync('UPDATE exam_papers SET key=? WHERE id=?', JSON.stringify(key), id);
}

export function saveExamAnswers(id, answers) {
  db.runSync('UPDATE exam_papers SET answers=? WHERE id=?', JSON.stringify(answers), id);
}

// Puan: 4 yanlış 1 doğruyu götürür (YKS/LGS biçimi). Ders bazında döker.
// Ders anahtarı: büyük-küçük harf ve baş/son boşluk farkını yok sayar ("matematik" = "Matematik ").
export const subjectKey = s => (s || 'Genel').trim().toLocaleLowerCase('tr');

// Sıradaki otomatik deneme adı: "Deneme N" içindeki en büyük N + 1.
export function nextExamName() {
  let max = 0;
  for (const e of db.getAllSync('SELECT name FROM exam_papers')) {
    const m = /^Deneme (\d+)$/.exec((e.name || '').trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return 'Deneme ' + (max + 1);
}

export function scoreExam(key, answers) {
  const bySubject = Object.create(null);
  let correct = 0, wrong = 0, blank = 0, unscored = 0;
  key.forEach((k, i) => {
    const subject = (k.s || 'Genel').trim();
    const id = subjectKey(subject);
    const row = bySubject[id] || (bySubject[id] = { subject, correct: 0, wrong: 0, blank: 0 });
    const given = answers[i];
    // Boş bırakılan soru, anahtarı girilmiş olsun ya da olmasın boştur.
    if (!given) { blank++; row.blank++; return; }
    // İşaretlenmiş ama anahtarı girilmemiş soru doğru/yanlış sayılamaz.
    if (!k.a) { unscored++; return; }
    if (given === k.a) { correct++; row.correct++; }
    else { wrong++; row.wrong++; }
  });
  return { correct, wrong, blank, unscored, net: Math.round((correct - wrong / 4) * 100) / 100, subjects: Object.values(bySubject) };
}

export function finishExam(id) {
  const exam = getExam(id);
  if (!exam) return null;
  const spent = exam.started ? Math.max(0, Date.now() - exam.started) : 0;
  const result = scoreExam(exam.key, exam.answers);
  db.runSync("UPDATE exam_papers SET status='done', finished=?, spent=?, result=? WHERE id=?", Date.now(), spent, JSON.stringify(result), id);
  logDuriEvent('exam_done', { net: result.net });
  awardPoints('exam:' + id, 'exam', 15);
  return result;
}

// Bitmiş denemelerin ders bazlı toplamı.
export function examSubjectStats() {
  const totals = Object.create(null);
  for (const e of listExams()) {
    if (e.status !== 'done' || !e.result) continue;
    for (const r of e.result.subjects) {
      const id = subjectKey(r.subject);
      const t = totals[id] || (totals[id] = { subject: r.subject.trim(), correct: 0, wrong: 0, blank: 0, exams: 0 });
      t.correct += r.correct; t.wrong += r.wrong; t.blank += r.blank; t.exams += 1;
    }
  }
  return Object.values(totals);
}

// ---- Aylık ve yıllık özet ----
export function recapData(sinceMs, untilMs = Date.now()) {
  const sessions = db.getAllSync('SELECT subject, book_id AS bookId, start, end FROM sessions WHERE end>? AND start<?', sinceMs, untilMs);
  let total = 0;
  const bySubject = Object.create(null), byBook = Object.create(null), byHour = new Array(24).fill(0), days = new Set();
  for (const s of sessions) {
    const a = Math.max(s.start, sinceMs), b = Math.min(s.end, untilMs);
    const ms = Math.max(0, b - a);
    if (!ms) continue;
    total += ms;
    bySubject[s.subject] = (bySubject[s.subject] || 0) + ms;
    if (s.bookId) byBook[s.bookId] = (byBook[s.bookId] || 0) + ms;
    // Saat dağılımını oturum boyunca saatlik dilimlere böl
    let t = a;
    while (t < b) {
      days.add(new Date(t).toDateString());
      const next = Math.min(b, new Date(new Date(t).setMinutes(60, 0, 0)).getTime() || b);
      byHour[new Date(t).getHours()] += next - t;
      t = next > t ? next : b;
    }
  }
  const topSubject = Object.entries(bySubject).sort((x, y) => y[1] - x[1])[0] || null;
  const topBookId = Object.entries(byBook).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
  const topBook = topBookId ? db.getFirstSync('SELECT name FROM books WHERE id=?', topBookId)?.name || null : null;
  const bestHour = byHour.some(v => v > 0) ? byHour.indexOf(Math.max(...byHour)) : null;
  const solved = db.getFirstSync('SELECT COUNT(*) AS n FROM questions WHERE solved=1 AND solved_at>=? AND solved_at<?', sinceMs, untilMs)?.n || 0;
  return { totalMs: total, activeDays: days.size, topSubject: topSubject ? { name: topSubject[0], ms: topSubject[1] } : null, topBook, bestHour, solved };
}

// ---- Duri puanı ve odası ----
// Çalışılan her dakika 1 puan (oturumlardan türetilir); olay puanları kalıcı deftere yazılır (aynı olay iki kez sayılmaz).
export function awardPoints(ref, kind, amount) {
  db.runSync('INSERT OR IGNORE INTO duri_ledger (ref,kind,amount,at) VALUES (?,?,?,?)', ref, kind, amount, Date.now());
}

export function duriPoints() {
  const studyMs = db.getFirstSync('SELECT COALESCE(SUM(MAX(0,end-start)),0) AS ms FROM sessions')?.ms || 0;
  const ledger = db.getFirstSync('SELECT COALESCE(SUM(amount),0) AS n FROM duri_ledger')?.n || 0;
  return Math.max(0, Math.floor(studyMs / 60000) + ledger);
}

export const duriItems = () => db.getAllSync('SELECT id, slot, equipped FROM duri_items');

export function buyDuriItem(id, slot, price) {
  if (db.getFirstSync('SELECT id FROM duri_items WHERE id=?', id)) return false;
  if (duriPoints() < price) return false;
  db.withTransactionSync(()=>{
    awardPoints('buy:' + id, 'buy', -price);
    db.runSync('INSERT INTO duri_items (id,slot,equipped,bought) VALUES (?,?,0,?)', id, slot, Date.now());
  });
  return true;
}

export function equipDuriItem(id, slot, on) {
  db.runSync(`UPDATE duri_items SET equipped=CASE WHEN id=? THEN ? ELSE 0 END
    WHERE slot=? AND (id=? OR (?=1 AND equipped=1))`, id, on?1:0, slot, id, on?1:0);
}
