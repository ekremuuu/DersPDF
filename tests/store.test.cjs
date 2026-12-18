// node --test tests/store.test.cjs (Node 24). No device or user files involved.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { code } = require('@babel/core').transformFileSync(require.resolve('../mobile/store.js'), {
  configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
});

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const sqlite = {
    execSync: sql => db.exec(sql),
    getFirstSync: (sql,...args) => db.prepare(sql).get(...args),
    getAllSync: (sql,...args) => db.prepare(sql).all(...args),
    runSync: (sql,...args) => ({lastInsertRowId:db.prepare(sql).run(...args).lastInsertRowid}),
    withTransactionSync(fn) {
      db.exec('BEGIN');
      try { fn(); db.exec('COMMIT'); }
      catch (err) { db.exec('ROLLBACK'); throw err; }
    },
  };
  const mocks = {
    'expo-sqlite': { openDatabaseSync: () => sqlite },
    'expo-file-system': { File: class { exists = true; delete() {} }, Paths: {} },
  };
  const store = {};
  new Function('require','exports',code)(name => mocks[name],store);
  store.importBook({name:'Practice.pdf'},'Matematik','TYT',true);
  return { store, id: store.dashboard().books[0].id, sqlite };
}

test('deleting a PDF releases review slots and removes only its local attachments', t => {
  const {store:s,id,sqlite} = fixture(t);
  s.addReviewTopic(id,1,'Test');
  s.addReviewTopic('legacy-missing',1,'Old');
  s.toggleBookmark(id,1);
  s.saveScratch(id,1,{strokes:[[1,2]]});
  s.addQuestion(id,1,.2,.3);
  const exam = s.createExam({name:'Exam',key:[],minutes:5,bookId:id});
  s.creditSession('Matematik','TYT',84000,id);
  s.deleteBook(id);
  assert.equal(s.activeReviewCount(),s.listReviews().length);
  assert.deepEqual(s.bookmarksFor(id),[]);
  assert.deepEqual(s.scratchPages(id),[]);
  assert.equal(s.getExam(exam).book_id,'');
  assert.equal(s.questionStats().open,0);
  assert.equal(sqlite.getFirstSync('SELECT SUM(end-start) AS ms FROM sessions').ms,84000);
});

test('midnight counts both active days without double counting duration', t => {
  const {store:s,sqlite} = fixture(t);
  const now = +new Date(2026,10,11,12);
  t.mock.method(Date,'now',()=>now);
  const midnight = +new Date(2026,10,11);
  sqlite.runSync('INSERT INTO sessions(subject,start,end) VALUES (?,?,?)','Fen',midnight-42000,midnight+42000);
  const recap = s.recapData(midnight-60000,now);
  assert.equal(recap.totalMs,84000);
  assert.equal(recap.activeDays,2);
  assert.equal(s.dashboard().streak,2);
  assert.equal(s.dashboard().totals[0].ms,42000);
});

test('completed one-off reviews cannot award points twice and late reminders use the stored time', t => {
  const {store:s,id,sqlite}=fixture(t);
  const once=s.addReviewTopic(id,1,'Fen');
  const before=s.duriPoints();
  s.completeReviewStep(once);
  s.completeReviewStep(once);
  assert.equal(s.duriPoints(),before+5);
  const late=s.addReviewTopic(id,2,'Matematik');
  sqlite.runSync('UPDATE reviews SET oneoff=0,base=0 WHERE id=?',late);
  const earliest=Date.now()+3600000;
  const due=s.completeReviewStep(late);
  assert.ok(due>=earliest);
  assert.equal(s.listReviews()[0].due,due);
});

test('failed Duri purchase rolls back the points charge', t => {
  const {store:s,sqlite}=fixture(t);
  s.awardPoints('test','test',100);
  sqlite.execSync("CREATE TRIGGER reject_item BEFORE INSERT ON duri_items BEGIN SELECT RAISE(ABORT,'full'); END");
  assert.throws(()=>s.buyDuriItem('cap','head',20),/full/);
  assert.equal(s.duriPoints(),100);
});

test('exam deletion removes the key page and custom subject names do not collide with object keys', t => {
  const {store:s,id}=fixture(t);
  const exam=s.createExam({name:'Deneme 4',minutes:5,key:[{s:'constructor',a:'A'}],bookId:id});
  s.setExamKeyPage(exam,4);
  s.saveExamAnswers(exam,{0:'A'});
  s.finishExam(exam);
  assert.equal(s.examSubjectStats()[0].correct,1);
  assert.equal(s.nextExamName(),'Deneme 5');
  s.deleteExam(exam);
  assert.equal(s.examKeyPage(exam),'');
});

test('idle recovery extends one session and satisfies a tagged goal', t => {
  const {store:s,id} = fixture(t);
  const now = +new Date(2026,10,11,12);
  t.mock.method(Date,'now',()=>now);
  s.setGoal('Matematik',3,'TYT');
  const row = s.startSession('Matematik','TYT',now-180000,id);
  s.checkpointAt(row.id,row.start);
  assert.equal(s.dashboard().reminders.length,1);
  assert.equal(s.dashboard().detailedTotals.length,0);
  s.extendSession(row.id,180000);
  const home = s.dashboard();
  assert.equal(home.reminders.length,0);
  assert.equal(home.detailedTotals[0].count,1);
  assert.equal(home.detailedTotals[0].ms,180000);
});

