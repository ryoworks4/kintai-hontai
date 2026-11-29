/**
 * 勤怠システム — 返事の画面（担当＝矢作だけが使う・2026-11-24）
 *
 * 職員と代表が右下の吹き出しから送った質問を一覧で見て、返事を書く。
 * 担当の端末は、職員・代表の端末とは別に登録する（担当の登録コード・置き場の名前も別。同じブラウザで職員として
 * 登録していても混ざらない）。返事は同じ操作IDで送り直すと裏で1件にまとまる。
 * サーバーから来た文字は、必ず textContent で入れる（innerHTML を使わない）。
 */
(function () {
  if (埋め込まれていたら止める()) return;

  var 読み直しの間隔 = 5000;
  var 鍵 = 取り出す('担当のトークン');
  var 一覧 = null;          // 裏の「やりとりの一覧」
  var 選んだ = '';          // 開いているやりとりの職員ID
  var 読んでいる = false, 最後に読んだ = 0;
  var 番 = 0;               // 登録が変わるたびに増やす（前の登録の返事を使わない）
  var 下書き = {};          // 職員ID → 書きかけの返事
  var 送っている = null;    // 送れたか分からない返事（同じ操作IDで送り直す）
  var 送り中 = false, 一言 = '';
  var 画像の中身 = {};      // 発言ID:番号 → { url, 読んでいる, 読めない }

  要素('読み直す').addEventListener('click', function () { 読み込む(false); });
  要素('一覧へ戻る').addEventListener('click', function () { 選んだ = ''; 一言 = ''; 描く(); });
  要素('返事の文').addEventListener('input', function () { 下書き[選んだ] = 要素('返事の文').value; });
  要素('返事を送る').addEventListener('click', function () { 返事を送る(false); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && 鍵 && !送り中 && Date.now() - 最後に読んだ > 読み直しの間隔) 読み込む(false);
  });

  if (鍵) 読み込む(true); else 登録を出す('');

  function 一覧の形か(r) {
    return typeof r.返事待ち === 'number' && Array.isArray(r.やりとり) && r.やりとり.every(function (p) {
      return typeof p.職員ID === 'string' && typeof p.名前 === 'string' && typeof p.役割 === 'string' && typeof p.状態 === 'string' &&
          typeof p.返事待ち === 'boolean' && typeof p.最後の日時 === 'string' && Array.isArray(p.発言) && p.発言.every(発言の形か);
    });
  }

  function 読み込む(初めて) {
    if (!鍵 || 読んでいる) return;
    読んでいる = true;
    var 今の番 = 番;
    if (初めて) 画面を切り替える('読み込み中');
    else 要素('返事の状態').textContent = '読み込んでいます…';
    送り直しつきで送る({ 操作: 'やりとりの一覧', トークン: 鍵 }, 一覧の形か).then(function (結果) {
      if (今の番 !== 番) return;
      読んでいる = false;
      if (!結果.届いた) {
        状態を描く();
        知らせる('読み込めませんでした。電波のよい所で、もう一度ためしてください。', { 名前: 'もう一度', 押したら: function () { 読み込む(初めて); } });
        return;
      }
      if (!結果.応答.ok) { 断られた(結果.応答); return; }
      最後に読んだ = Date.now();
      知らせる(null);
      一覧 = 結果.応答;
      画面を切り替える('本体');
      要素('読み直す').hidden = false;
      描く();
    });
  }

  function 断られた(応答) {
    if (応答.コード !== '未登録') { 知らせる(応答.理由); return; }
    番++;
    鍵 = null; しまう('担当のトークン', null);
    一覧 = null; 選んだ = ''; 下書き = {}; 送っている = null; 送り中 = false; 一言 = ''; 読んでいる = false;
    Object.keys(画像の中身).forEach(function (k) { URLを返す(画像の中身[k].url); });
    画像の中身 = {};
    要素('読み直す').hidden = true;
    要素('返事の状態').textContent = '';
    登録を出す(応答.理由);
  }

  function 状態を描く() {
    要素('返事の状態').textContent = !一覧 ? '' : 一覧.返事待ち ? '返事待ち ' + 一覧.返事待ち + '人' : '返事待ちはありません';
  }

  function 選んだ人() {
    return 一覧 && 一覧.やりとり.filter(function (p) { return p.職員ID === 選んだ; })[0] || null;
  }

  function 描く() {
    if (!一覧) return;
    状態を描く();
    var 並び = 要素('一覧');
    並び.textContent = '';
    if (!一覧.やりとり.length) 並び.appendChild(作る('li', { class: 'muted small', text: 'まだ質問はありません。' }));
    一覧.やりとり.forEach(function (p) {
      var 最後 = p.発言[p.発言.length - 1];
      var b = 作る('button', { type: 'button', class: 'thread-item' + (p.職員ID === 選んだ ? ' on' : ''), 'aria-pressed': String(p.職員ID === 選んだ) }, [
        作る('span', { class: 'name', text: 名前の表示(p) }),
        p.返事待ち ? 作る('span', { class: 'pill wait', text: '返事待ち' }) : null,
        作る('span', { class: 'muted small last', text: 月日(p.最後の日時) + ' ' + 時分(p.最後の日時) + '　' + (最後 ? 一行に(最後) : '') })
      ]);
      b.addEventListener('click', function () { 選んだ = p.職員ID; 一言 = ''; 描く(); });
      並び.appendChild(作る('li', {}, [b]));
    });

    var 人 = 選んだ人();
    要素('やりとりの箱').hidden = !人;
    要素('一覧の箱').classList.toggle('picked', !!人);   // スマホでは、開いている間は一覧を隠す
    if (!人) return;
    要素('相手の名前').textContent = 名前の表示(人);
    var 列 = 要素('返事の列');
    列.textContent = '';
    人.発言.forEach(function (m) { 列.appendChild(発言の箱(人, m)); });

    var 待っている = !!送っている;
    var 文 = 要素('返事の文');
    文.value = 下書き[人.職員ID] || '';
    文.disabled = 待っている;
    var 送 = 要素('返事を送る');
    送.textContent = 送り中 ? '送っています…' : '送る';
    送.disabled = 待っている || 送り中;
    var 下 = 要素('返事の一言');
    下.textContent = 送っている && 送っている.職員ID !== 人.職員ID ? '前の返事が送れたか分かりません。' + 名前の表示(送り先(送っている)) + 'のやりとりを開いて「もう一度送る」を押してください。' : 一言;
    if (送っている && !送り中 && 送っている.職員ID === 人.職員ID) {
      var もう一度 = 作る('button', { type: 'button', class: 'btn', text: 'もう一度送る' });
      もう一度.addEventListener('click', function () { 返事を送る(true); });
      下.appendChild(作る('span', { text: ' ' }));
      下.appendChild(もう一度);
    }
  }

  function 送り先(依頼) {
    return (一覧 && 一覧.やりとり.filter(function (p) { return p.職員ID === 依頼.職員ID; })[0]) || { 名前: '', 役割: '', 状態: '' };
  }

  function 名前の表示(p) {
    return p.名前 + (p.役割 === '管理者' ? '（代表）' : '') + (p.状態 && p.状態 !== '在籍' ? '（' + p.状態 + '）' : '');
  }

  function 一行に(m) {
    var 文 = m.本文 ? m.本文.replace(/\s+/g, ' ') : '';
    if (!文 && m.画像の数) 文 = '画像 ' + m.画像の数 + '枚';
    return (m.向き === '返事' ? '矢作：' : '') + Array.from(文).slice(0, 40).join('') + (Array.from(文).length > 40 ? '…' : '');
  }

  function 発言の箱(人, m) {
    var 聞いた = m.向き === '聞く';
    var 箱 = 作る('div', { class: 'msg' + (聞いた ? '' : ' me') }, [
      作る('p', { class: 'who', text: (聞いた ? 人.名前 + (m.ページ ? '・' + m.ページ : '') : '矢作') + '　' + 月日(m.日時) + ' ' + 時分(m.日時) })
    ]);
    if (m.本文) 箱.appendChild(作る('p', { class: 'body', text: m.本文 }));
    for (var i = 0; i < m.画像の数; i++) 箱.appendChild(画像の欄(m.発言ID, i));
    return 箱;
  }

  function 画像の欄(発言ID, 番号) {
    var 中身 = 画像の中身[発言ID + ':' + 番号];
    if (中身 && 中身.url) return 作る('img', { class: 'msg-img', src: 中身.url, alt: '付いていた画像 ' + (番号 + 1) });
    var 文 = 中身 && 中身.読んでいる ? '画像を読み込んでいます…' : 中身 && 中身.読めない ? '画像を読めませんでした（もう一度押す）' : '画像 ' + (番号 + 1) + ' を見る';
    var b = 作る('button', { type: 'button', class: 'btn ghost img-btn', text: 文 });
    b.addEventListener('click', function () { 画像を読む(発言ID, 番号); });
    return b;
  }

  function 画像を読む(発言ID, 番号) {
    var キー = 発言ID + ':' + 番号, 今の番 = 番;
    var 中身 = 画像の中身[キー] = 画像の中身[キー] || {};
    if (!鍵 || 中身.読んでいる || 中身.url) return;
    中身.読んでいる = true; 中身.読めない = false;
    描く();
    送る({ 操作: '担当の画像を見る', トークン: 鍵, 発言ID: 発言ID, 番号: 番号 }, function (r) {
      return r.発言ID === 発言ID && r.番号 === 番号 && (r.種類 === 'image/jpeg' || r.種類 === 'image/png') && typeof r.中身 === 'string';
    }, 聞くの待ち時間).then(function (結果) {
      if (今の番 !== 番) return;
      中身.読んでいる = false;
      if (結果.届いた && 結果.応答.ok) 中身.url = base64からURL(結果.応答.種類, 結果.応答.中身);
      else 中身.読めない = true;
      描く();
    });
  }

  /** もう一度 = true は、送れたか分からなかった返事を同じ操作IDで送り直す（裏で1件にまとまる） */
  function 返事を送る(もう一度) {
    if (!鍵 || 送り中) return;
    var 依頼 = もう一度 ? 送っている : null;
    if (!依頼) {
      if (送っている || !選んだ) return;
      var 文 = (下書き[選んだ] || '').trim();
      if (!文) { 一言 = '返事を書いてから送ってください。'; 描く(); return; }
      依頼 = { 操作: '返事を送る', トークン: 鍵, 操作ID: 新しい操作ID(), 職員ID: 選んだ, 本文: 文 };
      送っている = 依頼;
    }
    送り中 = true;
    一言 = '送っています…';
    描く();
    var 今の番 = 番;
    送る(依頼, function (r) { return 発言の形か(r.発言); }).then(function (結果) {
      if (今の番 !== 番) return;
      送り中 = false;
      if (結果.届いた && 結果.応答.ok) {
        送っている = null;
        下書き[依頼.職員ID] = '';
        一言 = '送りました。相手が次に画面を開くと、右下の吹き出しに数字が付きます。';
        var 人 = 送り先(依頼);
        if (人.発言 && !人.発言.some(function (m) { return m.発言ID === 結果.応答.発言.発言ID; })) {
          人.発言.push(結果.応答.発言);
          if (人.返事待ち) { 人.返事待ち = false; 一覧.返事待ち = Math.max(0, 一覧.返事待ち - 1); }
        }
      } else if (結果.届いた && ['混雑', '内部'].indexOf(結果.応答.コード) < 0) {
        送っている = null;
        if (結果.応答.コード === '未登録') { 断られた(結果.応答); return; }
        一言 = 結果.応答.理由;
      } else {
        一言 = '送れたか分かりません。電波のよい所で「もう一度送る」を押してください。';
      }
      描く();
    });
  }

  /** 担当の登録コード（エディタの「登録コードを作る」がログに出したもの）で、この端末を登録する */
  function 登録を出す(前置き) {
    var 入れ物 = 要素('登録');
    入れ物.textContent = '';
    画面を切り替える('登録');
    知らせる(null);
    var トークン = 取り出す('担当の登録中のトークン');
    if (typeof トークン !== 'string' || !/^[0-9a-f]{64}$/.test(トークン)) トークン = 新しいトークン();
    var コード = 作る('input', { id: '担当のコードの欄', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '12', class: 'input code-input' });
    var 名前 = 作る('input', { id: '担当の端末名の欄', type: 'text', maxlength: '30', class: 'input' });
    名前.value = 端末名の見当();
    var ボタン = 作る('button', { type: 'submit', class: 'btn big', text: '登録する' });
    var 返事 = 作る('p', { class: 'reply', role: 'status', text: 前置き || '' });
    var 用紙 = 作る('form', { class: 'card', novalidate: '' }, [
      作る('h2', { text: '返事の画面を、この端末で使えるようにします' }),
      作る('p', { text: '担当の登録コード（英数字8文字）を入れてください。職員の登録コードとは別のものです。' }),
      作る('label', { for: '担当のコードの欄', class: 'field' }, [作る('span', { text: '担当の登録コード' }), コード]),
      作る('label', { for: '担当の端末名の欄', class: 'field' }, [作る('span', { text: 'この端末の名前（あとで見分けるため）' }), 名前]),
      ボタン, 返事
    ]);
    用紙.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!しまう('担当の登録中のトークン', トークン)) { 返事.textContent = 'この画面では登録を残せません（プライベートブラウズなど）。ふつうの画面で開き直してください。'; return; }
      ボタン.disabled = true;
      返事.textContent = '登録しています…';
      送り直しつきで送る({ 操作: '担当の登録', 登録コード: コード.value, 端末名: 名前.value, トークン: トークン }).then(function (結果) {
        ボタン.disabled = false;
        if (!結果.届いた) { 返事.textContent = '送れませんでした。電波のよい所で、もう一度押してください。'; return; }
        if (!結果.応答.ok) {
          if (結果.応答.コード === '未登録') {   // 前に登録して止めたトークンだった時は、新しいトークンで押し直してもらう
            トークン = 新しいトークン(); しまう('担当の登録中のトークン', null);
            返事.textContent = 'もう一度「登録する」を押してください。';
            return;
          }
          返事.textContent = 結果.応答.理由;
          return;
        }
        if (!しまう('担当のトークン', トークン)) { 返事.textContent = 'この画面では登録を残せません。ふつうの画面で開き直して、もう一度登録してください。'; return; }
        しまう('担当の登録中のトークン', null);
        鍵 = トークン;
        読み込む(true);
      });
    });
    入れ物.appendChild(用紙);
  }
})();
