/* منهاج — public teacher page (no login) */
(function () {
  'use strict';

  Views.public = async function (params) {
    const slug = params.slug;
    const { data: page, error } = await sb.from('teacher_pages').select('*').eq('slug', slug).eq('is_published', true).maybeSingle();
    if (error) throw error;
    if (!page) {
      return shell({ body: '<div class="card" style="margin-top:20px"><div class="empty"><span class="ico">🔍</span><b>الصفحة مش موجودة</b><p class="hint">يمكن اللينك غلط أو الصفحة مش منشورة.</p><a class="btn" style="margin-top:12px" href="#/">الرئيسية</a></div></div>' });
    }
    const [prof, courses] = await Promise.all([
      sb.from('profiles').select('id,full_name').eq('id', page.teacher_id).maybeSingle(),
      sb.from('courses').select('*, lessons(count)').eq('teacher_id', page.teacher_id).eq('is_published', true)
    ]);
    const name = prof.data ? prof.data.full_name : 'مدرس';
    const list = courses.data || [];
    let freeLessons = [];
    if (list.length) {
      const { data: fl } = await sb.from('lessons').select('id,title,course_id,duration_minutes').eq('is_free_preview', true).in('course_id', list.map(c => c.id));
      freeLessons = fl || [];
    }
    const wa = page.whatsapp ? 'https://wa.me/' + page.whatsapp.replace(/[^\d]/g, '') : null;

    const courseCards = list.map(c => {
      const n = c.lessons && c.lessons[0] ? c.lessons[0].count : 0;
      return '<div class="card course-card"><div class="card-head" style="margin-bottom:4px"><div class="grow"><h3>' + esc(c.title) + '</h3>' +
        '<small class="hint">' + num(n) + ' درس' + (c.grade ? ' · ' + esc(c.grade) : '') + '</small></div>' +
        '<span class="price">' + money(c.price) + '</span></div>' +
        '<p class="hint">' + esc(c.description || '') + '</p>' +
        '<a class="btn btn-primary btn-sm" href="#/signup" style="margin-top:8px">اشترك</a></div>';
    }).join('');

    return topbar({}) +
      '<div class="public-hero"><div class="wrap">' +
      '<span class="pill" style="background:rgba(255,255,255,.15);color:#fff">' + esc(page.subject || 'مدرس') + '</span>' +
      '<h1 style="margin-top:10px">' + esc(name) + '</h1>' +
      '<p>' + esc(page.headline || '') + '</p></div></div>' +
      '<main class="wrap">' +
      '<div class="card" style="margin-top:-18px;position:relative"><h3>عن المدرس</h3>' +
      '<p class="hint" style="margin-top:6px">' + esc(page.bio || '') + '</p>' +
      (wa ? '<a class="btn btn-primary btn-block" style="margin-top:12px" href="' + esc(wa) + '" target="_blank" rel="noopener">كلم المدرس على واتساب</a>' : '') +
      '</div>' +
      '<h2 style="margin:20px 0 10px;font-size:18px">الكورسات</h2>' +
      (courseCards || '<div class="card"><div class="empty">مفيش كورسات منشورة لسه</div></div>') +
      (freeLessons.length ? '<h2 style="margin:20px 0 10px;font-size:18px">دروس مجانية للمعاينة</h2><div class="card">' +
        freeLessons.map(l => '<div class="list-row"><span class="avatar">▶</span><span class="grow"><b>' + esc(l.title) + '</b>' +
          '<small>' + (l.duration_minutes ? num(l.duration_minutes) + ' دقيقة' : '') + '</small></span></div>').join('') + '</div>' : '') +
      '<div class="card" style="margin-top:16px;text-align:center"><h3>طالب عند ' + esc(name.split(' ').slice(-1)[0]) + '؟</h3>' +
      '<p class="hint" style="margin:6px 0 12px">ادخل بحسابك تشوف دروسك ودرجاتك.</p><a class="btn btn-primary" href="#/login">دخول</a></div>' +
      '</main><div class="footer-note">منهاج — منصة المدرسين</div>';
  };
})();
