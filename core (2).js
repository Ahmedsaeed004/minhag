/* منهاج — core: config, state, helpers, router, auth, landing */
(function () {
  'use strict';

  const SB_URL = 'https://hgscquqouyhpxaahgdhw.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhnc2NxdXFvdXlocHhhYWhnZGh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgyMDM0NTMsImV4cCI6MjExMzc3OTQ1M30.q346AXzH6BC8CBxQ4WTegyBPgfr6Z0-64MnXm5IoWGs';

  window.sb = supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  window.S = { profile: null, user: null, cache: {} };
  window.Views = {};
  window.ACTS = {};

  /* ------------------------------------------------------------ helpers */
  window.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  window.money = function (n) {
    const v = Number(n || 0);
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
  };
  window.num = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  window.dateAr = function (d) {
    if (!d) return '—';
    const dt = typeof d === 'string' ? new Date(d.length <= 10 ? d + 'T00:00:00' : d) : d;
    return dt.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });
  };
  window.dayName = function (i) {
    return ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][Number(i)] || '—';
  };
  window.todayISO = function () {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  window.periodNow = function () {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  window.monthStartISO = function () {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
  };

  window.methodAr = function (m) {
    return ({ cash: 'كاش', instapay: 'إنستاباي', vodafone_cash: 'فودافون كاش', bank: 'تحويل بنكي', card: 'كارت' })[m] || m || '';
  };
  window.periodAr = function (p) {
    if (!p) return '—';
    const m = /^(\d{4})-(\d{2})$/.exec(String(p));
    if (!m) return p;
    const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return months[Number(m[2]) - 1] + ' ' + m[1];
  };

  window.ytEmbed = function (url) {
    const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
    return m ? 'https://www.youtube-nocookie.com/embed/' + m[1] + '?rel=0&modestbranding=1' : null;
  };
  window.statusAr = function (s) {
    return ({ pending: 'بانتظار الموافقة', approved: 'مقبول', rejected: 'مرفوض' })[s] || s || '';
  };

  window.toast = function (msg, isErr) {
    const old = document.querySelector('.toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  };

  window.fail = function (err, fallback) {
    console.error(err);
    const m = (err && (err.message || err.error_description || err.hint)) || fallback || 'حصل خطأ، جرب تاني';
    toast(m, true);
  };

  /* -------------------------------------------------------------- modal */
  function fieldHtml(f) {
    const id = 'f_' + f.name;
    const val = f.value == null ? '' : f.value;
    let control;
    if (f.type === 'select') {
      control = '<select class="input" id="' + id + '" name="' + f.name + '"' + (f.required ? ' required' : '') + '>' +
        (f.placeholder ? '<option value="">' + esc(f.placeholder) + '</option>' : '') +
        (f.options || []).map(o => '<option value="' + esc(o.value) + '"' + (String(o.value) === String(val) ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') +
        '</select>';
    } else if (f.type === 'textarea') {
      control = '<textarea class="input" id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 3) + '"' + (f.required ? ' required' : '') + '>' + esc(val) + '</textarea>';
    } else {
      control = '<input class="input" id="' + id + '" name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(val) + '"' +
        (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') +
        (f.step ? ' step="' + f.step + '"' : '') + (f.min != null ? ' min="' + f.min + '"' : '') +
        (f.required ? ' required' : '') + '>';
    }
    return '<div class="field"><label for="' + id + '">' + esc(f.label) + '</label>' + control +
      (f.hint ? '<div class="hint">' + esc(f.hint) + '</div>' : '') + '</div>';
  }

  window.openModal = function (opts) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal"><h3>' + esc(opts.title) + '</h3>' +
      (opts.intro ? '<p class="hint" style="margin-bottom:12px">' + esc(opts.intro) + '</p>' : '') +
      '<form novalidate>' + (opts.fields || []).map(fieldHtml).join('') +
      '<div class="row" style="margin-top:14px">' +
      '<button class="btn btn-ghost" type="button" data-close>إلغاء</button>' +
      '<button class="btn btn-primary" type="submit">' + esc(opts.submitLabel || 'حفظ') + '</button>' +
      '</div></form></div>';
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('click', e => { if (e.target === back || e.target.hasAttribute('data-close')) close(); });
    const form = back.querySelector('form');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const values = {};
      (opts.fields || []).forEach(f => { values[f.name] = form.elements[f.name].value.trim(); });
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = '...';
      try {
        const keep = await opts.onSubmit(values);
        if (keep !== false) close();
      } catch (err) {
        fail(err);
      } finally {
        btn.disabled = false; btn.textContent = opts.submitLabel || 'حفظ';
      }
    });
    const first = form.querySelector('input,textarea,select');
    if (first) setTimeout(() => first.focus(), 50);
    return { close, back };
  };

  /* --------------------------------------------------------------- auth */
  window.loadProfile = async function () {
    const { data: { session } } = await sb.auth.getSession();
    S.user = session ? session.user : null;
    if (!S.user) { S.profile = null; return null; }
    const { data, error } = await sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle();
    if (error) { console.error(error); }
    S.profile = data || null;
    return S.profile;
  };

  window.signOut = async function () {
    await sb.auth.signOut();
    S.profile = null; S.user = null; S.cache = {};
    location.hash = '#/';
  };

  window.homeFor = function (role) {
    return role === 'teacher' ? '#/teacher' : role === 'parent' ? '#/parent' : '#/student';
  };

  /* -------------------------------------------------------------- shell */
  window.topbar = function (opts) {
    const p = S.profile;
    const right = p
      ? '<a class="btn btn-sm btn-ghost" href="#/account">حسابي</a><span class="who">' + esc(p.full_name) + '</span><button class="btn btn-sm" data-act="logout">خروج</button>'
      : '<a class="btn btn-sm" href="#/login">دخول</a>';
    return '<header class="topbar"><div class="wrap topbar-in">' +
      '<a class="brand" href="#/"><span class="brand-mark">م</span> منهاج</a>' +
      '<span class="spacer"></span>' + right + '</div></header>';
  };

  window.shell = function (opts) {
    return window.topbar(opts) + '<main class="wrap">' + opts.body + '</main>' +
      '<div class="footer-note">منهاج — نسخة المرحلة الأولى</div>';
  };

  /* ------------------------------------------------------------- routes */
  const ROUTES = [
    [/^$/, 'landing', []],
    [/^login$/, 'login', []],
    [/^signup$/, 'signup', []],
    [/^t\/([A-Za-z0-9-]+)$/, 'public', ['slug']],
    [/^teacher(?:\/([a-z]+))?$/, 'teacher', ['tab']],
    [/^student(?:\/([a-z]+))?$/, 'student', ['tab']],
    [/^parent(?:\/([a-z]+))?$/, 'parent', ['tab']],
    [/^exam\/([0-9a-f-]{36})$/, 'exam', ['id']],
    [/^account$/, 'account', []]
  ];

  window.matchRoute = function () {
    const raw = location.hash.replace(/^#\/?/, '');
    for (const [re, view, keys] of ROUTES) {
      const m = raw.match(re);
      if (m) {
        const params = {};
        keys.forEach((k, i) => { params[k] = m[i + 1] || null; });
        return { view, params };
      }
    }
    return { view: 'landing', params: {} };
  };

  let rendering = false;
  window.render = async function () {
    if (rendering) return;
    rendering = true;
    const app = document.getElementById('app');
    const { view, params } = matchRoute();
    try {
      const fn = Views[view] || Views.landing;
      const html = await fn(params);
      app.innerHTML = html;
      window.scrollTo(0, 0);
    } catch (err) {
      console.error(err);
      app.innerHTML = shell({ body: '<div class="card" style="margin-top:20px"><h3>حصل خطأ في تحميل الصفحة</h3><p class="hint">' + esc(err.message || '') + '</p><a class="btn btn-primary" href="#/">الرئيسية</a></div>' });
    } finally {
      rendering = false;
    }
  };

  /* ------------------------------------------------------- landing page */
  Views.landing = async function () {
    let teachers = [];
    try {
      const { data } = await sb.from('teacher_pages').select('slug,headline,subject,photo_url,teacher_id').eq('is_published', true).limit(6);
      teachers = data || [];
    } catch (e) { /* anon read is fine */ }

    const names = {};
    if (teachers.length) {
      const { data: profs } = await sb.from('profiles').select('id,full_name').in('id', teachers.map(t => t.teacher_id));
      (profs || []).forEach(p => { names[p.id] = p.full_name; });
    }

    const cta = S.profile
      ? '<a class="btn btn-primary" href="' + homeFor(S.profile.role) + '">افتح لوحتك</a>'
      : '<a class="btn btn-primary" href="#/signup">ابدأ الآن</a><a class="btn" href="#/login">عندي حساب</a>';

    const teacherCards = teachers.map(t =>
      '<a class="card course-card" href="#/t/' + esc(t.slug) + '">' +
      '<div class="list-row" style="padding:0 0 8px;border:0"><span class="avatar">' + esc((names[t.teacher_id] || 'م').trim().charAt(0)) + '</span>' +
      '<span class="grow"><b>' + esc(names[t.teacher_id] || 'مدرس') + '</b><small>' + esc(t.subject || '') + '</small></span></div>' +
      '<p class="hint">' + esc(t.headline || '') + '</p></a>').join('');

    return shell({
      body:
        '<section class="hero"><span class="pill">منصة المدرسين في مصر</span>' +
        '<h1>كل شغلك كمدرس في مكان واحد</h1>' +
        '<p class="lead">كورسات ودروس، مجموعات وطلاب، حضور، امتحانات بتتصحح لوحدها، ومدفوعات ومتأخرات — وكل طالب وولي أمر بيدخل يشوف حالته لوحده.</p>' +
        '<div class="hero-cta">' + cta + '</div></section>' +
        '<section class="card" style="margin-top:18px">' +
        '<div class="feature"><span class="ico">📚</span><div><b>كورسات ودروس</b><span>ارفع دروسك ورتبها، وحدد الدروس المجانية للمعاينة.</span></div></div>' +
        '<div class="feature"><span class="ico">✅</span><div><b>حضور بضغطة</b><span>سجّل حضور المجموعة كلها في أقل من دقيقة.</span></div></div>' +
        '<div class="feature"><span class="ico">📝</span><div><b>امتحانات بتتصحح لوحدها</b><span>الطالب يمتحن والدرجة تطلع له فورًا.</span></div></div>' +
        '<div class="feature"><span class="ico">💳</span><div><b>فلوسك واضحة</b><span>كل مدفوعة وكل متأخر، وولي الأمر يشوف اللي عليه.</span></div></div>' +
        '</section>' +
        (teachers.length ? '<h2 style="margin:26px 0 12px;font-size:18px">مدرسون على المنصة</h2><div class="grid grid-2">' + teacherCards + '</div>' : '') +
        '<div class="card" style="margin-top:18px"><h3>إنت مدرس؟</h3><p class="hint" style="margin:6px 0 12px">اعمل حساب، حضّر صفحتك، وابدأ تضيف طلابك في دقايق.</p><a class="btn btn-primary" href="#/signup">افتح حساب مدرس</a></div>'
    });
  };

  /* ---------------------------------------------------------- auth views */
  function authShell(inner) {
    return shell({ body: '<div class="auth">' + inner + '</div>' });
  }

  Views.login = async function () {
    return authShell(
      '<div class="card"><h2 style="font-size:20px;margin-bottom:4px">تسجيل الدخول</h2>' +
      '<p class="hint" style="margin-bottom:14px">ادخل بالإيميل وكلمة السر.</p>' +
      '<form data-act="login">' +
      '<div class="field"><label for="email">الإيميل</label><input class="input" id="email" name="email" type="email" required autocomplete="username"></div>' +
      '<div class="field"><label for="password">كلمة السر</label><input class="input" id="password" name="password" type="password" required autocomplete="current-password"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">دخول</button>' +
      '</form>' +
      '<p class="hint" style="margin-top:12px">مش عندك حساب؟ <a href="#/signup">سجّل الآن</a></p>' +
      '<p class="hint" style="margin-top:6px"><a href="#" data-act="forgot">نسيت كلمة السر</a></p></div>'
    );
  };

  Views.signup = async function () {
    const role = (S.signupRole || 'teacher');
    const pick = [['teacher', 'مدرس', '👨‍🏫'], ['student', 'طالب', '🎓'], ['parent', 'ولي أمر', '👨‍👦']]
      .map(r => '<button type="button" data-act="pick-role" data-role="' + r[0] + '" class="' + (role === r[0] ? 'active' : '') + '"><span class="ico">' + r[2] + '</span>' + r[1] + '</button>').join('');
    return authShell(
      '<div class="card"><h2 style="font-size:20px;margin-bottom:4px">حساب جديد</h2>' +
      '<p class="hint" style="margin-bottom:12px">اختار نوع الحساب الأول.</p>' +
      '<div class="role-pick" style="margin-bottom:14px">' + pick + '</div>' +
      '<form data-act="signup">' +
      '<input type="hidden" name="role" value="' + role + '">' +
      '<div class="field"><label for="full_name">الاسم بالكامل</label><input class="input" id="full_name" name="full_name" required></div>' +
      '<div class="field"><label for="email">الإيميل</label><input class="input" id="email" name="email" type="email" required autocomplete="username"></div>' +
      '<div class="field"><label for="phone">رقم الموبايل</label><input class="input" id="phone" name="phone" type="tel" inputmode="tel" placeholder="01xxxxxxxxx" hint="' + '' + '"></div>' +
      '<div class="field"><label for="password">كلمة السر</label><input class="input" id="password" name="password" type="password" minlength="8" required autocomplete="new-password"><div class="hint">٨ حروف على الأقل.</div></div>' +
      '<button class="btn btn-primary btn-block" type="submit">إنشاء الحساب</button>' +
      '</form>' +
      '<p class="hint" style="margin-top:12px">عندك حساب؟ <a href="#/login">دخول</a></p></div>'
    );
  };


  /* ------------------------------------------------------------ account */
  Views.account = async function () {
    if (!S.profile) {
      return shell({ body: '<div class="auth"><div class="card"><h3>سجّل دخول الأول</h3><a class="btn btn-primary" style="margin-top:12px" href="#/login">دخول</a></div></div>' });
    }
    return shell({
      body: '<div class="auth"><div class="card"><h3>حسابي</h3>' +
        '<p class="hint" style="margin:6px 0 14px">' + esc(S.profile.full_name) + ' · ' + esc(S.profile.role) +
        (S.user && S.user.email ? ' · ' + esc(S.user.email) : '') + '</p>' +
        '<form data-act="change-password">' +
        '<div class="field"><label for="password">كلمة السر الجديدة</label><input class="input" id="password" name="password" type="password" minlength="8" required autocomplete="new-password"><div class="hint">٨ حروف على الأقل.</div></div>' +
        '<div class="field"><label for="confirm">تأكيد كلمة السر</label><input class="input" id="confirm" name="confirm" type="password" minlength="8" required autocomplete="new-password"></div>' +
        '<button class="btn btn-primary btn-block" type="submit">تغيير كلمة السر</button></form>' +
        '<p class="hint" style="margin-top:12px"><a href="' + homeFor(S.profile.role) + '">رجوع للوحة</a></p></div></div>'
    });
  };

  /* ------------------------------------------------------------ actions */
  ACTS.logout = async function () { await signOut(); };

  ACTS['pick-role'] = async function (el) {
    S.signupRole = el.dataset.role;
    render();
  };

  ACTS.forgot = async function (el, ev) {
    ev.preventDefault();
    openModal({
      title: 'استعادة كلمة السر',
      intro: 'هنبعتلك لينك على الإيميل تغيّر منه كلمة السر.',
      fields: [{ name: 'email', label: 'الإيميل', type: 'email', required: true }],
      submitLabel: 'ابعت اللينك',
      onSubmit: async (v) => {
        const { error } = await sb.auth.resetPasswordForEmail(v.email, {
          redirectTo: location.origin + location.pathname
        });
        if (error) throw error;
        toast('بعتنالك لينك على الإيميل');
      }
    });
  };

  document.addEventListener('submit', async function (e) {
    const form = e.target.closest('form[data-act]');
    if (!form) return;
    e.preventDefault();
    const act = form.dataset.act;
    const btn = form.querySelector('button[type=submit]');
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = '...'; }
    try {
      if (act === 'login') {
        const fd = new FormData(form);
        const { data, error } = await sb.auth.signInWithPassword({
          email: String(fd.get('email')).trim(), password: String(fd.get('password'))
        });
        if (error) throw error;
        await loadProfile();
        if (!S.profile) { toast('الحساب مالوش بروفايل، كلم الدعم', true); return; }
        location.hash = homeFor(S.profile.role);
        return;
      }
      if (act === 'change-password') {
        const fd = new FormData(form);
        const pw = String(fd.get('password'));
        if (pw !== String(fd.get('confirm'))) { toast('كلمتين السر مش متطابقين', true); return; }
        const { error } = await sb.auth.updateUser({ password: pw });
        if (error) throw error;
        toast('كلمة السر اتغيرت');
        form.reset();
        return;
      }
      if (act === 'signup') {
        const fd = new FormData(form);
        const email = String(fd.get('email')).trim();
        const password = String(fd.get('password'));
        const role = String(fd.get('role'));
        const { data, error } = await sb.auth.signUp({
          email, password,
          options: {
            data: { role, full_name: String(fd.get('full_name')).trim(), phone: String(fd.get('phone') || '').trim() },
            emailRedirectTo: location.origin + location.pathname
          }
        });
        if (error) throw error;
        if (data.session) {
          await loadProfile();
          location.hash = homeFor(S.profile ? S.profile.role : role);
        } else {
          document.getElementById('app').innerHTML = shell({
            body: '<div class="auth"><div class="card"><h2 style="font-size:19px">اتفضل فعّل حسابك</h2>' +
              '<p style="margin-top:8px">بعتنا رسالة تفعيل على <b>' + esc(email) + '</b>. افتحها واضغط اللينك، وبعدها ارجع سجّل دخول.</p>' +
              '<a class="btn btn-primary" style="margin-top:14px" href="#/login">تمام، هرجع أدخل</a></div></div>'
          });
        }
        return;
      }
      const fn = ACTS[act];
      if (fn) await fn(form);
    } catch (err) {
      fail(err);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || 'إرسال'; }
    }
  });

  document.addEventListener('click', async function (e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'FORM') return;
    const act = el.dataset.act;
    if (act === 'logout' || act === 'pick-role' || act === 'forgot') {
      if (act === 'forgot') e.preventDefault();
      ACTS[act](el, e);
      return;
    }
    if (ACTS[act]) {
      e.preventDefault();
      try { await ACTS[act](el, e); } catch (err) { fail(err); }
    }
  });

  /* --------------------------------------------------------------- boot */
  async function boot() {
    try { await loadProfile(); } catch (e) { console.error(e); }
    sb.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') { S.profile = null; S.user = null; }
    });
    window.addEventListener('hashchange', render);
    await render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
