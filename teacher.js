/* منهاج — teacher portal */
(function () {
  'use strict';

  const TABS = [
    ['overview', 'نظرة عامة', '📊'],
    ['courses', 'الكورسات', '📚'],
    ['students', 'الطلاب', '👥'],
    ['groups', 'المجموعات', '🗓'],
    ['attendance', 'الحضور', '✅'],
    ['exams', 'الامتحانات', '📝'],
    ['payments', 'المدفوعات', '💳'],
    ['reports', 'التقارير', '📈'],
    ['page', 'صفحتي', '🌐']
  ];

  function nav(active) {
    return '<nav class="side-nav">' + TABS.map(t =>
      '<button data-act="go" data-href="#/teacher/' + t[0] + '" class="' + (t[0] === active ? 'active' : '') + '">' + t[2] + ' ' + t[1] + '</button>'
    ).join('') + '</nav>' +
      '<div class="tabs">' + TABS.map(t =>
        '<button data-act="go" data-href="#/teacher/' + t[0] + '" class="tab ' + (t[0] === active ? 'active' : '') + '">' + t[1] + '</button>'
      ).join('') + '</div>';
  }

  async function need(teacherId) {
    const [courses, students, groups, exams, payments, subs, accounts] = await Promise.all([
      sb.from('courses').select('*, lessons(count)').eq('teacher_id', S.profile.id).order('created_at', { ascending: false }),
      sb.from('students').select('*, enrollments(id, course_id, group_id, status, courses(title))').order('full_name'),
      sb.from('groups').select('*, courses(title), enrollments(count)').order('created_at'),
      sb.from('exams').select('*, courses(title), questions(count), attempts(count)').order('created_at', { ascending: false }),
      sb.from('payments').select('*, students(full_name)').order('paid_at', { ascending: false }).limit(60),
      sb.from('subscriptions').select('*, students(full_name)').eq('status', 'active'),
      sb.from('teacher_payment_accounts').select('*').maybeSingle()
    ]);
    [courses, students, groups, exams, payments, subs].forEach(r => { if (r.error) throw r.error; });
    return {
      courses: courses.data || [], students: students.data || [], groups: groups.data || [],
      exams: exams.data || [], payments: payments.data || [], subs: subs.data || [], accounts: accounts.data || null
    };
  }

  function outstanding(subscriptions, payments) {
    const per = periodNow();
    const paid = new Set(payments.filter(p => p.period === per && p.status === 'approved').map(p => p.student_id));
    const rows = subscriptions.filter(s => !paid.has(s.student_id));
    const total = rows.reduce((a, s) => a + Number(s.amount || 0), 0);
    return { rows, total };
  }

  /* ------------------------------------------------------------ overview */
  function viewOverview(d, t) {
    const per = periodNow();
    const monthPay = d.payments.filter(p => p.period === per && p.status === 'approved');
    const revenue = monthPay.reduce((a, p) => a + Number(p.amount), 0);
    const out = outstanding(d.subs, d.payments);
    const today = new Date().getDay();
    const todayGroups = d.groups.filter(g => Number(g.day_of_week) === today && g.is_active);
    const recent = d.payments.slice(0, 4);

    return '<div class="stats">' +
      '<div class="stat"><div class="k">الطلاب</div><div class="v num">' + num(d.students.length) + '</div></div>' +
      '<div class="stat"><div class="k">الكورسات</div><div class="v num">' + num(d.courses.length) + '</div></div>' +
      '<div class="stat good"><div class="k">محصّل الشهر</div><div class="v">' + money(revenue) + '</div></div>' +
      '<div class="stat ' + (out.total ? 'warn' : '') + '"><div class="k">متأخرات</div><div class="v">' + money(out.total) + '</div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:12px"><div class="card-head"><h3>مجموعات النهاردة (' + dayName(today) + ')</h3></div>' +
      (todayGroups.length ? todayGroups.map(g =>
        '<div class="list-row"><span class="avatar">🗓</span><span class="grow"><b>' + esc(g.name) + '</b><small>' +
        esc(g.courses ? g.courses.title : 'بدون كورس') + (g.start_time ? ' · ' + esc(String(g.start_time).slice(0, 5)) : '') + '</small></span>' +
        '<span class="badge badge-soft">' + num(g.enrollments ? g.enrollments[0].count : 0) + ' طالب</span></div>').join('')
        : '<div class="empty"><span class="ico">☕</span>مفيش مجموعات النهاردة</div>') +
      '</div>' +
      '<div class="card"><div class="card-head"><h3>آخر المدفوعات</h3><span class="spacer"></span><button class="btn btn-sm" data-act="t-pay-new">تسجيل دفعة</button></div>' +
      (recent.length ? recent.map(p =>
        '<div class="list-row"><span class="avatar">💳</span><span class="grow"><b>' + esc(p.students ? p.students.full_name : '') + '</b><small>' +
        dateAr(p.paid_at) + ' · ' + esc(methodAr(p.method)) + '</small></span><b class="num">' + money(p.amount) + '</b></div>').join('')
        : '<div class="empty">لسه مفيش مدفوعات</div>') +
      '</div>' +
      '<div class="card"><div class="card-head"><h3>محتاج متابعة</h3></div>' +
      (out.rows.length ? out.rows.slice(0, 5).map(s =>
        '<div class="list-row"><span class="avatar">!</span><span class="grow"><b>' + esc(s.students ? s.students.full_name : '') + '</b><small>اشتراك ' + esc(s.plan) + '</small></span><b class="num" style="color:var(--danger)">' + money(s.amount) + '</b></div>').join('')
        : '<div class="empty"><span class="ico">🎉</span>كل الاشتراكات مدفوعة الشهر ده</div>') +
      '</div>';
  }

  /* ------------------------------------------------------------- courses */
  function viewCourses(d) {
    const rows = d.courses.map(c => {
      const n = c.lessons && c.lessons[0] ? c.lessons[0].count : 0;
      return '<div class="card"><div class="card-head"><div class="grow"><h3>' + esc(c.title) + '</h3>' +
        '<small class="hint">' + esc(c.subject || '') + (c.grade ? ' · ' + esc(c.grade) : '') + '</small></div>' +
        (c.is_published ? '<span class="badge badge-ok">منشور</span>' : '<span class="badge badge-warn">مسودة</span>') + '</div>' +
        '<div class="list-row" style="padding-top:0"><span class="grow"><small>' + num(n) + ' درس · ' + money(c.price) + '</small></span>' +
        '<button class="btn btn-sm" data-act="t-lessons" data-id="' + c.id + '">الدروس</button>' +
        '<button class="btn btn-sm" data-act="t-course-edit" data-id="' + c.id + '">تعديل</button>' +
        '<button class="btn btn-sm btn-danger" data-act="t-course-del" data-id="' + c.id + '">حذف</button></div></div>';
    }).join('');
    return '<div class="card-head"><h3>الكورسات</h3><span class="spacer"></span><button class="btn btn-primary btn-sm" data-act="t-course-new">+ كورس جديد</button></div>' +
      (rows || '<div class="card"><div class="empty"><span class="ico">📚</span>ابدأ بأول كورس</div></div>');
  }

  /* ------------------------------------------------------------ students */
  function viewStudents(d) {
    const rows = d.students.map(s => {
      const crs = (s.enrollments || []).filter(e => e.status === 'active').map(e => e.courses ? e.courses.title : '').filter(Boolean);
      return '<tr><td><b>' + esc(s.full_name) + '</b><div class="hint">' + esc(s.phone || '') + '</div></td>' +
        '<td>' + esc(s.grade || '—') + '</td>' +
        '<td>' + (crs.length ? esc(crs.join('، ')) : '<span class="hint">مش مشترك</span>') + '</td>' +
        '<td>' + (s.parent_id ? '<span class="badge badge-ok">مربوط</span>' : '<span class="badge badge-warn">' + esc(s.parent_phone || 'مش متسجل') + '</span>') + '</td>' +
        '<td><button class="btn btn-sm" data-act="t-student-edit" data-id="' + s.id + '">تعديل</button> ' +
        '<button class="btn btn-sm btn-danger" data-act="t-student-del" data-id="' + s.id + '">حذف</button></td></tr>';
    }).join('');
    return '<div class="card"><div class="card-head"><h3>الطلاب (' + num(d.students.length) + ')</h3><span class="spacer"></span>' +
      '<button class="btn btn-primary btn-sm" data-act="t-student-new">+ طالب</button></div>' +
      (d.students.length ? '<div class="table-wrap"><table><thead><tr><th>الاسم</th><th>الصف</th><th>الكورسات</th><th>ولي الأمر</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty"><span class="ico">👥</span>ضيف أول طالب</div>') + '</div>';
  }

  /* -------------------------------------------------------------- groups */
  function viewGroups(d) {
    const rows = d.groups.map(g => '<div class="card"><div class="card-head"><div class="grow"><h3>' + esc(g.name) + '</h3>' +
      '<small class="hint">' + dayName(g.day_of_week) + (g.start_time ? ' · ' + esc(String(g.start_time).slice(0, 5)) : '') +
      (g.courses ? ' · ' + esc(g.courses.title) : '') + '</small></div>' +
      '<span class="badge badge-soft">' + num(g.enrollments ? g.enrollments[0].count : 0) + ' / ' + num(g.capacity || 0) + '</span></div>' +
      '<div class="list-row" style="padding:0;border:0"><span class="grow hint">' + esc(g.location || '') + '</span>' +
      '<button class="btn btn-sm" data-act="t-att-open" data-id="' + g.id + '">تحضير</button>' +
      '<button class="btn btn-sm btn-danger" data-act="t-group-del" data-id="' + g.id + '">حذف</button></div></div>').join('');
    return '<div class="card-head"><h3>المجموعات</h3><span class="spacer"></span><button class="btn btn-primary btn-sm" data-act="t-group-new">+ مجموعة</button></div>' +
      (rows || '<div class="card"><div class="empty"><span class="ico">🗓</span>مفيش مجموعات لسه</div></div>');
  }

  /* ---------------------------------------------------------- attendance */
  async function viewAttendance(d, t) {
    const st = S.att || (S.att = { groupId: d.groups[0] ? d.groups[0].id : '', date: todayISO(), marks: {} });
    if (!st.groupId && d.groups[0]) st.groupId = d.groups[0].id;
    const group = d.groups.find(g => g.id === st.groupId);
    const members = d.students.filter(s => (s.enrollments || []).some(e => e.group_id === st.groupId && e.status === 'active'));

    let existing = {};
    if (st.groupId) {
      const { data } = await sb.from('attendance').select('student_id,status').eq('group_id', st.groupId).eq('session_date', st.date);
      (data || []).forEach(r => { existing[r.student_id] = r.status; });
    }
    const marks = {};
    members.forEach(m => { marks[m.id] = st.marks[m.id] || existing[m.id] || ''; });
    st.marks = marks;

    const opts = d.groups.map(g => '<option value="' + g.id + '"' + (g.id === st.groupId ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('');
    const list = members.map(m => {
      const cur = marks[m.id];
      const b = (s, label) => '<button type="button" data-act="t-att-set" data-id="' + m.id + '" data-s="' + s + '" class="' + (cur === s ? 'on' : '') + '">' + label + '</button>';
      return '<div class="list-row"><span class="grow"><b>' + esc(m.full_name) + '</b><small>' + esc(m.phone || '') + '</small></span>' +
        '<span class="att-btns">' + b('present', 'حضر') + b('absent', 'غاب') + b('late', 'متأخر') + b('excused', 'بعذر') + '</span></div>';
    }).join('');

    return '<div class="card"><div class="card-head"><h3>تحضير</h3></div>' +
      '<div class="row"><div class="field"><label>المجموعة</label><select class="input" data-act="t-att-group">' + (opts || '<option>مفيش مجموعات</option>') + '</select></div>' +
      '<div class="field"><label>التاريخ</label><input class="input" type="date" value="' + st.date + '" data-act="t-att-date"></div></div>' +
      (group ? '<p class="hint">' + esc(group.name) + ' · ' + num(members.length) + ' طالب</p>' : '') +
      '</div>' +
      '<div class="card">' + (members.length ? list + '<button class="btn btn-primary btn-block" style="margin-top:12px" data-act="t-att-save">حفظ التحضير</button>'
        : '<div class="empty"><span class="ico">🗓</span>اختار مجموعة فيها طلاب</div>') + '</div>';
  }

  /* --------------------------------------------------------------- exams */
  function viewExams(d) {
    const rows = d.exams.map(e => {
      const qs = e.questions && e.questions[0] ? e.questions[0].count : 0;
      const at = e.attempts && e.attempts[0] ? e.attempts[0].count : 0;
      return '<div class="card"><div class="card-head"><div class="grow"><h3>' + esc(e.title) + '</h3>' +
        '<small class="hint">' + esc(e.courses ? e.courses.title : '') + ' · ' + num(qs) + ' سؤال · ' + num(at) + ' محاولة</small></div>' +
        (e.is_published ? '<span class="badge badge-ok">منشور</span>' : '<span class="badge badge-warn">مسودة</span>') + '</div>' +
        '<div class="list-row" style="padding:0;border:0"><span class="grow hint">' + (e.duration_minutes ? num(e.duration_minutes) + ' دقيقة' : '') + '</span>' +
        '<button class="btn btn-sm" data-act="t-exam-questions" data-id="' + e.id + '">الأسئلة</button>' +
        '<button class="btn btn-sm" data-act="t-exam-publish" data-id="' + e.id + '" data-pub="' + (e.is_published ? '0' : '1') + '">' + (e.is_published ? 'إلغاء النشر' : 'نشر') + '</button>' +
        '<button class="btn btn-sm btn-danger" data-act="t-exam-del" data-id="' + e.id + '">حذف</button></div></div>';
    }).join('');
    return '<div class="card-head"><h3>الامتحانات</h3><span class="spacer"></span><button class="btn btn-primary btn-sm" data-act="t-exam-new">+ امتحان</button></div>' +
      (rows || '<div class="card"><div class="empty"><span class="ico">📝</span>اعمل أول امتحان</div></div>');
  }

  /* ------------------------------------------------------------ payments */
  function viewPayments(d, accounts) {
    const out = outstanding(d.subs, d.payments);
    const pending = d.payments.filter(p => p.status === 'pending');
    const approved = d.payments.filter(p => p.status !== 'pending');
    const acc = accounts || {};
    const monthTotal = d.payments.filter(p => p.period === periodNow() && p.status === 'approved')
      .reduce((a, p) => a + Number(p.amount), 0);

    const pendingCards = pending.map(p => '<div class="card" style="box-shadow:none;border-color:#fcd34d">' +
      '<div class="card-head"><span class="avatar">🧾</span><div class="grow"><h3>' + esc(p.students ? p.students.full_name : '') + '</h3>' +
      '<small class="hint">' + money(p.amount) + ' · ' + esc(methodAr(p.method)) + ' · ' + esc(periodAr(p.period)) + ' · ' + dateAr(p.paid_at) + '</small></div>' +
      '<span class="badge badge-warn">بانتظار الموافقة</span></div>' +
      '<div class="row"><button class="btn btn-sm" data-act="t-receipt" data-path="' + esc(p.receipt_path || '') + '">شوف الإيصال</button>' +
      '<button class="btn btn-sm btn-primary" data-act="t-pay-approve" data-id="' + p.id + '">موافقة وتفعيل</button>' +
      '<button class="btn btn-sm btn-danger" data-act="t-pay-reject" data-id="' + p.id + '">رفض</button></div></div>').join('');

    const rows = approved.map(p => '<tr><td>' + dateAr(p.paid_at) + '</td><td><b>' + esc(p.students ? p.students.full_name : '') + '</b></td>' +
      '<td class="num">' + money(p.amount) + '</td><td>' + esc(methodAr(p.method)) + '</td><td>' + esc(periodAr(p.period)) + '</td>' +
      '<td>' + (p.status === 'rejected' ? '<span class="badge badge-bad">مرفوض</span>' : '<span class="badge badge-ok">مقبول</span>') + '</td></tr>').join('');

    return '<div class="stats" style="margin-bottom:12px">' +
      '<div class="stat good"><div class="k">محصّل الشهر (مقبول)</div><div class="v">' + money(monthTotal) + '</div></div>' +
      '<div class="stat ' + (out.total ? 'warn' : '') + '"><div class="k">متأخرات (' + num(out.rows.length) + ')</div><div class="v">' + money(out.total) + '</div></div>' +
      '<div class="stat"><div class="k">طلبات بانتظارك</div><div class="v num">' + num(pending.length) + '</div></div>' +
      '</div>' +
      '<div class="card-head" style="margin-top:4px"><h3>طلبات دفع بانتظار الموافقة</h3></div>' +
      (pending.length ? pendingCards : '<div class="card"><div class="empty"><span class="ico">✅</span>مفيش طلبات بانتظارك</div></div>') +
      '<div class="card"><div class="card-head"><h3>بيانات التحصيل</h3></div>' +
      '<p class="hint" style="margin-bottom:10px">الأرقام دي بتظهر للطالب وولي الأمر عشان يحوّلوا عليها ويرفعوا الإيصال.</p>' +
      '<form data-act="t-pay-account-save">' +
      '<div class="field"><label>إنستاباي</label><input class="input" name="instapay_handle" value="' + esc(acc.instapay_handle || '') + '" placeholder="ahmed@instapay"></div>' +
      '<div class="field"><label>فودافون كاش</label><input class="input" name="vodafone_cash_number" value="' + esc(acc.vodafone_cash_number || '') + '" placeholder="010xxxxxxxx"></div>' +
      '<div class="field"><label>تعليمات للطالب</label><textarea class="input" name="instructions" rows="2" placeholder="حوّل المبلغ وبعدين ارفع صورة الإيصال هنا">' + esc(acc.instructions || '') + '</textarea></div>' +
      '<button class="btn btn-primary btn-block" type="submit">حفظ البيانات</button></form></div>' +
      '<div class="card"><div class="card-head"><h3>المتأخرات</h3></div>' +
      (out.rows.length ? out.rows.map(s => '<div class="list-row"><span class="grow"><b>' + esc(s.students ? s.students.full_name : '') + '</b><small>اشتراك ' + esc(s.plan) + '</small></span>' +
        '<b class="num" style="color:var(--danger)">' + money(s.amount) + '</b>' +
        '<button class="btn btn-sm" data-act="t-pay-new" data-id="' + s.student_id + '" data-amount="' + s.amount + '">تحصيل نقدي</button></div>').join('')
        : '<div class="empty"><span class="ico">✅</span>مفيش متأخرات</div>') + '</div>' +
      '<div class="card"><div class="card-head"><h3>سجل المدفوعات</h3><span class="spacer"></span><button class="btn btn-primary btn-sm" data-act="t-pay-new">+ دفعة نقدية</button></div>' +
      (approved.length ? '<div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>الطالب</th><th>المبلغ</th><th>الطريقة</th><th>الشهر</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty">لسه مفيش مدفوعات</div>') + '</div>';
  }

  /* ------------------------------------------------------------- reports */
  async function viewReports(d) {
    const { data: att } = await sb.from('attendance').select('student_id,status');
    const { data: atts } = await sb.from('attempts').select('student_id,score,max_score,status').eq('status', 'submitted');
    const per = periodNow();
    const paid = new Set(d.payments.filter(p => p.period === per).map(p => p.student_id));

    const rows = d.students.map(s => {
      const mine = (att || []).filter(a => a.student_id === s.id);
      const present = mine.filter(a => a.status === 'present' || a.status === 'late').length;
      const rate = mine.length ? Math.round((present / mine.length) * 100) : null;
      const ex = (atts || []).filter(a => a.student_id === s.id);
      const avg = ex.length ? Math.round(ex.reduce((x, a) => x + (Number(a.score) / Math.max(1, Number(a.max_score))) * 100, 0) / ex.length) : null;
      const sub = d.subs.find(x => x.student_id === s.id);
      const due = sub && !paid.has(s.id) ? Number(sub.amount) : 0;
      return '<tr><td><b>' + esc(s.full_name) + '</b></td>' +
        '<td>' + (rate == null ? '<span class="hint">—</span>' : '<div class="progress" style="width:70px"><i style="width:' + rate + '%"></i></div><small>' + rate + '%</small>') + '</td>' +
        '<td>' + (avg == null ? '<span class="hint">—</span>' : '<b class="num">' + avg + '%</b>') + '</td>' +
        '<td>' + (due ? '<span class="badge badge-bad">' + money(due) + '</span>' : '<span class="badge badge-ok">مدفوع</span>') + '</td></tr>';
    }).join('');

    return '<div class="card"><div class="card-head"><h3>تقرير الطلاب</h3></div>' +
      '<div class="table-wrap"><table><thead><tr><th>الطالب</th><th>الحضور</th><th>متوسط الامتحانات</th><th>شهر ' + per + '</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="empty">مفيش طلاب</td></tr>') + '</tbody></table></div></div>';
  }

  /* ---------------------------------------------------------- page (public) */
  async function viewPage() {
    const { data: page } = await sb.from('teacher_pages').select('*').eq('teacher_id', S.profile.id).maybeSingle();
    S.cache.page = page;
    const p = page || {};
    return '<div class="card"><div class="card-head"><h3>صفحتي العامة</h3><span class="spacer"></span>' +
      (p.slug ? '<a class="btn btn-sm" href="#/t/' + esc(p.slug) + '">شوف الصفحة</a>' : '') + '</div>' +
      '<p class="hint" style="margin-bottom:12px">دي الصفحة اللي بتتبعت للمدرس الجديد أو للطالب. لينكها بيبقى: <b>' +
      esc(location.origin + location.pathname + '#/t/' + (p.slug || 'your-slug')) + '</b></p>' +
      '<form data-act="t-page-save">' +
      '<div class="field"><label>الرابط (بالإنجليزي)</label><input class="input" name="slug" value="' + esc(p.slug || '') + '" placeholder="mohamed-math" required></div>' +
      '<div class="field"><label>العنوان</label><input class="input" name="headline" value="' + esc(p.headline || '') + '" placeholder="رياضيات الثانوية العامة ببساطة"></div>' +
      '<div class="field"><label>المادة</label><input class="input" name="subject" value="' + esc(p.subject || '') + '" placeholder="رياضيات"></div>' +
      '<div class="field"><label>نبذة</label><textarea class="input" name="bio" rows="4">' + esc(p.bio || '') + '</textarea></div>' +
      '<div class="field"><label>رقم واتساب</label><input class="input" name="whatsapp" value="' + esc(p.whatsapp || '') + '" placeholder="+2010..."></div>' +
      '<div class="field"><label>الحالة</label><select class="input" name="is_published"><option value="1"' + (p.is_published ? ' selected' : '') + '>منشورة</option><option value="0"' + (p.is_published ? '' : ' selected') + '>مخفية</option></select></div>' +
      '<button class="btn btn-primary btn-block" type="submit">حفظ الصفحة</button></form></div>';
  }

  /* ----------------------------------------------------------------- view */
  Views.teacher = async function (params) {
    if (!S.profile) {
      return shell({ body: '<div class="auth"><div class="card"><h3>سجّل دخول الأول</h3><p class="hint" style="margin:8px 0 14px">لوحة المدرس محتاجة حساب.</p><a class="btn btn-primary" href="#/login">دخول</a></div></div>' });
    }
    if (S.profile.role !== 'teacher') {
      return shell({ body: '<div class="card" style="margin-top:20px"><h3>الحساب ده مش حساب مدرس</h3><p class="hint" style="margin:8px 0 12px">إنت داخل كـ' + esc(S.profile.role) + '.</p><a class="btn btn-primary" href="' + homeFor(S.profile.role) + '">روح لبوابتك</a></div>' });
    }
    const tab = params.tab || 'overview';
    const d = await need(S.profile.id);
    S.cache.teacher = d;
    let body;
    if (tab === 'courses') body = viewCourses(d);
    else if (tab === 'students') body = viewStudents(d);
    else if (tab === 'groups') body = viewGroups(d);
    else if (tab === 'attendance') body = await viewAttendance(d);
    else if (tab === 'exams') body = viewExams(d);
    else if (tab === 'payments') body = viewPayments(d, d.accounts);
    else if (tab === 'reports') body = await viewReports(d);
    else if (tab === 'page') body = await viewPage();
    else body = viewOverview(d);

    return shell({
      body: '<div class="sidebar-layout" style="margin-top:12px">' + nav(tab) +
        '<section><div class="card" style="margin-bottom:12px"><div class="card-head" style="margin:0"><div class="grow"><h2 style="font-size:18px">' +
        esc(S.profile.full_name) + '</h2><small class="hint">لوحة المدرس</small></div></div></div>' + body + '</section></div>'
    });
  };

  /* --------------------------------------------------------------- actions */
  ACTS.go = function (el) { location.hash = el.dataset.href; };

  ACTS['t-course-new'] = function () {
    openModal({
      title: 'كورس جديد',
      fields: [
        { name: 'title', label: 'اسم الكورس', required: true },
        { name: 'subject', label: 'المادة' },
        { name: 'grade', label: 'الصف الدراسي' },
        { name: 'price', label: 'السعر (ج.م)', type: 'number', value: '0', min: 0 },
        { name: 'description', label: 'وصف', type: 'textarea' },
        { name: 'is_published', label: 'الحالة', type: 'select', options: [{ value: '1', label: 'منشور' }, { value: '0', label: 'مسودة' }] }
      ],
      onSubmit: async (v) => {
        const { error } = await sb.from('courses').insert({
          teacher_id: S.profile.id, title: v.title, subject: v.subject || null, grade: v.grade || null,
          price: Number(v.price || 0), description: v.description || null, is_published: v.is_published === '1'
        });
        if (error) throw error;
        toast('تم إنشاء الكورس'); render();
      }
    });
  };

  ACTS['t-course-edit'] = function (el) {
    const c = (S.cache.teacher.courses || []).find(x => x.id === el.dataset.id);
    openModal({
      title: 'تعديل الكورس',
      fields: [
        { name: 'title', label: 'اسم الكورس', value: c.title, required: true },
        { name: 'subject', label: 'المادة', value: c.subject || '' },
        { name: 'grade', label: 'الصف', value: c.grade || '' },
        { name: 'price', label: 'السعر', type: 'number', value: c.price, min: 0 },
        { name: 'description', label: 'وصف', type: 'textarea', value: c.description || '' },
        { name: 'is_published', label: 'الحالة', type: 'select', value: c.is_published ? '1' : '0', options: [{ value: '1', label: 'منشور' }, { value: '0', label: 'مسودة' }] }
      ],
      onSubmit: async (v) => {
        const { error } = await sb.from('courses').update({
          title: v.title, subject: v.subject || null, grade: v.grade || null,
          price: Number(v.price || 0), description: v.description || null, is_published: v.is_published === '1'
        }).eq('id', c.id);
        if (error) throw error;
        toast('اتحفظ'); render();
      }
    });
  };

  ACTS['t-course-del'] = async function (el) {
    if (!confirm('حذف الكورس وكل دروسه؟')) return;
    const { error } = await sb.from('courses').delete().eq('id', el.dataset.id);
    if (error) throw error;
    toast('اتحذف'); render();
  };

  ACTS['t-lessons'] = async function (el) {
    const course = (S.cache.teacher.courses || []).find(c => c.id === el.dataset.id);
    const { data, error } = await sb.from('lessons').select('*').eq('course_id', course.id).order('position');
    if (error) throw error;
    const rows = (data || []).map(l => '<div class="list-row"><span class="avatar">▶</span><span class="grow"><b>' + esc(l.title) + '</b>' +
      '<small>' + num(l.position) + ' · ' + (l.duration_minutes ? num(l.duration_minutes) + ' د' : '') + (l.is_free_preview ? ' · مجاني' : '') + '</small></span>' +
      '<button class="btn btn-sm btn-danger" data-act="t-lesson-del" data-id="' + l.id + '" data-course="' + course.id + '">حذف</button></div>').join('');
    openModal({
      title: 'دروس: ' + course.title,
      intro: 'أضف درس جديد أو احذف درس.',
      fields: [
        { name: 'title', label: 'اسم الدرس', required: true },
        { name: 'video_url', label: 'لينك الفيديو', placeholder: 'https://...' },
        { name: 'duration_minutes', label: 'المدة (دقيقة)', type: 'number', min: 0 },
        { name: 'is_free_preview', label: 'معاينة مجانية؟', type: 'select', options: [{ value: '0', label: 'لا' }, { value: '1', label: 'نعم' }] }
      ],
      submitLabel: 'إضافة الدرس',
      onSubmit: async (v) => {
        const { error } = await sb.from('lessons').insert({
          course_id: course.id, title: v.title, video_url: v.video_url || null,
          duration_minutes: v.duration_minutes ? Number(v.duration_minutes) : null,
          is_free_preview: v.is_free_preview === '1',
          position: (data || []).length + 1
        });
        if (error) throw error;
        toast('اتضاف'); render();
        return false;
      }
    });
    const modal = document.querySelector('.modal');
    if (modal) {
      const box = document.createElement('div');
      box.innerHTML = '<div style="margin-top:8px">' + (rows || '<div class="empty">مفيش دروس لسه</div>') + '</div>';
      modal.appendChild(box);
    }
  };

  ACTS['t-lesson-del'] = async function (el) {
    const { error } = await sb.from('lessons').delete().eq('id', el.dataset.id);
    if (error) throw error;
    toast('اتحذف'); render();
  };

  ACTS['t-student-new'] = function () {
    openModal({
      title: 'طالب جديد',
      intro: 'لو ضفت رقم ولي الأمر، ولي الأمر لما يعمل حساب بنفس الرقم هيرتبط بالطالب تلقائيًا.',
      fields: [
        { name: 'full_name', label: 'اسم الطالب', required: true },
        { name: 'phone', label: 'موبايل الطالب', type: 'tel', placeholder: '01xxxxxxxxx' },
        { name: 'grade', label: 'الصف' },
        { name: 'parent_phone', label: 'موبايل ولي الأمر', type: 'tel' },
        { name: 'course_id', label: 'يضاف لكورس', type: 'select', placeholder: 'بدون', options: (S.cache.teacher.courses || []).map(c => ({ value: c.id, label: c.title })) }
      ],
      onSubmit: async (v) => {
        const { data, error } = await sb.from('students').insert({
          teacher_id: S.profile.id, full_name: v.full_name, phone: v.phone || null,
          grade: v.grade || null, parent_phone: v.parent_phone || null
        }).select().single();
        if (error) throw error;
        if (v.course_id) {
          const c = (S.cache.teacher.courses || []).find(x => x.id === v.course_id);
          await sb.from('enrollments').insert({ student_id: data.id, course_id: v.course_id, price: c ? c.price : null });
        }
        toast('اتضاف الطالب'); render();
      }
    });
  };

  ACTS['t-student-edit'] = function (el) {
    const s = (S.cache.teacher.students || []).find(x => x.id === el.dataset.id);
    openModal({
      title: 'تعديل الطالب',
      fields: [
        { name: 'full_name', label: 'الاسم', value: s.full_name, required: true },
        { name: 'phone', label: 'موبايل الطالب', value: s.phone || '' },
        { name: 'grade', label: 'الصف', value: s.grade || '' },
        { name: 'parent_phone', label: 'موبايل ولي الأمر', value: s.parent_phone || '' }
      ],
      onSubmit: async (v) => {
        const { error } = await sb.from('students').update({
          full_name: v.full_name, phone: v.phone || null, grade: v.grade || null, parent_phone: v.parent_phone || null
        }).eq('id', s.id);
        if (error) throw error;
        toast('اتحفظ'); render();
      }
    });
  };

  ACTS['t-student-del'] = async function (el) {
    if (!confirm('حذف الطالب وكل اشتراكاته؟')) return;
    const { error } = await sb.from('students').delete().eq('id', el.dataset.id);
    if (error) throw error;
    toast('اتحذف'); render();
  };

  ACTS['t-group-new'] = function () {
    openModal({
      title: 'مجموعة جديدة',
      fields: [
        { name: 'name', label: 'اسم المجموعة', required: true, placeholder: 'مجموعة السبت ٤ عصرًا' },
        { name: 'course_id', label: 'الكورس', type: 'select', placeholder: 'بدون', options: (S.cache.teacher.courses || []).map(c => ({ value: c.id, label: c.title })) },
        { name: 'day_of_week', label: 'اليوم', type: 'select', options: [0, 1, 2, 3, 4, 5, 6].map(i => ({ value: String(i), label: dayName(i) })) },
        { name: 'start_time', label: 'الساعة', type: 'time' },
        { name: 'capacity', label: 'العدد الأقصى', type: 'number', min: 1, value: '20' },
        { name: 'location', label: 'المكان' }
      ],
      onSubmit: async (v) => {
        const { error } = await sb.from('groups').insert({
          teacher_id: S.profile.id, name: v.name, course_id: v.course_id || null,
          day_of_week: v.day_of_week === '' ? null : Number(v.day_of_week),
          start_time: v.start_time || null, capacity: v.capacity ? Number(v.capacity) : null, location: v.location || null
        });
        if (error) throw error;
        toast('اتضافت المجموعة'); render();
      }
    });
  };

  ACTS['t-group-del'] = async function (el) {
    if (!confirm('حذف المجموعة؟')) return;
    const { error } = await sb.from('groups').delete().eq('id', el.dataset.id);
    if (error) throw error;
    toast('اتحذفت'); render();
  };

  ACTS['t-att-open'] = function (el) {
    S.att = { groupId: el.dataset.id, date: todayISO(), marks: {} };
    location.hash = '#/teacher/attendance';
  };

  ACTS['t-att-set'] = function (el) {
    if (!S.att) return;
    S.att.marks[el.dataset.id] = el.dataset.s;
    const btns = el.parentElement.querySelectorAll('button');
    btns.forEach(b => b.classList.toggle('on', b === el));
  };

  ACTS['t-att-save'] = async function () {
    const st = S.att;
    if (!st) return;
    const rows = Object.keys(st.marks).filter(id => st.marks[id]).map(id => ({
      teacher_id: S.profile.id, student_id: id, group_id: st.groupId, session_date: st.date, status: st.marks[id]
    }));
    if (!rows.length) { toast('محددتش حضور حد', true); return; }
    const { error } = await sb.from('attendance').upsert(rows, { onConflict: 'student_id,group_id,session_date' });
    if (error) throw error;
    toast('التحضير اتحفظ (' + rows.length + ' طالب)');
  };

  ACTS['t-exam-new'] = function () {
    openModal({
      title: 'امتحان جديد',
      fields: [
        { name: 'course_id', label: 'الكورس', type: 'select', required: true, options: (S.cache.teacher.courses || []).map(c => ({ value: c.id, label: c.title })) },
        { name: 'title', label: 'اسم الامتحان', required: true },
        { name: 'duration_minutes', label: 'المدة (دقيقة)', type: 'number', min: 1, value: '30' },
        { name: 'description', label: 'تعليمات', type: 'textarea' }
      ],
      onSubmit: async (v) => {
        const { error } = await sb.from('exams').insert({
          course_id: v.course_id, title: v.title, description: v.description || null,
          duration_minutes: v.duration_minutes ? Number(v.duration_minutes) : null
        });
        if (error) throw error;
        toast('اتعمل الامتحان — ضيف الأسئلة'); render();
      }
    });
  };

  ACTS['t-exam-publish'] = async function (el) {
    const { error } = await sb.from('exams').update({ is_published: el.dataset.pub === '1' }).eq('id', el.dataset.id);
    if (error) throw error;
    toast(el.dataset.pub === '1' ? 'الامتحان اتنشر' : 'الامتحان اتخفي'); render();
  };

  ACTS['t-exam-del'] = async function (el) {
    if (!confirm('حذف الامتحان وأسئلته؟')) return;
    const { error } = await sb.from('exams').delete().eq('id', el.dataset.id);
    if (error) throw error;
    toast('اتحذف'); render();
  };

  ACTS['t-exam-questions'] = async function (el) {
    const examId = el.dataset.id;
    const { data, error } = await sb.from('questions').select('*').eq('exam_id', examId).order('position');
    if (error) throw error;
    const list = (data || []).map(q => '<div class="q"><div class="hint">' + esc(q.type) + ' · ' + num(q.marks) + ' درجة</div>' +
      '<b>' + esc(q.body) + '</b>' +
      (q.options ? '<div class="hint">' + esc(JSON.parse(JSON.stringify(q.options)).join(' / ')) + '</div>' : '') +
      '<div class="hint">الإجابة: ' + esc(q.correct_answer) + '</div></div>').join('');
    const m = openModal({
      title: 'أسئلة الامتحان',
      intro: 'الإجابات الصح بتتصحح تلقائيًا. الطالب مش بيشوفها.',
      fields: [
        { name: 'type', label: 'نوع السؤال', type: 'select', options: [{ value: 'mcq', label: 'اختيار من متعدد' }, { value: 'true_false', label: 'صح / خطأ' }, { value: 'short', label: 'إجابة قصيرة' }] },
        { name: 'body', label: 'نص السؤال', type: 'textarea', rows: 2, required: true },
        { name: 'options', label: 'الاختيارات (مفصولة بـ |)', placeholder: '2x | x | x²/2 | 2', hint: 'لاختيار من متعدد بس' },
        { name: 'correct_answer', label: 'الإجابة الصحيحة', required: true },
        { name: 'marks', label: 'الدرجة', type: 'number', min: 1, value: '2' }
      ],
      submitLabel: 'إضافة سؤال',
      onSubmit: async (v) => {
        let opts = null;
        if (v.type === 'mcq') opts = v.options.split('|').map(x => x.trim()).filter(Boolean);
        if (v.type === 'true_false') opts = ['صح', 'خطأ'];
        const { error: e2 } = await sb.from('questions').insert({
          exam_id: examId, type: v.type, body: v.body,
          options: opts, correct_answer: v.correct_answer,
          marks: Number(v.marks || 1), position: (data || []).length + 1
        });
        if (e2) throw e2;
        toast('اتضاف السؤال'); render();
        return false;
      }
    });
    const modal = document.querySelector('.modal');
    if (modal) {
      const box = document.createElement('div');
      box.innerHTML = '<div style="margin-top:10px">' + (list || '<div class="empty">مفيش أسئلة لسه</div>') + '</div>';
      modal.appendChild(box);
    }
  };

  ACTS['t-pay-new'] = function (el) {
    const students = S.cache.teacher.students || [];
    openModal({
      title: 'تسجيل دفعة',
      fields: [
        { name: 'student_id', label: 'الطالب', type: 'select', required: true, value: el.dataset.id || '', options: students.map(s => ({ value: s.id, label: s.full_name })) },
        { name: 'amount', label: 'المبلغ', type: 'number', min: 1, required: true, value: el.dataset.amount || '' },
        { name: 'method', label: 'طريقة الدفع', type: 'select', options: [{ value: 'cash', label: 'كاش' }, { value: 'instapay', label: 'إنستاباي' }, { value: 'vodafone_cash', label: 'فودافون كاش' }, { value: 'bank', label: 'تحويل بنكي' }] },
        { name: 'period', label: 'عن شهر', value: periodNow(), hint: 'بصيغة 2026-12' },
        { name: 'note', label: 'ملاحظة' }
      ],
      onSubmit: async (v) => {
        const { error } = await sb.from('payments').insert({
          teacher_id: S.profile.id, student_id: v.student_id, amount: Number(v.amount),
          method: v.method, period: v.period || periodNow(), note: v.note || null
        });
        if (error) throw error;
        toast('الدفعة اتسجلت'); render();
      }
    });
  };

  ACTS['t-page-save'] = async function (form) {
    const fd = new FormData(form);
    const slug = String(fd.get('slug') || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) { toast('الرابط لازم حروف إنجليزي وأرقام وشرطات', true); return; }
    const payload = {
      teacher_id: S.profile.id, slug,
      headline: fd.get('headline') || null, subject: fd.get('subject') || null,
      bio: fd.get('bio') || null, whatsapp: fd.get('whatsapp') || null,
      is_published: String(fd.get('is_published')) === '1'
    };
    const { error } = await sb.from('teacher_pages').upsert(payload, { onConflict: 'teacher_id' });
    if (error) throw error;
    toast('صفحتك اتحفظت'); render();
  };

  ACTS['t-pay-approve'] = function (el) {
    const id = el.dataset.id;
    openModal({
      title: 'تأكيد استلام المبلغ',
      intro: 'لو المبلغ وصل فعلًا، الاشتراك هيتفعّل أو يتمدد شهر.',
      fields: [],
      submitLabel: 'موافقة وتفعيل',
      onSubmit: async () => {
        const { data, error } = await sb.rpc('approve_payment', { p_payment_id: id });
        if (error) throw error;
        toast('اتقبلت — الاشتراك لحد ' + dateAr(data && data.ends_on));
        render();
      }
    });
  };

  ACTS['t-pay-reject'] = function (el) {
    openModal({
      title: 'رفض الإيصال',
      intro: 'الطالب هيشوف سبب الرفض.',
      fields: [{ name: 'reason', label: 'السبب', type: 'textarea', rows: 2, required: true }],
      submitLabel: 'رفض',
      onSubmit: async (v) => {
        const { error } = await sb.rpc('reject_payment', { p_payment_id: el.dataset.id, p_reason: v.reason });
        if (error) throw error;
        toast('اترفض'); render();
      }
    });
  };

  ACTS['t-receipt'] = async function (el) {
    const path = el.dataset.path;
    if (!path) { toast('مفيش إيصال', true); return; }
    const { data, error } = await sb.storage.from('receipts').createSignedUrl(path, 3600);
    if (error) throw error;
    window.open(data.signedUrl, '_blank', 'noopener');
  };

  ACTS['t-pay-account-save'] = async function (form) {
    const fd = new FormData(form);
    const { error } = await sb.from('teacher_payment_accounts').upsert({
      teacher_id: S.profile.id,
      instapay_handle: fd.get('instapay_handle') || null,
      vodafone_cash_number: fd.get('vodafone_cash_number') || null,
      instructions: fd.get('instructions') || null,
      updated_at: new Date().toISOString()
    }, { onConflict: 'teacher_id' });
    if (error) throw error;
    toast('بيانات التحصيل اتحفظت'); render();
  };
})();
