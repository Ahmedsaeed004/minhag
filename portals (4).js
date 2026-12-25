/* منهاج — student and parent portals, exam taking */
(function () {
  'use strict';

  /* ------------------------------------------------------------ student */
  const STABS = [['courses', 'كورساتي', '📚'], ['exams', 'الامتحانات', '📝'], ['grades', 'درجاتي', '🎯']];

  function stNav(active) {
    return '<div class="tabs">' + STABS.map(t =>
      '<button data-act="go" data-href="#/student/' + t[0] + '" class="tab ' + (t[0] === active ? 'active' : '') + '">' + t[1] + '</button>').join('') + '</div>' +
      '<nav class="bottomnav">' + STABS.map(t =>
        '<button data-act="go" data-href="#/student/' + t[0] + '" class="' + (t[0] === active ? 'active' : '') + '"><span class="ico">' + t[2] + '</span>' + t[1] + '</button>').join('') + '</nav>';
  }

  async function studentData() {
    const [enr, exams, atts, pays] = await Promise.all([
      sb.from('enrollments').select('*, courses(*), groups(name,day_of_week,start_time)').eq('status', 'active'),
      sb.from('exams').select('*, courses(title)').eq('is_published', true).order('created_at', { ascending: false }),
      sb.from('attempts').select('*, exams(title, total_marks)').order('started_at', { ascending: false }),
      sb.from('payments').select('*').order('paid_at', { ascending: false })
    ]);
    [enr, exams, atts, pays].forEach(r => { if (r.error) throw r.error; });
    return { enrollments: enr.data || [], exams: exams.data || [], attempts: atts.data || [], payments: pays.data || [] };
  }

  async function viewStudentCourses(d) {
    if (!d.enrollments.length) {
      return '<div class="card"><div class="empty"><span class="ico">📚</span><b>مفيش كورسات مرتبطة بحسابك</b>' +
        '<p class="hint" style="margin:8px 0 12px">لو المدرس ضافك برقم موبايلك، اربط حسابك دلوقتي.</p>' +
        '<button class="btn btn-primary" data-act="claim-student">اربط حسابي</button></div></div>';
    }
    const detail = S.studentCourseId ? d.enrollments.find(e => e.course_id === S.studentCourseId) : null;
    if (detail) {
      const { data: lessons } = await sb.from('lessons').select('*').eq('course_id', detail.course_id).eq('is_published', true).order('position');
      const { data: exams } = await sb.from('exams').select('*').eq('course_id', detail.course_id).eq('is_published', true);
      return '<button class="btn btn-sm" data-act="student-back">→ رجوع للكورسات</button>' +
        '<div class="card" style="margin-top:10px"><h3>' + esc(detail.courses.title) + '</h3>' +
        '<p class="hint">' + esc(detail.courses.description || '') + '</p></div>' +
        '<div class="card"><div class="card-head"><h3>الدروس (' + num((lessons || []).length) + ')</h3></div>' +
        ((lessons || []).map(l => '<div class="list-row"><span class="avatar">▶</span><span class="grow"><b>' + esc(l.title) + '</b>' +
          '<small>' + (l.duration_minutes ? num(l.duration_minutes) + ' دقيقة' : '') + (l.is_free_preview ? ' · معاينة مجانية' : '') + '</small></span>' +
          (l.video_url ? '<a class="btn btn-sm" href="' + esc(l.video_url) + '" target="_blank" rel="noopener">فتح</a>' : '<span class="badge badge-soft">لسه</span>') + '</div>').join('') ||
          '<div class="empty">مفيش دروس لسه</div>') + '</div>' +
        '<div class="card"><div class="card-head"><h3>امتحانات الكورس</h3></div>' +
        ((exams || []).map(e => '<div class="list-row"><span class="grow"><b>' + esc(e.title) + '</b><small>' + num(e.total_marks) + ' درجة</small></span>' +
          '<button class="btn btn-sm btn-primary" data-act="start-exam" data-id="' + e.id + '">ابدأ</button></div>').join('') ||
          '<div class="empty">مفيش امتحانات منشورة</div>') + '</div>';
    }
    return d.enrollments.map(e => '<div class="card course-card" data-act="student-course" data-id="' + e.course_id + '" style="cursor:pointer">' +
      '<div class="card-head"><div class="grow"><h3>' + esc(e.courses.title) + '</h3>' +
      '<small class="hint">' + esc(e.courses.subject || '') + (e.groups ? ' · ' + esc(e.groups.name) : '') + '</small></div>' +
      '<span class="badge badge-ok">مشترك</span></div>' +
      '<p class="hint">' + esc(e.courses.description || '') + '</p></div>').join('');
  }

  function viewStudentExams(d) {
    if (!d.exams.length) return '<div class="card"><div class="empty"><span class="ico">📝</span>مفيش امتحانات متاحة دلوقتي</div></div>';
    const done = {};
    d.attempts.forEach(a => { if (a.status === 'submitted') done[a.exam_id] = a; });
    return d.exams.map(e => {
      const a = done[e.id];
      return '<div class="card"><div class="card-head"><div class="grow"><h3>' + esc(e.title) + '</h3>' +
        '<small class="hint">' + esc(e.courses ? e.courses.title : '') + (e.duration_minutes ? ' · ' + num(e.duration_minutes) + ' دقيقة' : '') + '</small></div>' +
        (a ? '<span class="badge badge-ok">' + num(a.score) + ' / ' + num(a.max_score) + '</span>' : '<span class="badge badge-warn">لسه</span>') + '</div>' +
        '<button class="btn ' + (a ? '' : 'btn-primary') + ' btn-block" data-act="start-exam" data-id="' + e.id + '">' + (a ? 'شوف النتيجة' : 'ابدأ الامتحان') + '</button></div>';
    }).join('');
  }

  function viewStudentGrades(d) {
    const subs = d.attempts.filter(a => a.status === 'submitted');
    if (!subs.length) return '<div class="card"><div class="empty"><span class="ico">🎯</span>لسه مفيش درجات</div></div>';
    return '<div class="card"><div class="card-head"><h3>درجاتي</h3></div><div class="table-wrap"><table><thead><tr><th>الامتحان</th><th>الدرجة</th><th>النسبة</th><th>التاريخ</th></tr></thead><tbody>' +
      subs.map(a => {
        const pct = Math.round((Number(a.score) / Math.max(1, Number(a.max_score))) * 100);
        return '<tr><td><b>' + esc(a.exams ? a.exams.title : '') + '</b></td><td class="num">' + num(a.score) + ' / ' + num(a.max_score) + '</td>' +
          '<td><span class="badge ' + (pct >= 50 ? 'badge-ok' : 'badge-bad') + '">' + pct + '%</span></td><td>' + dateAr(a.submitted_at) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-head"><h3>مدفوعاتي</h3></div>' +
      (d.payments.length ? d.payments.map(p => '<div class="list-row"><span class="grow"><b>' + money(p.amount) + '</b><small>' + dateAr(p.paid_at) + ' · ' + esc(methodAr(p.method)) + '</small></span></div>').join('')
        : '<div class="empty">مفيش مدفوعات مسجلة</div>') + '</div>';
  }

  Views.student = async function (params) {
    if (!S.profile) return shell({ body: '<div class="auth"><div class="card"><h3>سجّل دخول الأول</h3><a class="btn btn-primary" style="margin-top:12px" href="#/login">دخول</a></div></div>' });
    if (S.profile.role !== 'student') return shell({ body: '<div class="card" style="margin-top:20px"><h3>الحساب ده مش حساب طالب</h3><a class="btn btn-primary" style="margin-top:12px" href="' + homeFor(S.profile.role) + '">روح لبوابتك</a></div>' });
    const tab = params.tab || 'courses';
    const d = await studentData();
    S.cache.student = d;
    let body;
    if (tab === 'exams') body = viewStudentExams(d);
    else if (tab === 'grades') body = viewStudentGrades(d);
    else body = await viewStudentCourses(d);
    return shell({ body: '<div class="card" style="margin:12px 0"><div class="card-head" style="margin:0"><span class="avatar">🎓</span>' +
      '<div class="grow"><h2 style="font-size:17px">' + esc(S.profile.full_name) + '</h2><small class="hint">بوابة الطالب</small></div></div></div>' +
      body + stNav(tab) });
  };

  ACTS['student-course'] = function (el) { S.studentCourseId = el.dataset.id; render(); };
  ACTS['student-back'] = function () { S.studentCourseId = null; render(); };

  ACTS['claim-student'] = async function () {
    const { data, error } = await sb.rpc('claim_my_student_records');
    if (error) throw error;
    toast(data ? 'اتربط ' + data + ' سجل' : 'مفيش سجل بالرقم ده — كلم المدرس');
    render();
  };

  ACTS['start-exam'] = async function (el) {
    const examId = el.dataset.id;
    const { data, error } = await sb.rpc('start_attempt', { p_exam_id: examId });
    if (error) throw error;
    location.hash = '#/exam/' + (data || examId);
  };

  /* --------------------------------------------------------------- exam */
  Views.exam = async function (params) {
    if (!S.profile) return shell({ body: '<div class="card"><h3>سجّل دخول</h3></div>' });
    const id = params.id;
    const { data: attempt, error } = await sb.from('attempts').select('*, exams(id,title,duration_minutes,total_marks)').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!attempt) return shell({ body: '<div class="card"><h3>الامتحان مش موجود</h3><a class="btn" href="#/student/exams">رجوع</a></div>' });

    if (attempt.status === 'submitted') {
      const { data: ans } = await sb.from('answers').select('*, questions(body, correct_answer)').eq('attempt_id', id);
      const pct = Math.round((Number(attempt.score) / Math.max(1, Number(attempt.max_score))) * 100);
      return shell({ body: '<div class="card" style="margin-top:14px;text-align:center">' +
        '<div class="hint">' + esc(attempt.exams.title) + '</div>' +
        '<div style="font-size:40px;font-weight:800;margin:6px 0">' + num(attempt.score) + '<span style="font-size:20px;color:var(--muted)"> / ' + num(attempt.max_score) + '</span></div>' +
        '<span class="badge ' + (pct >= 50 ? 'badge-ok' : 'badge-bad') + '">' + pct + '%</span>' +
        '<a class="btn btn-block" style="margin-top:16px" href="#/student/grades">درجاتي</a></div>' +
        '<div class="card"><div class="card-head"><h3>إجاباتك</h3></div>' +
        (ans || []).map(a => '<div class="q"><b>' + esc(a.questions ? a.questions.body : '') + '</b>' +
          '<div class="hint">إجابتك: ' + esc(a.answer_text || '—') + '</div>' +
          (a.is_correct ? '<span class="badge badge-ok">صح</span>' : '<span class="badge badge-bad">غلط</span> <span class="hint">الصح: ' + esc(a.questions ? a.questions.correct_answer : '') + '</span>') +
          '</div>').join('') + '</div>' });
    }

    const { data: qs, error: qe } = await sb.from('exam_questions').select('*').eq('exam_id', attempt.exam_id).order('position');
    if (qe) throw qe;
    S.examAnswers = {};

    const qHtml = (qs || []).map((q, i) => {
      let control = '';
      if (q.type === 'short') {
        control = '<input class="input" data-act="exam-answer" data-q="' + q.id + '" placeholder="اكتب إجابتك">';
      } else {
        const opts = Array.isArray(q.options) ? q.options : [];
        control = opts.map(o => '<span class="opt" data-act="exam-pick" data-q="' + q.id + '" data-v="' + esc(o) + '">' + esc(o) + '</span>').join('');
      }
      return '<div class="q"><div class="hint">سؤال ' + (i + 1) + ' · ' + num(q.marks) + ' درجة</div><b>' + esc(q.body) + '</b>' + control + '</div>';
    }).join('');

    return shell({
      body: '<div class="card" style="margin-top:14px"><div class="card-head"><div class="grow"><h3>' + esc(attempt.exams.title) + '</h3>' +
        '<small class="hint">' + num((qs || []).length) + ' سؤال · ' + num(attempt.exams.duration_minutes || 0) + ' دقيقة</small></div>' +
        '<span class="badge badge-soft" id="timer">—</span></div></div>' +
        '<form data-act="exam-submit" data-attempt="' + attempt.id + '">' + qHtml +
        '<button class="btn btn-primary btn-block" type="submit">سلّم الامتحان</button></form>'
    });
  };

  ACTS['exam-pick'] = function (el) {
    S.examAnswers[el.dataset.q] = el.dataset.v;
    el.parentElement.querySelectorAll('.opt').forEach(o => o.classList.toggle('sel', o === el));
  };

  document.addEventListener('input', function (e) {
    const el = e.target.closest('[data-act="exam-answer"]');
    if (el && S.examAnswers) S.examAnswers[el.dataset.q] = el.value;
  });

  ACTS['exam-submit'] = async function (form) {
    const attemptId = form.dataset.attempt;
    const btn = form.querySelector('button[type=submit]');
    if (btn) { btn.disabled = true; btn.textContent = 'بيتصحح...'; }
    const { data, error } = await sb.rpc('submit_attempt', { p_attempt_id: attemptId, p_answers: S.examAnswers || {} });
    if (error) { if (btn) { btn.disabled = false; btn.textContent = 'سلّم الامتحان'; } throw error; }
    toast('تم التسليم — درجتك ' + data.score + ' / ' + data.max_score);
    await render();
  };

  /* --------------------------------------------------------------- parent */
  async function parentData() {
    const [kids, atts, pays, subs] = await Promise.all([
      sb.from('students').select('*, enrollments(*, courses(title))'),
      sb.from('attendance').select('*').order('session_date', { ascending: false }).limit(60),
      sb.from('payments').select('*').order('paid_at', { ascending: false }),
      sb.from('subscriptions').select('*').eq('status', 'active')
    ]);
    [kids, atts, pays, subs].forEach(r => { if (r.error) throw r.error; });
    const attempts = await sb.from('attempts').select('*, exams(title)').eq('status', 'submitted').order('submitted_at', { ascending: false });
    if (attempts.error) throw attempts.error;
    return { kids: kids.data || [], attendance: atts.data || [], payments: pays.data || [], subs: subs.data || [], attempts: attempts.data || [] };
  }

  Views.parent = async function () {
    if (!S.profile) return shell({ body: '<div class="auth"><div class="card"><h3>سجّل دخول الأول</h3><a class="btn btn-primary" style="margin-top:12px" href="#/login">دخول</a></div></div>' });
    if (S.profile.role !== 'parent') return shell({ body: '<div class="card" style="margin-top:20px"><h3>الحساب ده مش حساب ولي أمر</h3><a class="btn btn-primary" style="margin-top:12px" href="' + homeFor(S.profile.role) + '">روح لبوابتك</a></div>' });
    const d = await parentData();
    S.cache.parent = d;

    if (!d.kids.length) {
      return shell({ body: '<div class="card" style="margin-top:14px"><div class="empty"><span class="ico">👨‍👦</span>' +
        '<b>مفيش طالب مرتبط بحسابك</b><p class="hint" style="margin:8px 0 12px">اطلب من المدرس يسجل رقم موبايلك عند الطالب، وبعدين اضغط اربط.</p>' +
        '<button class="btn btn-primary" data-act="claim-parent">اربط ابني</button></div></div>' });
    }

    const kid = d.kids[0];
    const myAtt = d.attendance.filter(a => a.student_id === kid.id);
    const present = myAtt.filter(a => a.status === 'present' || a.status === 'late').length;
    const rate = myAtt.length ? Math.round((present / myAtt.length) * 100) : null;
    const myPay = d.payments.filter(p => p.student_id === kid.id);
    const myAtt2 = d.attempts.filter(a => a.student_id === kid.id);
    const sub = d.subs.find(s => s.student_id === kid.id);
    const paidNow = myPay.some(p => p.period === periodNow());
    const due = sub && !paidNow ? Number(sub.amount) : 0;
    const last5 = myAtt.slice(0, 5);

    return shell({
      body: '<div class="card" style="margin:12px 0"><div class="card-head" style="margin:0"><span class="avatar">👨‍👦</span>' +
        '<div class="grow"><h2 style="font-size:17px">' + esc(kid.full_name) + '</h2><small class="hint">' + esc(kid.grade || '') +
        ((kid.enrollments || []).length ? ' · ' + esc(kid.enrollments.map(e => e.courses ? e.courses.title : '').filter(Boolean).join('، ')) : '') + '</small></div></div></div>' +
        '<div class="stats">' +
        '<div class="stat"><div class="k">الحضور</div><div class="v">' + (rate == null ? '—' : rate + '%') + '</div></div>' +
        '<div class="stat"><div class="k">الامتحانات</div><div class="v num">' + num(myAtt2.length) + '</div></div>' +
        '<div class="stat ' + (due ? 'warn' : 'good') + '"><div class="k">' + (due ? 'متأخر' : 'شهر ' + periodAr(periodNow())) + '</div><div class="v">' + money(due) + '</div></div>' +
        '<div class="stat"><div class="k">مدفوع إجمالًا</div><div class="v">' + money(myPay.reduce((a, p) => a + Number(p.amount), 0)) + '</div></div>' +
        '</div>' +
        '<div class="card"><div class="card-head"><h3>آخر الحضور</h3></div>' +
        (last5.length ? last5.map(a => '<div class="list-row"><span class="grow"><b>' + dateAr(a.session_date) + '</b></span>' +
          '<span class="badge ' + (a.status === 'present' ? 'badge-ok' : a.status === 'absent' ? 'badge-bad' : 'badge-warn') + '">' +
          ({ present: 'حضر', absent: 'غاب', late: 'متأخر', excused: 'بعذر' }[a.status] || a.status) + '</span></div>').join('')
          : '<div class="empty">مفيش حضور مسجل</div>') + '</div>' +
        '<div class="card"><div class="card-head"><h3>نتائج الامتحانات</h3></div>' +
        (myAtt2.length ? myAtt2.map(a => {
          const pct = Math.round((Number(a.score) / Math.max(1, Number(a.max_score))) * 100);
          return '<div class="list-row"><span class="grow"><b>' + esc(a.exams ? a.exams.title : '') + '</b><small>' + dateAr(a.submitted_at) + '</small></span>' +
            '<span class="badge ' + (pct >= 50 ? 'badge-ok' : 'badge-bad') + '">' + num(a.score) + '/' + num(a.max_score) + '</span></div>';
        }).join('') : '<div class="empty">مفيش نتائج</div>') + '</div>' +
        '<div class="card"><div class="card-head"><h3>المدفوعات</h3></div>' +
        (myPay.length ? myPay.map(p => '<div class="list-row"><span class="grow"><b>' + money(p.amount) + '</b><small>' + dateAr(p.paid_at) + ' · ' + esc(methodAr(p.method)) + '</small></span>' +
          '<span class="badge badge-soft">' + esc(p.period || '') + '</span></div>').join('') : '<div class="empty">مفيش مدفوعات</div>') +
        (due ? '<div class="badge badge-bad" style="margin-top:10px">متأخر: ' + money(due) + '</div>' : '') + '</div>'
    });
  };

  ACTS['claim-parent'] = async function () {
    const { data, error } = await sb.rpc('claim_my_child_records');
    if (error) throw error;
    toast(data ? 'اتربط ' + data + ' طالب' : 'مفيش طالب بالرقم ده — كلم المدرس');
    render();
  };
})();