test('same names keep separate annotations, last use and questions', t => {
  const {store:s,id} = fixture(t);
  s.markBookUsed(id);
  s.saveInk(id,{pages:{1:[{type:'pen'}]}});
  s.importBook({name:'Practice.pdf'},'+','',false);
  const [a,b] = s.dashboard().books;
  assert.equal(a.id,id);
  assert.equal(b.used,0);
  assert.equal(s.readerState(b.id).ink,'{}');
  const q = s.addQuestion(id,2,.1,.4);
  s.addQuestion(b.id,2,.2,.4);
  s.solveQuestion(q,'bilgi');
  s.solveQuestion(q,'sure');
  assert.equal(s.openQuestions()[0].bookId,b.id);
  assert.equal(s.questionStats().solved[0].reason,'bilgi');
});

test('subject and tag overlap, unrelated work, shared + goal and rest day', t => {
  const {store:s} = fixture(t);
  t.mock.method(Date,'now',()=>+new Date(2026,10,11,12));
  s.setGoal('Matematik',60);
  s.setGoal('Matematik',30,'TYT');
  s.setGoal('+',10,'',[0,10,10,10,10,10,10]);
  assert.deepEqual(s.duriMemory().neglected,[]);
  s.creditSession('Genel','',120*60000);
  s.creditSession('Matematik','AYT',60*60000);
  s.creditSession('+','',10*60000);
  const d=s.dashboard();
  assert.equal(s.goalProgress(d.goals,[],0).minutes,60);
  assert.equal(s.goalProgress(d.goals,d.detailedTotals,d.todayDow).remainingMs,30*60000);
  assert.deepEqual(d.reminders.map(r=>r.tag),['TYT']);
  s.creditSession('Matematik','TYT',30*60000);
  const done=s.dashboard();
  assert.equal(s.goalProgress(done.goals,done.detailedTotals,done.todayDow).percent,100);
  assert.equal(done.reminders.length,0);
});

test('streak deduplicates days across batches and skips an exact midnight end', t => {
  const {store:s,sqlite} = fixture(t);
  t.mock.method(Date,'now',()=>+new Date(2026,10,11,12));
  const today=+new Date(2026,10,11);
  const add=(start,end)=>sqlite.runSync('INSERT INTO sessions(subject,start,end) VALUES (?,?,?)','Fen',start,end);
  for(let i=1;i<=110;i++) add(today-1000*i,today);
  add(+new Date(2026,10,9,11),+new Date(2026,10,9,12));
  add(+new Date(2026,10,7,11),+new Date(2026,10,7,12));
  assert.equal(s.dashboard().streak,2);
  add(today,today+1000);
  assert.equal(s.dashboard().streak,3);
});

test('moving a book keeps past sessions and saved exams intact', t => {
  const {store:s,id} = fixture(t);
  s.creditSession('Matematik','TYT',30000,id);
  s.moveBook(id,'Fen','AYT',true);
  const exam=s.createExam({name:'QA',bookId:id,minutes:5,key:[{s:'Fen',a:'A'},{s:'Fen',a:'C'},{s:'Fen',a:'B'}]});
  s.startExam(exam);
  s.saveExamAnswers(exam,{0:'A',1:'B'});
  assert.equal(s.runningExamForBook(id).id,exam);
  const result=s.finishExam(exam);
  assert.equal(result.net,0.75);
  assert.equal(result.blank,1);
  assert.equal(s.dashboard().recentSessions[0].subject,'Matematik');
  assert.equal(s.dashboard().books[0].subject,'Fen');
  assert.equal(s.getExam(exam).status,'done');
});

test('weekly target agrees with the seven daily targets for different rest days', t => {
  const {store:s} = fixture(t);
  s.setGoal('Fen',60,'',[0,60,0,0,0,0,0]);
  s.setGoal('Fen',30,'TYT',[0,0,30,0,0,0,0]);
  const {goals}=s.dashboard();
  const progress=s.goalProgress(goals,[{subject:'Fen',tag:'TYT',ms:60*60000}]);
  assert.equal(progress.minutes,90);
  assert.equal(progress.remainingMs,30*60000);
});

test('blank answers count as blank with or without an answer key, and old results are recomputed', t => {
  const {store:s,id} = fixture(t);
  const key = [{a:'A',s:'Matematik'},{a:'B',s:'matematik '},{a:'',s:'Matematik'},{a:'',s:'Matematik'},{a:'D',s:'Matematik'}];
  // 1: doğru, 2: yanlış, 3: boş (anahtarsız), 4: işaretli ama anahtarsız, 5: boş (anahtarlı)
  const answers = {0:'A',1:'C',3:'E'};
  const r = s.scoreExam(key, answers);
  assert.equal(r.correct, 1);
  assert.equal(r.wrong, 1);
  assert.equal(r.blank, 2);
  assert.equal(r.unscored, 1);
  assert.equal(r.subjects.length, 1);
  assert.equal(r.net, 0.75);
  // Eski sonuç (boşları eksik sayan) kayıtlı cevaplardan yeniden hesaplanır.
  const examId = s.createExam({name:'Deneme 1',minutes:0,key,bookId:id});
  s.saveExamAnswers(examId, answers);
  s.startExam(examId);
  s.finishExam(examId);
  assert.equal(s.getExam(examId).result.blank, 2);
  assert.equal(s.nextExamName(), 'Deneme 2');
});
