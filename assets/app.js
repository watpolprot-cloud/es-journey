/* ES Journey · ตัวแสดงผลหน้าเว็บ (ไม่ต้องแก้ไฟล์นี้เมื่อเพิ่มสื่อหรืออัปเดตคะแนน) */
window.ESJ = window.ESJ || {};
(function (ESJ) {
  "use strict";
  ESJ.weekItems = {};
  ESJ.week = function (n, items) { ESJ.weekItems[n] = (items || []).filter(Boolean); };
  ESJ.scores = function (data) { ESJ.scoreData = data; };
  ESJ.worksheets = function (data) { ESJ.wsData = data; };

  var TYPE = {
    slides: "สไลด์", worksheet: "ใบงาน", sim: "สถานการณ์จำลอง", activity: "กิจกรรมออนไลน์",
    video: "วีดิทัศน์", link: "ลิงก์", doc: "เอกสาร", key: "เฉลย"
  };
  var C, S, $app;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function roomKey(r) { return r.replace("/", "-"); }
  function roomFromKey(k) { return k.replace("-", "/"); }
  function weekOf(code) { for (var i = 0; i < C.weeks.length; i++) if (C.weeks[i].task === code) return C.weeks[i].week; var t = taskOf(code); return t && t.week ? t.week : 99; }
  /* งานเก็บคะแนนเพิ่มในสัปดาห์เดียวกับงานหลัก (data/course.js tasks ที่มี week) เช่น E4M ในสัปดาห์ที่ 5 */
  function extraTasks(w) { return C.tasks.filter(function (t) { return t.week === w.week && t.code !== w.task; }); }
  /* งานไม่มีคะแนนที่แสดงเฉพาะส่ง/ไม่ส่ง (data/course.js checks) ที่ถึงกำหนดแล้ว */
  function checksDue() { var w = S ? S.asOfWeek : 0; return (C.checks || []).filter(function (k) { return k.week <= w; }); }
  function sent(st, code) { var v = st.done && st.done[code]; return v === 1 || v === true; }
  /* งานที่ห้องนี้มีผลตรวจแล้ว (มีนักเรียนในห้องส่งอย่างน้อย 1 คน = ครูสแกนส่งตรวจแล้ว)
     งานที่ห้องนั้นยังไม่มีผลตรวจเลย ไม่นับเป็น "ค้าง" และไม่นับในร้อยละ เพราะแต่ละห้องเรียนเร็วช้าต่างกัน
     และครูอาจยังไม่ได้สแกนส่งตรวจ (ครูสั่งอัปเดตเว็บถึงเรื่องล่าสุด 17 พ.ย. 2569) */
  var scanCache = {};
  function scannedIn(r) {
    if (scanCache[r]) return scanCache[r];
    var m = {};
    ((S && S.rooms[r]) || []).forEach(function (st) {
      Object.keys(st.done || {}).forEach(function (c) { var v = st.done[c]; if (v === 1 || v === true || v === "p") m[c] = true; });
    });
    return (scanCache[r] = m);
  }
  /* สัปดาห์ล่าสุดที่ห้องนี้ไปถึง = สัปดาห์ตามปฏิทิน หรือสัปดาห์ของงานที่ห้องนี้มีผลตรวจแล้ว (เลือกที่ไกลกว่า) */
  function latestWeekOf(r) {
    var w = Math.max(1, Math.min(20, calWeek() || 1)), m = scannedIn(r);
    C.tasks.forEach(function (t) { if (m[t.code]) w = Math.max(w, weekOf(t.code)); });
    return Math.min(20, w);
  }
  function checkCell(st, k, asOf) {
    return sent(st, k.code) ? '<span class="c ok">ส่ง</span>' : '<span class="c ' + (k.week === asOf ? "now" : "miss") + '">' + (k.week === asOf ? "ยังไม่ส่ง" : "ค้าง") + "</span>";
  }
  function taskOf(code) { for (var i = 0; i < C.tasks.length; i++) if (C.tasks[i].code === code) return C.tasks[i]; return null; }
  function unitOf(id) { for (var i = 0; i < C.units.length; i++) if (C.units[i].id === id) return C.units[i]; return null; }
  function itemsOf(w) { return ESJ.weekItems[w] || []; }

  /* ---------- ทีม (data/teams.js) ---------- */
  function teamOf(r) { return (ESJ.teams && ESJ.teams[r]) || null; }
  function teamImg(t, kind) { return "assets/img/teams/" + t.id + "-" + kind; }
  function patchImg(t, cls) { return '<img class="patch' + (cls ? " " + cls : "") + '" src="' + teamImg(t, "patch.webp") + '" alt="ตรา' + esc(t.name) + '">'; }
  /* พลังทีม = ร้อยละของงานที่ถึงกำหนดที่ทั้งห้องส่งแล้ว (สูตรเดียวกับความคืบหน้าห้องเดิม) */
  function roomPower(r) {
    var list = (S && S.rooms[r]) || [], due = 0, ok = 0;
    list.forEach(function (st) { var a = analyse(st, r); due += a.due; ok += a.ok; });
    /* ยังไม่มีงานเก็บคะแนนที่ถึงกำหนด (สัปดาห์ที่ 1) ใช้การลงทะเบียนนักบินแทน */
    if (!due && S && S.asOfWeek >= 1) { due = list.length; ok = list.filter(function (st) { return st.intro; }).length; }
    return { n: list.length, pct: due ? Math.round(ok * 100 / due) : 0 };
  }
  /* ระดับนักบินรายคน คิดจากจำนวนงานที่ส่งแล้ว */
  function levelOf(done) {
    var L = ESJ.levels || [{ min: 0, lv: 1, title: "นักบิน" }], cur = L[0], next = null;
    for (var i = 0; i < L.length; i++) { if (done >= L[i].min) { cur = L[i]; next = L[i + 1] || null; } }
    return { cur: cur, next: next };
  }

  /* สัปดาห์ปัจจุบันตามปฏิทิน: 0 = ก่อนเปิดภาค, 21 = หลังจบภาค */
  function calWeek() {
    if (C.forceWeek) return C.forceWeek;
    var p = C.startDate.split("-"), start = new Date(+p[0], +p[1] - 1, +p[2]);
    var d = Math.floor((new Date() - start) / 86400000);
    if (d < 0) return 0;
    return Math.min(21, Math.floor(d / 7) + 1);
  }
  function wkClass(w) {
    var u = w.task === "MID" || w.task === "FINAL" ? "ex" : "u" + w.unit;
    return u;
  }
  function taskLabel(w) {
    if (w.task === "MID") return "กลางภาค";
    if (w.task === "FINAL") return "ปลายภาค";
    return (w.task || "ปฐมนิเทศ") + extraTasks(w).map(function (t) { return " + " + t.code; }).join("");
  }
  function planetOf(w) {
    if (w.task === "MID") return "assets/img/planet-saturn.png";
    if (w.task === "FINAL") return "assets/img/planet-sun.png";
    if (!w.unit) return "assets/img/planet-moon.png";
    return unitOf(w.unit).planet;
  }

  /* ---------- คำนวณผลรายคน ---------- */
  function analyse(st, room) {
    var asOf = S.asOfWeek || 0, r = { half1: 0, half2: 0, due: 0, ok: 0, pending: [], future: 0, rows: [] }, sc = scannedIn(room);
    C.tasks.forEach(function (t) {
      var wk = weekOf(t.code), v = st.done && st.done[t.code], state;
      if (v === 1 || v === true) state = "ok";
      else if (v === "p") state = "part";
      else if (!sc[t.code]) state = wk <= asOf ? "wait" : "na";   /* ห้องนี้ยังไม่มีผลตรวจงานนี้ */
      else if (wk < asOf) state = "miss";
      else state = "now";   /* งานสัปดาห์นี้ หรืองานล่าสุดที่ห้องนี้ทำล่วงหน้า */
      if (state === "ok") { r[t.half === 1 ? "half1" : "half2"] += t.pts; }
      if (state === "ok" || state === "part" || state === "miss") r.due += 1;
      if (state === "ok") r.ok += 1;
      if (state === "miss" || state === "part") r.pending.push(t);
      if (state === "na" || state === "now" || state === "wait") r.future += t.pts;
      r.rows.push({ t: t, wk: wk, state: state });
    });
    var mid = st.mid ? st.mid.best : null, fin = st.final;
    r.mid = mid; r.fin = fin;
    var proj = r.half1 + r.half2 + r.future + (mid != null ? mid : C.risk.assumeMid) + (fin != null ? fin : C.risk.assumeFinal);
    r.total = r.half1 + r.half2 + (mid || 0) + (fin || 0);
    r.risk = r.pending.length > 0 && proj < C.risk.passLine;
    /* นับงานไม่มีคะแนน (00 ลงทะเบียน + checks เช่น ES00) ในร้อยละและสถานะด้วย (ครูแจ้ง 4 พ.ย. 2569)
       ค้าง = งานสัปดาห์ก่อนที่ยังไม่ส่ง · กำลังทำ = งานสัปดาห์นี้ที่ยังไม่ส่ง (นับในตัวหารด้วย) */
    r.extraMiss = []; r.nowOpen = 0;
    if (asOf >= 1) {
      r.due += 1;
      if (st.intro) r.ok += 1; else if (asOf > 1) r.extraMiss.push("00"); else r.nowOpen += 1;
    }
    checksDue().forEach(function (k) {
      r.due += 1;
      if (sent(st, k.code)) r.ok += 1; else if (k.week < asOf) r.extraMiss.push(k.code); else r.nowOpen += 1;
    });
    r.rows.forEach(function (rw) { if (rw.state === "now" && !(st.done && st.done[rw.t.code])) { r.due += 1; r.nowOpen += 1; } });
    r.missN = r.pending.length + r.extraMiss.length;
    r.pct = r.due ? Math.round(r.ok * 100 / r.due) : 0;
    return r;
  }
  var CELL = { ok: ["ok", "ส่ง"], part: ["part", "ไม่ครบ"], miss: ["miss", "ค้าง"], now: ["now", "กำลังทำ"], na: ["na", "–"], wait: ["na", "รอผลตรวจ"] };
  var STATE_TXT = { ok: "ส่งแล้ว", part: "ส่งแล้ว ยังไม่ครบทุกส่วน", miss: "ค้างส่ง", now: "งานล่าสุด ส่งได้เลย", na: "ยังไม่ถึงกำหนด", wait: "ห้องนี้ยังไม่มีผลตรวจ" };

  function sampleNote() {
    return S && S.sample ? '<div class="sample">ตอนนี้เป็นข้อมูลตัวอย่าง ชื่อนักเรียนเป็นชื่อสมมติ เพื่อดูหน้าตาเว็บเท่านั้น เมื่อเปิดภาคเรียนครูจะอัปเดตเป็นข้อมูลจริง</div>' : "";
  }
  function updatedNote() {
    return S ? '<p class="muted" style="font-size:14px;margin-top:10px">ข้อมูลการส่งงานอัปเดต ' + esc(S.updated) + (S.asOfWeek ? " · นับงานถึงสัปดาห์ที่ " + S.asOfWeek + " เฉพาะงานที่ห้องนั้นมีผลตรวจแล้ว" : "") + "</p>" : "";
  }

  /* ---------- ชิ้นส่วนที่ใช้ซ้ำ ---------- */
  function track(now) {
    var h = '<div class="track">';
    C.weeks.forEach(function (w) {
      var cls = wkClass(w) + (w.week === now ? " now" : (w.week < now ? " past" : ""));
      h += '<a class="' + cls + '" href="#/week/' + w.week + '" title="สัปดาห์ที่ ' + w.week + " " + esc(w.title) + '">' + w.week + "</a>";
    });
    return h + '</div><div class="track-legend"><span class="l1">หน่วย 1 โลกในเอกภพ</span><span class="l2">หน่วย 2 การเปลี่ยนแปลงภายในโลก</span><span class="l3">หน่วย 3 ลมฟ้าอากาศ</span><span class="l4">สอบ</span></div>';
  }
  function itemHTML(it, w) {
    var href = it.url || (it.file ? "weeks/w" + pad(w) + "/" + encodeURI(it.file) : "");
    var label = TYPE[it.type] || "สื่อ";
    var h = '<div class="item"><span class="t ' + esc(it.type) + '">' + esc(label) + (it.code ? " " + esc(it.code) : "") + "</span><div><b>" + esc(it.title) + "</b>";
    if (it.note) h += '<span class="n">' + esc(it.note) + "</span>";
    if (it.qr) h += '<br><img class="qr" src="weeks/w' + pad(w) + "/" + encodeURI(it.qr) + '" alt="QR code ' + esc(it.title) + '">';
    h += "</div>";
    h += href ? '<a class="btn" href="' + esc(href) + '" target="_blank" rel="noopener">เปิด</a>' : '<span class="btn off">เร็ว ๆ นี้</span>';
    return h + "</div>";
  }
  function itemsBlock(w) {
    var its = itemsOf(w);
    if (!its.length) return '<div class="empty">ครูกำลังเตรียมใบงานและสื่อของสัปดาห์นี้</div>';
    return '<div class="items">' + its.map(function (it) { return itemHTML(it, w); }).join("") + "</div>";
  }

  function latestLine(r) {
    var lw = latestWeekOf(r), w = C.weeks[lw - 1];
    return '<div style="margin-top:8px;font-size:14px">ภารกิจล่าสุด สัปดาห์ที่ ' + lw + " · " + esc(taskLabel(w)) + "</div>";
  }

  /* ---------- หน้า: ศูนย์ควบคุม ---------- */
  function pageHome() {
    var cw = calWeek(), show = Math.max(1, Math.min(20, cw || 1)), w = C.weeks[show - 1];
    var lead = cw === 0 ? "ภารกิจแรก (เปิดภาค 26 ต.ค. 2569)" : (cw > 20 ? "ภารกิจสุดท้าย" : "ภารกิจสัปดาห์นี้");
    var h = sampleNote();
    h += '<section class="hero"><img class="p1" src="assets/img/planet-earth.png" alt=""><img class="p2" src="assets/img/planet-moon.png" alt="">' +
      '<div class="kicker">' + esc(C.term) + " · " + esc(C.code) + "</div><h1>ES JOURNEY</h1>" +
      '<div class="sub">ภารกิจ 20 สัปดาห์ สำรวจโลกและอวกาศ</div>' +
      '<p class="meta">ทุกคนคือนักบินอวกาศ แต่ละห้องคือ 1 ทีม ครูคือศูนย์ควบคุมภารกิจ ทำใบงานทุกสัปดาห์ให้ครบเพื่อเพิ่มพลังทีม ภารกิจของเราไม่แข่งกัน แต่ไปถึงปลายทางด้วยกัน</p>' +
      '<span class="pill">' + (cw === 0 ? "นับถอยหลังสู่สัปดาห์ที่ 1" : cw > 20 ? "จบภาคเรียน" : "ตอนนี้ สัปดาห์ที่ " + cw + " จาก 20") + "</span>" +
      '<div class="dock">' + C.rooms.map(function (r) {
        var t = teamOf(r);
        return t ? '<a class="t-' + t.id + '" href="#/room/' + roomKey(r) + '">' + patchImg(t) + "<span><b>" + esc(t.name) + "</b><small>ม." + r + "</small></span></a>" : "";
      }).join("") + "</div>" +
      track(cw) + "</section>";

    h += '<div class="grid g2 sec" style="align-items:start">';
    h += '<section class="panel"><div class="kicker">' + lead + '</div><div class="now-card" style="margin-top:10px"><img src="' + planetOf(w) + '" alt="">' +
      '<div><div class="wk-no">สัปดาห์ที่ ' + w.week + " · " + esc(w.dates) + '</div><h2 style="font-size:24px;margin:4px 0 4px">' + esc(w.title) + '</h2><p class="muted" style="margin:0 0 8px;font-size:15px">' + esc(w.topic) + "</p>" +
      '<span class="code ' + wkClass(w) + '">' + esc(taskLabel(w)) + "</span>" +
      (taskOf(w.task) && taskOf(w.task).capstone ? ' <span class="cap">ภารกิจปลายทาง</span>' : "") +
      '<div style="margin-top:6px"><a href="#/week/' + w.week + '">ดูรายละเอียดสัปดาห์นี้</a></div></div></div>' + itemsBlock(w.week) + "</section>";

    h += '<div class="grid">';
    h += '<section class="panel"><div class="kicker">ประกาศจากศูนย์ควบคุม</div>' +
      (ESJ.site && ESJ.site.announce || []).map(function (a) { return '<div class="ann"><small>' + esc(a.date) + "</small><div>" + esc(a.text) + "</div></div>"; }).join("") + "</section>";
    h += '<section class="panel"><div class="kicker">ลิงก์ภารกิจ</div><div class="links" style="margin-top:10px">' +
      (ESJ.site && ESJ.site.links || []).map(function (l) {
        return '<div class="link-row"><div>' + esc(l.title) + "<small>" + esc(l.note) + "</small></div>" +
          (l.url ? '<a class="btn" href="' + esc(l.url) + '" target="_blank" rel="noopener">เปิด</a>' : '<span class="btn off">เร็ว ๆ นี้</span>') + "</div>";
      }).join("") + "</div></section>";
    h += "</div></div>";

    h += '<section class="sec"><div class="sec-h"><div><div class="kicker">3 TEAMS · 1 MISSION</div><h2>ทีมนักบิน 3 ทีม</h2></div><span class="muted">เลือกทีมของห้องตัวเอง เพื่อดูการส่งงานรายคนและการ์ดนักบินของตัวเอง</span></div><div class="grid g3 rooms teams">';
    C.rooms.forEach(function (r) {
      var t = teamOf(r), pw = roomPower(r);
      if (!t) {
        h += '<a href="#/room/' + roomKey(r) + '"><div class="rn">ม.' + r + '</div><div class="muted">' + esc(C.roomInfo[r]) + " · " + pw.n + " คน</div>" +
          '<div class="bar"><i style="width:' + pw.pct + '%"></i></div><div style="margin-top:6px;font-size:15px">ส่งงานแล้ว <b class="pct">' + pw.pct + "%</b> ของงานที่ถึงกำหนด</div></a>";
        return;
      }
      h += '<a class="team-card t-' + t.id + '" href="#/room/' + roomKey(r) + '"><div class="tc-art" style="background-image:url(' + teamImg(t, "banner.jpg") + ')">' + patchImg(t) + "</div>" +
        '<div class="tc-body"><div class="kicker">' + esc(t.en) + '</div><div class="tn">' + esc(t.name) + '</div><div class="muted">ห้อง ม.' + r + " · " + esc(t.field) + " · " + pw.n + " คน</div>" +
        '<div class="power-row"><span>พลังทีม</span><b class="pct">' + pw.pct + '%</b></div><div class="bar"><i style="width:' + pw.pct + '%"></i></div>' +
        '<small class="muted">ร้อยละของงานที่ถึงกำหนดที่ทั้งทีมส่งแล้ว</small>' + latestLine(r) + '<span class="go">เข้าฐานทีม</span></div></a>';
    });
    h += '</div><p class="muted" style="font-size:14px;margin:10px 0 0">ไม่มีการแข่งขันหรือจัดอันดับระหว่างทีม ทุกทีมมีเป้าหมายเดียวกันคือพลังทีม 100% ส่งครบทุกคน</p>' + updatedNote() + "</section>";
    return h;
  }

  /* ---------- หน้า: แผนที่ภารกิจ ---------- */
  function pageMap() {
    var cw = calWeek();
    var h = '<div class="sec-h"><div><div class="kicker">MISSION MAP · 20 WEEKS</div><h1 style="font-size:clamp(28px,5vw,40px)">แผนที่ภารกิจ 20 สัปดาห์</h1></div></div>' +
      '<p class="muted" style="margin-top:0">สัปดาห์ละ 3 คาบ : คาบคู่ทำใบงานหรือกิจกรรม 1 ชิ้น และคาบเดี่ยวสำหรับบรรยาย ทบทวน และตามงานค้าง · วันและคาบจริงเป็นไปตามตารางสอนของโรงเรียน</p>' + track(cw);
    var groups = [{ key: "u0", title: "เตรียมความพร้อม", en: "LAUNCH PREP", img: "assets/img/planet-moon.png", ws: [1] }];
    C.units.forEach(function (u) {
      groups.push({ key: "u" + u.id, title: "หน่วยที่ " + u.id + " " + u.name, en: u.en, img: u.planet,
        ws: C.weeks.filter(function (w) { return w.unit === u.id; }).map(function (w) { return w.week; }) });
    });
    groups.push({ key: "u0", title: "สอบปลายภาค", en: "FINAL · PROT EXAM", img: "assets/img/planet-sun.png", ws: [20] });
    groups.forEach(function (g) {
      h += '<section class="unit ' + g.key + '"><div class="unit-h"><img src="' + g.img + '" alt=""><div><div class="kicker">' + esc(g.en) + "</div><h2>" + esc(g.title) + '</h2></div></div><div class="path">';
      g.ws.forEach(function (n) {
        var w = C.weeks[n - 1], t = taskOf(w.task), cnt = itemsOf(n).length;
        h += '<a class="stop' + (n === cw ? " now" : n < cw ? " past" : "") + '" href="#/week/' + n + '">' +
          '<div class="wk">สัปดาห์<b>' + n + '</b></div><div><div class="tp"><b>' + esc(w.title) + '</b></div><div class="dt">' + esc(w.topic) + '</div><div class="dt">' + esc(w.dates) + (w.note ? " · " + esc(w.note) : "") + "</div></div>" +
          '<div class="side"><span class="code ' + wkClass(w) + '">' + esc(taskLabel(w)) + "</span>" + (t && t.capstone ? '<span class="cap">ภารกิจปลายทาง</span>' : "") +
          '<span class="cnt">' + (cnt ? "สื่อ " + cnt + " รายการ" : "รอสื่อ") + "</span></div></a>";
      });
      h += "</div></section>";
    });
    return h;
  }

  /* ---------- หน้า: สัปดาห์ ---------- */
  function pageWeek(n) {
    n = Math.max(1, Math.min(20, parseInt(n, 10) || 1));
    var w = C.weeks[n - 1], t = taskOf(w.task), u = unitOf(w.unit), cw = calWeek();
    var h = '<div class="panel"><div class="wk-head"><div><div class="kicker">' + (u ? esc(u.en) : w.task === "FINAL" ? "FINAL EXAM" : "LAUNCH PREP") + " · WEEK " + pad(n) + "</div>" +
      "<h1>สัปดาห์ที่ " + n + " : " + esc(w.title) + '</h1><p class="muted" style="margin:6px 0 0">' + esc(w.topic) + "</p>" + '<div style="margin-top:10px"><span class="code ' + wkClass(w) + '">' + esc(taskLabel(w)) + "</span> " +
      (t && t.capstone ? '<span class="cap">ภารกิจปลายทาง</span> ' : "") + (n === cw ? '<span class="cap">สัปดาห์นี้</span>' : "") + "</div></div>" +
      '<img src="' + planetOf(w) + '" alt=""></div><div class="facts">' +
      '<div class="fact"><small>วันที่</small>' + esc(w.dates) + "</div>" +
      '<div class="fact"><small>หน่วยการเรียนรู้</small>' + (u ? "หน่วยที่ " + u.id + " " + esc(u.name) : esc(w.note || "–")) + "</div>";
    if (t) {
      h += '<div class="fact"><small>งานเก็บคะแนน</small>' + esc(t.code) + " " + esc(t.title) + "</div>" +
        '<div class="fact"><small>ตัวชี้วัด · คะแนน</small>' + esc(t.kpi) + " · " + t.pts + " คะแนน</div>";
      extraTasks(w).forEach(function (x) {
        h += '<div class="fact"><small>งานเก็บคะแนนเพิ่ม</small>' + esc(x.code) + " " + esc(x.title) + " · " + x.pts + " คะแนน</div>";
      });
    } else if (w.task === "MID") {
      h += '<div class="fact"><small>สอบกลางภาค</small>ออนไลน์ 20 ข้อ 20 คะแนน หน่วยที่ 1 · ส่งแล้วเห็นเฉลยทันที สอบซ้ำได้ไม่จำกัด ใช้คะแนนสูงสุด</div>';
    } else if (w.task === "FINAL") {
      h += '<div class="fact"><small>สอบปลายภาค</small>PROT EXAM 20 ข้อ 30 นาที 20 คะแนน · ตัวชี้วัดปลายทาง 10 ตัว</div>';
    }
    h += "</div>";
    if (t) h += '<p class="muted" style="margin:14px 0 0;font-size:15px">' + (t.capstone ? "ภารกิจปลายทาง : ต้องทำให้ครบทุกส่วนจึงได้คะแนนเต็ม" : "ใบงานทั่วไป : ส่งงาน = ได้คะแนนเต็ม") + " · ส่งย้อนหลังได้ถึงวันสุดท้ายก่อนตัดสินผล ไม่หักคะแนน</p>";
    h += '</div><section class="sec"><div class="sec-h"><h2>ใบงานและสื่อการเรียนรู้</h2></div>' + itemsBlock(n) + "</section>";
    h += '<div class="pager">' + (n > 1 ? '<a class="btn ghost" href="#/week/' + (n - 1) + '">สัปดาห์ที่ ' + (n - 1) + "</a>" : "<span></span>") +
      '<a class="btn ghost" href="#/map">แผนที่ภารกิจ</a>' + (n < 20 ? '<a class="btn ghost" href="#/week/' + (n + 1) + '">สัปดาห์ที่ ' + (n + 1) + "</a>" : "<span></span>") + "</div>";
    return h;
  }

  /* ---------- หน้า: ห้องเรียน ---------- */
  var roomFilter = "all", roomQuery = "";
  function pageRoom(key) {
    var r = roomFromKey(key), list = (S && S.rooms[r]) || [];
    if (C.rooms.indexOf(r) < 0) return pageMissing();
    var asOf = S ? S.asOfWeek : 0;
    /* งานที่ยังไม่ถึงสัปดาห์ แต่มีนักเรียนในห้องส่งแล้ว (ครูให้ทำล่วงหน้า) ก็แสดงด้วย */
    /* แสดงเฉพาะงานที่ห้องนี้มีผลตรวจแล้ว (รวมงานที่ห้องนี้ทำล่วงหน้า) · งานที่ถึงสัปดาห์แล้วแต่ยังไม่มีผลตรวจ บอกไว้ใต้แถบความคืบหน้า */
    var sc = scannedIn(r), shown = C.tasks.filter(function (t) { return sc[t.code]; });
    var waiting = C.tasks.filter(function (t) { return !sc[t.code] && weekOf(t.code) <= asOf; });
    /* คะแนนกลางภาคแสดงเมื่อห้องนี้มีคะแนนขึ้นเว็บแล้ว ไม่ต้องรอ asOfWeek (22 ธ.ค. 2569) */
    var hasMid = asOf >= 9 || list.some(function (st) { return st.mid; }), midAt = S && S.midUpdated && S.midUpdated[r];
    var shownCodes = shown.map(function (t) { return t.code; });
    var A = list.map(function (st) { return { st: st, a: analyse(st, r) }; });
    var allDone = A.filter(function (x) { return !x.a.missN && !x.a.nowOpen; }).length;
    var pend = A.reduce(function (s, x) { return s + x.a.missN; }, 0);
    var risk = A.filter(function (x) { return x.a.risk; }).length;

    var tm = teamOf(r), h = sampleNote();
    if (tm) {
      var pw = roomPower(r);
      h += '<section class="team-hero" style="background-image:url(' + teamImg(tm, "banner.jpg") + ')"><div class="th-in">' + patchImg(tm) +
        '<div><div class="kicker">' + esc(tm.en) + " · CREW ROSTER</div><h1>" + esc(tm.name) + '</h1><div class="th-room">ห้อง ม.' + r + " · " + esc(C.roomInfo[r]) + " · ทีมประจำ" + esc(tm.field) + "</div>" +
        '<p class="motto">' + esc(tm.motto) + "</p></div></div>" +
        '<div class="power"><div class="power-row"><span>พลังทีม</span><b class="pct">' + pw.pct + '%</b></div><div class="bar big"><i style="width:' + pw.pct + '%"></i></div>' +
        "<small>ร้อยละของงานที่ถึงกำหนดที่ทั้งทีมส่งแล้ว เป้าหมายของทีมคือ 100% ช่วยกันเตือนเพื่อนในทีมให้ส่งครบ</small></div></section>";
    } else {
      h += '<div class="sec-h"><div><div class="kicker">CREW ROSTER · ' + esc(C.roomInfo[r]) + '</div><h1 style="font-size:clamp(28px,5vw,40px)">ห้อง ม.' + r + "</h1></div></div>";
    }
    var introOnly = !shown.length && asOf >= 1, introDone = list.filter(function (st) { return st.intro; }).length;
    h += '<div class="stats' + (tm ? " sec" : "") + '"><div class="stat"><b>' + list.length + '</b><small>นักบินในทีม</small></div>' +
      (introOnly ? '<div class="stat ok"><b>' + introDone + '</b><small>ลงทะเบียนนักบินแล้ว</small></div>' +
        '<div class="stat warn"><b>' + (list.length - introDone) + '</b><small>ยังไม่ได้ลงทะเบียน</small></div>' :
      '<div class="stat ok"><b>' + allDone + '</b><small>ส่งครบทุกงานที่ถึงกำหนด</small></div>' +
      '<div class="stat warn"><b>' + pend + '</b><small>งานค้างรวมทั้งห้อง</small></div>') +
      '<div class="stat err"><b>' + risk + '</b><small>เสี่ยงติด ร</small></div></div>';

    h += '<section class="sec"><div class="sec-h"><h2>ความคืบหน้าภารกิจของทีม</h2><span class="muted">ร้อยละของนักเรียนที่ส่งงานแล้ว · งานที่ส่งครบทุกคนจะขึ้นว่า "ครบทั้งทีม"</span></div><div class="mbars">';
    /* ลงทะเบียนนักบิน (แบบสอบถาม 00) ไม่มีคะแนน แสดงเฉพาะส่งแล้วหรือยัง */
    var introN = list.filter(function (st) { return st.intro; }).length, hasIntro = asOf >= 1 && list.length;
    if (hasIntro) {
      var ip = Math.round(introN * 100 / list.length), ifull = introN === list.length;
      h += '<div class="mbar' + (asOf === 1 ? " now" : "") + (ifull ? " full" : "") + '"><div class="row"><b>00 ลงทะเบียน</b><span>' + (ifull ? "ครบทั้งทีม" : introN + "/" + list.length) + '</span></div><div class="bar"><i style="width:' + ip + '%"></i></div></div>';
    }
    var chk = checksDue();
    chk.forEach(function (k) {
      var n = list.filter(function (st) { return sent(st, k.code); }).length, p = list.length ? Math.round(n * 100 / list.length) : 0, full = list.length && n === list.length;
      h += '<div class="mbar' + (k.week === asOf ? " now" : "") + (full ? " full" : "") + '"><div class="row"><b>' + k.code + "</b><span>" + (full ? "ครบทั้งทีม" : n + "/" + list.length) + '</span></div><div class="bar"><i style="width:' + p + '%"></i></div></div>';
    });
    if (!shown.length && !hasIntro && !chk.length) h += '<div class="empty">ยังไม่มีงานที่ถึงกำหนด</div>';
    shown.forEach(function (t) {
      var ok = list.filter(function (st) { var v = st.done && st.done[t.code]; return v === 1 || v === true; }).length;
      var p = list.length ? Math.round(ok * 100 / list.length) : 0, full = list.length && ok === list.length;
      h += '<div class="mbar' + (weekOf(t.code) >= asOf ? " now" : "") + (full ? " full" : "") + '"><div class="row"><b>' + t.code + "</b><span>" + (full ? "ครบทั้งทีม" : ok + "/" + list.length) + '</span></div><div class="bar"><i style="width:' + p + '%"></i></div></div>';
    });
    if (shown.length && list.length && list[0].mid !== undefined && hasMid) {
      var took = list.filter(function (st) { return st.mid; }).length, p2 = Math.round(took * 100 / list.length);
      h += '<div class="mbar"><div class="row"><b>กลางภาค</b><span>สอบแล้ว ' + took + "/" + list.length + '</span></div><div class="bar"><i style="width:' + p2 + '%"></i></div></div>';
    }
    h += "</div>";
    if (waiting.length) h += '<p class="muted" style="font-size:14px;margin:10px 0 0">ยังไม่มีผลตรวจของห้องนี้ : ' + waiting.map(function (t) { return esc(t.code); }).join(" ") + " · ขึ้นผลเมื่อครูสแกนส่งตรวจแล้ว ระหว่างนี้ยังไม่นับเป็นงานค้าง</p>";
    var lw = latestWeekOf(r), lwW = C.weeks[lw - 1];
    h += '<p style="font-size:15px;margin:10px 0 0">ภารกิจล่าสุดของทีม : <a href="#/week/' + lw + '">สัปดาห์ที่ ' + lw + " " + esc(lwW.title) + " (" + esc(taskLabel(lwW)) + ")</a></p>";
    h += "</section>";

    h += '<section class="sec"><div class="sec-h"><h2>การส่งงานรายคน</h2><span class="muted">เรียงตามเลขที่ คลิกชื่อเพื่อดูรายละเอียด</span></div>' +
      '<div class="tools" id="tools"><button class="chip" data-f="all">ทั้งหมด</button><button class="chip" data-f="pend">มีงานค้าง</button><button class="chip" data-f="risk">เสี่ยงติด ร</button>' +
      '<input class="search" id="q" type="search" placeholder="ค้นหาชื่อหรือเลขที่" value="' + esc(roomQuery) + '"></div>' +
      '<div class="tablewrap"><table class="roster"><thead><tr><th class="no">เลขที่</th><th class="nm">ชื่อ-นามสกุล</th>' +
      (hasIntro ? '<th class="' + (asOf === 1 ? "cur" : "") + '">ลงทะเบียน</th>' : "") +
      chk.map(function (k) { return '<th class="' + (k.week === asOf ? "cur" : "") + '">' + k.code + "</th>"; }).join("") +
      shown.map(function (t) { return '<th class="' + (weekOf(t.code) >= asOf ? "cur" : "") + '">' + t.code + "</th>"; }).join("") +
      (hasMid ? "<th>กลางภาค</th>" : "") + (introOnly ? "" : "<th>ส่งแล้ว</th><th>สถานะ</th>") + "</tr></thead><tbody id=\"rows\">";
    A.forEach(function (x) {
      var st = x.st, a = x.a;
      var miss = (hasIntro && !st.intro) || chk.some(function (k) { return !sent(st, k.code); });
      h += '<tr data-p="' + (a.pending.length || miss ? 1 : 0) + '" data-r="' + (a.risk ? 1 : 0) + '" data-s="' + esc(st.no + " " + st.name) + '"><td class="no">' + st.no + '</td><td class="nm"><a href="#/student/' + key + "/" + st.no + '">' + esc(st.name) + "</a></td>";
      if (hasIntro) h += "<td>" + (st.intro ? '<span class="c ok">ส่ง</span>' : '<span class="c ' + (asOf === 1 ? "now" : "miss") + '">' + (asOf === 1 ? "ยังไม่ส่ง" : "ค้าง") + "</span>") + "</td>";
      chk.forEach(function (k) { h += "<td>" + checkCell(st, k, asOf) + "</td>"; });
      a.rows.forEach(function (rw) {
        if (shownCodes.indexOf(rw.t.code) < 0) return;
        var c = CELL[rw.state];
        h += '<td><span class="c ' + c[0] + '">' + c[1] + "</span></td>";
      });
      if (hasMid) h += "<td>" + (st.mid ? st.mid.best : '<span class="c miss">ยังไม่สอบ</span>') + "</td>";
      if (introOnly) { h += "</tr>"; return; }
      h += '<td class="pct">' + a.pct + "%</td><td>" + (a.risk ? '<span class="risk">เสี่ยงติด ร</span>' : a.missN ? '<span class="c miss">ค้าง ' + a.missN + "</span>" : a.nowOpen ? '<span class="c now">กำลังทำ</span>' : '<span class="c ok">ครบ</span>') + "</td></tr>";
    });
    h += "</tbody></table></div>" +
      '<div class="legend"><span><span class="c ok">ส่ง</span> ส่งแล้ว</span><span><span class="c miss">ค้าง</span> ยังไม่ส่ง</span><span><span class="c part">ไม่ครบ</span> ภารกิจปลายทางยังไม่ครบทุกส่วน</span><span><span class="c now">กำลังทำ</span> งานสัปดาห์นี้หรืองานล่าสุดของทีม ยังไม่ส่ง</span></div>' +
      (hasIntro ? '<p class="muted" style="font-size:14px">ช่อง ลงทะเบียน คือภารกิจ 00 ลงทะเบียนนักบิน (แบบสอบถามรู้จักนักเรียน) ไม่มีคะแนน แต่ขอให้ทุกคนส่ง ครูจะใช้ข้อมูลนี้ออกแบบการสอนให้เหมาะกับห้อง</p>' : "") +
      (chk.length ? '<p class="muted" style="font-size:14px">ช่อง ' + chk.map(function (k) { return k.code; }).join(" ") + " คือ " + chk.map(function (k) { return esc(k.title); }).join(" · ") + " ไม่มีคะแนน แต่ขึ้นสถานะส่งแล้วหรือยัง ตามใบงานที่ครูสแกนให้ผู้ช่วยตรวจ AI</p>" : "") +
      (hasMid ? '<p class="muted" style="font-size:14px">ช่อง กลางภาค คือคะแนนสอบกลางภาคครั้งที่ได้สูงสุด เต็ม 20' + (midAt ? " ดึงจากระบบสอบเมื่อ " + esc(midAt) : "") + " สอบซ้ำได้ คะแนนที่ดีขึ้นจะแสดงเมื่อครูอัปเดตรอบถัดไป</p>" : "") +
      '<p class="muted" style="font-size:14px">ไม่มีการจัดอันดับ ตารางนี้ให้เพื่อนช่วยเตือนเพื่อนตามงาน ส่งย้อนหลังได้ทุกงานโดยไม่หักคะแนน</p>' + updatedNote() + "</section>";
    return h;
  }
  function bindRoom() {
    var tools = document.getElementById("tools"); if (!tools) return;
    function apply() {
      Array.prototype.forEach.call(tools.querySelectorAll(".chip"), function (b) { b.classList.toggle("on", b.getAttribute("data-f") === roomFilter); });
      var q = roomQuery.trim();
      Array.prototype.forEach.call(document.querySelectorAll("#rows tr"), function (tr) {
        var ok = (roomFilter === "all" || (roomFilter === "pend" && tr.getAttribute("data-p") === "1") || (roomFilter === "risk" && tr.getAttribute("data-r") === "1")) &&
          (!q || tr.getAttribute("data-s").indexOf(q) >= 0);
        tr.style.display = ok ? "" : "none";
      });
    }
    tools.addEventListener("click", function (e) { var f = e.target.getAttribute && e.target.getAttribute("data-f"); if (f) { roomFilter = f; apply(); } });
    document.getElementById("q").addEventListener("input", function (e) { roomQuery = e.target.value; apply(); });
    apply();
  }

  /* ---------- หน้า: รายคน ---------- */
  function pageStudent(key, no) {
    var r = roomFromKey(key), list = (S && S.rooms[r]) || [], st = null, idx = -1;
    for (var i = 0; i < list.length; i++) if (String(list[i].no) === String(no)) { st = list[i]; idx = i; }
    if (!st) return pageMissing();
    var a = analyse(st, r), circ = 2 * Math.PI * 80, off = circ * (1 - a.pct / 100), tm = teamOf(r);
    var doneN = a.rows.filter(function (rw) { return rw.state === "ok"; }).length, lv = levelOf(doneN);
    var lvPct = lv.next ? Math.round((doneN - lv.cur.min) * 100 / (lv.next.min - lv.cur.min)) : 100;
    var h = sampleNote() + '<div class="panel me player"><div class="pc-main">' + (tm ? patchImg(tm, "pc-patch") : "") + '<div><div class="callsign">นักบิน ES-' + r.replace("4/", "4") + "-" + pad(st.no) + (tm ? " · " + esc(tm.name) : "") + '</div><h1>' + esc(st.name) + '</h1><div class="muted">ห้อง ม.' + r + " เลขที่ " + st.no + " · " + esc(C.roomInfo[r]) + "</div>" +
      (S.asOfWeek >= 1 ? '<div style="margin-top:6px">' + (st.intro ? '<span class="c ok">ลงทะเบียนนักบินแล้ว</span>' : '<span class="c miss">ยังไม่ได้ลงทะเบียนนักบิน</span> <span class="muted">ทำแบบสอบถาม 00 จากลิงก์ภารกิจหน้าแรก</span>') +
        checksDue().map(function (k) { return " " + (sent(st, k.code) ? '<span class="c ok">ส่ง' + esc(k.title) + "แล้ว</span>" : '<span class="c miss">ยังไม่ส่ง' + esc(k.title) + "</span>"); }).join("") + "</div>" : "") +
      '<div class="lv"><span class="lv-no">LV.' + lv.cur.lv + "</span><b>" + esc(lv.cur.title) + "</b></div>" +
      '<div class="xp"><div class="bar"><i style="width:' + lvPct + '%"></i></div><small>ส่งงานแล้ว ' + doneN + " งาน" + (lv.next ? " · ส่งอีก " + (lv.next.min - doneN) + " งาน เลื่อนเป็น " + esc(lv.next.title) : " · ระดับสูงสุดแล้ว") + "</small></div>" +
      (a.risk ? '<p style="margin:12px 0 0"><span class="risk">เสี่ยงติด ร</span> <span class="muted">มีงานค้างและคะแนนรวมอาจไม่ถึง 70 รีบตามส่งงานได้เลย</span></p>' : "") + "</div></div>" +
      '<div class="ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="80" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="16"/>' +
      '<circle cx="100" cy="100" r="80" fill="none" stroke="url(#gr)" stroke-width="16" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
      '<defs><linearGradient id="gr"><stop offset="0" style="stop-color:var(--t1)"/><stop offset="1" style="stop-color:var(--t2)"/></linearGradient></defs></svg>' +
      '<div class="lbl"><b>' + a.pct + '%</b><small>ส่งแล้ว ' + a.ok + "/" + a.due + "<br>งานที่ถึงกำหนด</small></div></div></div>";

    h += '<section class="sec"><div class="sec-h"><h2>คะแนนสะสม</h2><span class="muted">4 ช่องตามที่กรอกในระบบของโรงเรียน</span></div><div class="grid g4 scores">' +
      '<div class="sc"><small>คะแนนเก็บก่อนกลางภาค</small><b>' + a.half1 + " <span>/ 30</span></b></div>" +
      '<div class="sc"><small>สอบกลางภาค (ครั้งที่ดีที่สุด)</small><b>' + (a.mid != null ? a.mid : "–") + " <span>/ 20</span></b>" + (st.mid ? '<small>สอบแล้ว ' + st.mid.tries + " ครั้ง</small>" : "<small>ยังไม่ได้สอบ</small>") + "</div>" +
      '<div class="sc"><small>คะแนนเก็บหลังกลางภาค</small><b>' + a.half2 + " <span>/ 30</span></b></div>" +
      '<div class="sc"><small>สอบปลายภาค</small><b>' + (a.fin != null ? a.fin : "–") + " <span>/ 20</span></b></div></div></section>";

    if (a.missN) {
      h += '<section class="sec todo"><h2 style="font-size:20px">งานที่ต้องตามส่ง ' + a.missN + " งาน</h2><ul>" +
        a.extraMiss.map(function (c) { var k = (C.checks || []).filter(function (x) { return x.code === c; })[0]; return "<li><b>" + c + "</b> " + (c === "00" ? "ลงทะเบียนนักบิน (แบบสอบถามรู้จักนักเรียน)" : esc(k ? k.title : "")) + ' <span class="muted">ไม่มีคะแนน แต่ต้องส่ง</span></li>'; }).join("") +
        a.pending.map(function (t) { return "<li><b>" + t.code + "</b> " + esc(t.title) + ' <a href="#/week/' + weekOf(t.code) + '">ดาวน์โหลดใบงาน</a></li>'; }).join("") +
        '</ul><div class="muted" style="font-size:15px">ส่งย้อนหลังได้ถึงวันสุดท้ายก่อนตัดสินผล ไม่หักคะแนน ไม่จำกัดครั้ง</div></section>';
    } else if (a.due && !a.missN && !a.nowOpen) {
      h += '<section class="sec done-all"><h2 style="font-size:20px;color:var(--ok)">ภารกิจครบทุกงานที่ถึงกำหนดแล้ว</h2><div class="muted">เดินทางต่อได้เลย นักบิน</div></section>';
    }

    h += wsSection(r, st);

    /* ข้อความจากศูนย์ควบคุม: จุดแข็ง + สิ่งที่ควรทำต่อ ของงานล่าสุด (ผู้ช่วยตรวจ AI ครูยืนยันแล้ว · ครูตกลง 13 ต.ค. 2569) */
    if (st.note && (st.note.strength || st.note.practice)) {
      var nt = st.note, ntT = C.tasks.filter(function (t) { return t.code === nt.code; })[0];
      h += '<section class="sec"><div class="sec-h"><h2>ข้อความจากศูนย์ควบคุม</h2><span class="muted">จากงาน ' + esc(nt.code) + (ntT ? " " + esc(ntT.title) : "") + "</span></div>" +
        (nt.strength ? '<p><b style="color:var(--ok)">จุดเด่น</b> ' + esc(nt.strength) + "</p>" : "") +
        (nt.practice ? "<p><b>ภารกิจต่อไป</b> " + esc(nt.practice) + "</p>" : "") +
        (nt.teacher ? "<p><b>ครูต้น</b> " + esc(nt.teacher) + "</p>" : "") + "</section>";
    }

    /* เหรียญภารกิจ: ครบทุกงานของหน่วย · ภารกิจปลายทางแต่ละชิ้น · สอบกลางภาค */
    var okOf = function (code) { var v = st.done && st.done[code]; return v === 1 || v === true; };
    var badges = C.units.map(function (u) {
      var ts = C.tasks.filter(function (t) { var w = C.weeks[weekOf(t.code) - 1]; return w && w.unit === u.id; });
      return { on: ts.length && ts.every(function (t) { return okOf(t.code); }), cls: "b-u" + u.id, name: "เหรียญหน่วยที่ " + u.id, sub: u.name + " ส่งครบ " + ts.length + " งาน" };
    });
    C.tasks.filter(function (t) { return t.capstone; }).forEach(function (t) {
      badges.push({ on: okOf(t.code), cls: "b-cap", name: "ภารกิจปลายทาง " + t.code, sub: t.title });
    });
    badges.push({ on: !!st.mid, cls: "b-ex", name: "ผ่านด่านกลางภาค", sub: "สอบกลางภาคออนไลน์แล้วอย่างน้อย 1 ครั้ง" });
    var got = badges.filter(function (b) { return b.on; }).length;
    h += '<section class="sec"><div class="sec-h"><h2>เหรียญภารกิจ</h2><span class="muted">ได้แล้ว ' + got + " จาก " + badges.length + ' เหรียญ</span></div><div class="badges">' +
      badges.map(function (b) {
        return '<div class="badge ' + b.cls + (b.on ? " on" : "") + '"><b>' + esc(b.name) + "</b><small>" + esc(b.sub) + '</small><span class="st">' + (b.on ? "ได้รับแล้ว" : "ยังไม่ปลดล็อก") + "</span></div>";
      }).join("") + "</div></section>";

    h += '<section class="sec"><div class="sec-h"><h2>บันทึกภารกิจ</h2></div>';
    C.units.forEach(function (u) {
      h += '<h3 style="margin:16px 0 8px;color:var(--' + u.color + ')">หน่วยที่ ' + u.id + " " + esc(u.name) + '</h3><div class="tasks">';
      a.rows.filter(function (rw) { return taskOf(rw.t.code) && C.weeks[rw.wk - 1].unit === u.id; }).forEach(function (rw) {
        var c = CELL[rw.state];
        h += '<div class="trow"><span class="code u' + u.id + '">' + rw.t.code + '</span><div class="tt">' + esc(rw.t.title) + (rw.t.capstone ? ' <span class="cap">ภารกิจปลายทาง</span>' : "") +
          "<small>สัปดาห์ที่ " + rw.wk + " · " + rw.t.pts + ' คะแนน</small></div><span class="c ' + c[0] + '">' + STATE_TXT[rw.state] + "</span></div>";
      });
      h += "</div>";
    });
    h += "</section>";
    var prev = list[idx - 1], next = list[idx + 1];
    h += '<div class="pager">' + (prev ? '<a class="btn ghost" href="#/student/' + key + "/" + prev.no + '">เลขที่ ' + prev.no + "</a>" : "<span></span>") +
      '<a class="btn ghost" href="#/room/' + key + '">กลับไปห้อง ม.' + r + "</a>" +
      (next ? '<a class="btn ghost" href="#/student/' + key + "/" + next.no + '">เลขที่ ' + next.no + "</a>" : "<span></span>") + "</div>" + updatedNote();
    return h;
  }

  /* ---------- ใบงานที่ส่ง : ลิงก์ไฟล์สแกนรายคนใน Google Drive (ครูสั่ง 21 พ.ย. 2569) ----------
     data/worksheets.js สร้างด้วย build_worksheet_links.py (เก็บนอก repo)
     k = รหัสงานที่มีไฟล์ · mode "gate" = ลิงก์เข้ารหัส AES-GCM ด้วยกุญแจ PBKDF2 จากเลขประจำตัว 5 หลัก
     นักเรียนพิมพ์เลขประจำตัวจึงเห็นลิงก์ของตัวเอง (เว็บไม่มีและไม่แสดงเลขประจำตัว) · mode "open" = f เป็นลิงก์ตรง */
  function wsEntry(r, no) { var d = ESJ.wsData; return (d && d.rooms && d.rooms[r] && d.rooms[r][String(no)]) || null; }
  function wsTitle(code) {
    var t = taskOf(code); if (t) return t.title;
    var k = (C.checks || []).filter(function (x) { return x.code === code; })[0];
    return k ? k.title : "";
  }
  function wsList(files) {
    var cnt = {}, idx = {};
    files.forEach(function (f) { cnt[f[0]] = (cnt[f[0]] || 0) + 1; });
    return '<div class="tasks">' + files.map(function (f) {
      idx[f[0]] = (idx[f[0]] || 0) + 1;
      var t = taskOf(f[0]), w = t ? C.weeks[weekOf(f[0]) - 1] : null;
      return '<div class="trow"><span class="code ' + (w ? "u" + w.unit : "u0") + '">' + esc(f[0]) + '</span><div class="tt">' + esc(wsTitle(f[0])) +
        (cnt[f[0]] > 1 ? "<small>ไฟล์ที่ " + idx[f[0]] + " จาก " + cnt[f[0]] + "</small>" : "") + "</div>" +
        '<a class="btn ghost" href="https://drive.google.com/file/d/' + encodeURIComponent(f[1]) + '/view" target="_blank" rel="noopener">ดูใบงาน</a></div>';
    }).join("") + "</div>";
  }
  function wsSection(r, st) {
    var e = wsEntry(r, st.no);
    if (!e || !e.k || !e.k.length) return "";
    var h = '<section class="sec" id="ws"><div class="sec-h"><h2>ใบงานที่ส่ง</h2><span class="muted">ไฟล์สแกนที่ผู้ช่วยตรวจ AI ตรวจแล้ว เปิดดูใน Google Drive</span></div>',
      foot = '<p class="muted ws-foot">ใบงานที่เพิ่งส่งจะขึ้นเมื่อครูอัปเดตเว็บครั้งถัดไป · บนใบงานมีเลขประจำตัวของเรา อย่าส่งลิงก์ต่อให้คนอื่น</p>';
    if (e.f) return h + wsList(e.f) + foot + "</section>";
    return h + '<div id="ws-body"><p class="ws-lead">มีใบงานสแกน ' + e.k.length + " งาน : " + e.k.map(esc).join(" · ") +
      '<br><span class="muted">พิมพ์เลขประจำตัวนักเรียน 5 หลัก (เลขเดียวกับที่ฝนบนใบงาน) เพื่อเปิดดูใบงานของตัวเอง</span></p>' +
      '<form class="tools ws-form" id="ws-form" autocomplete="off"><input class="search" id="ws-id" type="text" inputmode="numeric" maxlength="5" placeholder="เลขประจำตัว 5 หลัก" aria-label="เลขประจำตัวนักเรียน 5 หลัก">' +
      '<button class="btn" type="submit">เปิดดูใบงาน</button><label class="ws-rem"><input type="checkbox" id="ws-rem" checked> จำไว้ในเครื่องนี้</label></form>' +
      '<div id="ws-msg" class="ws-msg" role="status"></div></div>' + foot + "</section>";
  }
  function b64bytes(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function thaiDigits(s) { return String(s).replace(/[๐-๙]/g, function (c) { return String(c.charCodeAt(0) - 0x0E50); }); }
  function wsDecrypt(e, pid) {
    var cs = window.crypto && window.crypto.subtle;
    if (!cs || !window.TextEncoder || !window.Promise) return { then: function (ok, bad) { bad(new Error("nocrypto")); } };
    var iter = (ESJ.wsData && ESJ.wsData.iter) || 250000;
    return cs.importKey("raw", new TextEncoder().encode(pid), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return cs.deriveKey({ name: "PBKDF2", salt: b64bytes(e.s), iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    }).then(function (key) {
      return cs.decrypt({ name: "AES-GCM", iv: b64bytes(e.iv) }, key, b64bytes(e.c));
    }).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }
  function bindWs(r, no) {
    var form = document.getElementById("ws-form"), e = wsEntry(r, no);
    if (!form || !e) return;
    var body = document.getElementById("ws-body"), orig = body.innerHTML, store = "esj-ws-" + r + "-" + no, busy = false;
    function remember(v) { try { if (v) localStorage.setItem(store, v); else localStorage.removeItem(store); } catch (x) { /* โหมดส่วนตัว */ } }
    function msg(t) { var m = document.getElementById("ws-msg"); if (m) m.textContent = t; }
    function unlock(pid, keep, auto) {
      if (busy) return; busy = true; msg("กำลังเปิด...");
      wsDecrypt(e, pid).then(function (files) {
        busy = false;
        if (keep) remember(pid);
        body.innerHTML = wsList(files) + '<p class="ws-lock"><button class="chip" type="button" id="ws-lock">ปิดรายการและลืมเลขในเครื่องนี้</button></p>';
        document.getElementById("ws-lock").addEventListener("click", function () { remember(""); body.innerHTML = orig; bindWs(r, no); });
      }, function (err) {
        busy = false;
        if (auto) { remember(""); msg(""); return; }
        msg(err && err.message === "nocrypto" ? "เบราว์เซอร์นี้เปิดรายการไม่ได้ ลองเปิดเว็บด้วย Chrome หรือ Safari" : "เลขประจำตัวไม่ตรงกับนักบินคนนี้ ตรวจเลขแล้วลองใหม่อีกครั้ง");
      });
    }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var pid = thaiDigits(document.getElementById("ws-id").value).replace(/\D/g, "");
      if (pid.length !== 5) { msg("พิมพ์เลขประจำตัวให้ครบ 5 หลัก"); return; }
      unlock(pid, document.getElementById("ws-rem").checked, false);
    });
    var saved = null;
    try { saved = localStorage.getItem(store); } catch (x) { saved = null; }
    if (saved) unlock(saved, true, true);
  }

  /* ---------- หน้า: กติกา ---------- */
  function pageRules() {
    var grades = [["80–100", "4"], ["75–79", "3.5"], ["70–74", "3"], ["65–69", "2.5"], ["60–64", "2"], ["55–59", "1.5"], ["50–54", "1"], ["0–49", "0"]];
    return '<div class="kicker">MISSION RULES</div><h1 style="font-size:clamp(28px,5vw,40px)">กติกาภารกิจ</h1>' +
      '<section class="sec panel"><h2 style="font-size:22px;margin-bottom:12px">คะแนน 100 แบ่งเป็น 4 ช่อง</h2><div class="split">' +
      '<div style="flex:30;background:var(--violet)">เก็บก่อนกลางภาค<br>30</div><div style="flex:20;background:var(--gold)">กลางภาค<br>20</div>' +
      '<div style="flex:30;background:var(--orange)">เก็บหลังกลางภาค<br>30</div><div style="flex:20;background:var(--cyan)">ปลายภาค<br>20</div></div>' +
      '<ul class="rules"><li><b>ใบงานและกิจกรรมทั่วไป : ส่ง = ได้คะแนนเต็ม</b> สืบค้นจากแหล่งต่าง ๆ รวมถึง AI ได้ เพราะเป้าหมายคือได้อ่าน ได้คิด และได้เรียนรู้</li>' +
      "<li><b>ภารกิจปลายทาง 7 ชิ้น</b> (E6 E7 G4 G5 A3 A4 A5) ต้องทำให้ครบทุกส่วน และมีเพื่อนผู้ฟังลงชื่อ 2 คน จึงได้คะแนนเต็ม</li>" +
      "<li><b>ส่งย้อนหลังได้</b> ถึงวันสุดท้ายก่อนตัดสินผล ไม่หักคะแนน ไม่จำกัดครั้ง</li>" +
      "<li><b>สอบกลางภาค</b> ออนไลน์ 20 ข้อ (หน่วยที่ 1) กดส่งแล้วเห็นเฉลยละเอียดทันที สอบใหม่ได้ไม่จำกัด ใช้คะแนนครั้งที่สูงที่สุด</li>" +
      "<li><b>สอบปลายภาค</b> ระบบ PROT EXAM 20 ข้อ 30 นาที ผลสอบแก้ไขไม่ได้ทุกกรณี</li>" +
      "<li><b>ใบงานกระดาษ</b> 1 แผ่น 2 หน้า ต้องเขียนชื่อ ห้อง เลขที่ และเลขประจำตัว 5 หลักให้ครบทั้ง 2 หน้า (หน้า 1 ฝนเลข หน้า 2 เขียนเลข) ห้ามเขียนทับกรอบเทามุมขวาบน</li></ul></section>" +
      /* ผู้ช่วยตรวจ AI (ระบบกลาง AI ตรวจงาน · ครูตกลง 13 ต.ค. 2569) */
      '<section class="sec panel"><h2 style="font-size:22px">ผู้ช่วยตรวจ AI</h2><p class="muted" style="margin:6px 0 8px">ครูสแกนใบงานห้องละ 1 ไฟล์ทุกวัน ผู้ช่วยตรวจ AI อ่านหัวกระดาษทั้ง 2 หน้า แยกงานเข้าแฟ้มของแต่ละคน และดูว่าทำครบทุกส่วนหรือไม่ จากนั้นครูดูผลและยืนยันก่อนขึ้นเว็บ</p><ul class="rules">' +
      "<li><b>ไม่ตัดสินถูกผิด</b> ของใบงานทั่วไป เขียนส่งแล้วได้เต็ม ภารกิจปลายทางดูว่าครบทุกส่วนและมีผู้ฟังลงชื่อ 2 คน</li>" +
      "<li><b>ครูเป็นผู้ยืนยันทุกคะแนน</b> AI เป็นผู้ช่วยตรวจเท่านั้น แผ่นที่อ่านไม่ออกหรือไม่แน่ใจ ครูจะตรวจเอง คะแนนจึงอาจขึ้นช้ากว่าเพื่อน</li>" +
      "<li><b>เขียนให้อ่านออก</b> ใช้ปากกาหรือดินสอดำเข้ม ใช้ใบงานของจริง 1 คน 1 แผ่น ไม่เย็บรวม (ใบงานหายดาวน์โหลดจากเว็บ พิมพ์หน้า-หลัง)</li>" +
      "<li><b>ข้อความจากศูนย์ควบคุม</b> บนการ์ดนักบินคือจุดเด่นและภารกิจต่อไปจากงานล่าสุด เพื่อนเห็นได้ ไม่มีคะแนน และไม่เปรียบเทียบกับใคร</li></ul></section>" +
      '<div class="grid g2 sec" style="align-items:start"><section class="panel"><h2 style="font-size:22px">เกณฑ์ ร (รอการตัดสิน)</h2><ul class="rules">' +
      "<li>มีงานค้าง <b>และ</b> คะแนนรวมต่ำกว่า 70 → ได้ ร</li><li>ตามส่งงานครบแล้ว คำนวณคะแนนใหม่ ได้เกรดตามคะแนนจริง</li><li>มีงานค้างแต่คะแนนรวมตั้งแต่ 70 ขึ้นไป → ได้เกรดตามคะแนน</li>" +
      "<li>เวลาเรียนต้องไม่น้อยกว่าร้อยละ 80</li></ul>" +
      '<p class="muted" style="font-size:15px">ป้าย <span class="risk">เสี่ยงติด ร</span> บนเว็บเป็นการเตือนล่วงหน้า ขึ้นเมื่อมีงานค้างและคะแนนที่คาดว่าจะได้ (คิดกลางภาคและปลายภาคอย่างละ ' + C.risk.assumeFinal + " คะแนนถ้ายังไม่ได้สอบ) ต่ำกว่า " + C.risk.passLine + " ตามส่งงานแล้วป้ายจะหายไป</p></section>" +
      '<section class="panel"><h2 style="font-size:22px;margin-bottom:10px">เกณฑ์ระดับผลการเรียน</h2><table class="grade"><tr><th>คะแนน</th><th>เกรด</th></tr>' +
      grades.map(function (g) { return "<tr><td>" + g[0] + "</td><td>" + g[1] + "</td></tr>"; }).join("") + "</table></section></div>" +
      '<section class="sec panel"><h2 style="font-size:22px">ข้อมูลบนเว็บนี้</h2><p class="muted" style="margin:6px 0 0">แสดงเฉพาะเลขที่ ชื่อ-นามสกุล และสถานะการส่งงาน ไม่แสดงเลขประจำตัวนักเรียน ไม่มีรูปนักเรียน และไม่มีการจัดอันดับ · ใบงานสแกนของแต่ละคนอยู่ใน Google Drive ของครู ' + (ESJ.wsData && ESJ.wsData.mode === "gate" ? "เปิดจากหน้ารายคนได้เมื่อพิมพ์เลขประจำตัว 5 หลักของตัวเอง" : "กดปุ่ม ดูใบงาน ในหน้ารายคนเพื่อเปิดดูย้อนหลัง") + '</p></section>';
  }
  function pageMissing() {
    return '<div class="panel" style="text-align:center;padding:40px"><h1 style="font-size:28px">ไม่พบหน้านี้</h1><p class="muted">สัญญาณหาย ลองกลับไปที่ศูนย์ควบคุม</p><a class="btn" href="#/">ศูนย์ควบคุม</a></div>';
  }

  /* ---------- ตัวเลือกหน้า ---------- */
  function route() {
    var p = (location.hash || "#/").replace(/^#\/?/, "").split("/"), h, nav = p[0] || "home";
    if (!p[0]) h = pageHome();
    else if (p[0] === "map") h = pageMap();
    else if (p[0] === "week") { h = pageWeek(p[1]); nav = "map"; }
    else if (p[0] === "room") { h = pageRoom(p[1] || "4-8"); nav = "room/" + (p[1] || "4-8"); }
    else if (p[0] === "student") { h = pageStudent(p[1], p[2]); nav = "room/" + p[1]; }
    else if (p[0] === "rules") h = pageRules();
    else h = pageMissing();
    $app.innerHTML = h;
    /* หน้าทีมและหน้ารายคนใช้สีและลายพื้นของทีม */
    var tm = (p[0] === "room" || p[0] === "student") && teamOf(roomFromKey(p[1] || "4-8"));
    if (tm) document.body.setAttribute("data-team", tm.id); else document.body.removeAttribute("data-team");
    Array.prototype.forEach.call(document.querySelectorAll("#nav a"), function (a) { a.classList.toggle("on", a.getAttribute("data-r") === nav); });
    /* จอมือถือ: เลื่อนแถบเมนูให้เห็นเมนูที่เลือกอยู่ */
    var navEl = document.getElementById("nav"), onEl = navEl && navEl.querySelector("a.on");
    if (onEl && navEl.scrollWidth > navEl.clientWidth) navEl.scrollLeft += onEl.getBoundingClientRect().left - navEl.getBoundingClientRect().left - 16;
    if (p[0] === "room") bindRoom();
    if (p[0] === "student") bindWs(roomFromKey(p[1] || ""), p[2]);
    window.scrollTo(0, 0);
  }
  ESJ.start = function () {
    C = ESJ.course; S = ESJ.scoreData || { rooms: {}, asOfWeek: 0, updated: "-" };
    $app = document.getElementById("app");
    window.addEventListener("hashchange", route);
    route();
  };
})(window.ESJ);
