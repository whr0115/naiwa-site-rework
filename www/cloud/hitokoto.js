/* 离线 APK 版首页一言：本地中文句池
 * 不再请求 hitokoto.cn，也不需要网络权限。
 * 全部为纯汉字句段（≥10 字），出处也只写中文。
 */
(function () {
  'use strict';
  var POOL = [
    ['山有木兮木有枝，心悦君兮君不知。', '越人歌'],
    ['路漫漫其修远兮，吾将上下而求索。', '屈原'],
    ['长风破浪会有时，直挂云帆济沧海。', '李白'],
    ['但愿人长久，千里共婵娟。', '苏轼'],
    ['落霞与孤鹜齐飞，秋水共长天一色。', '王勃'],
    ['海内存知己，天涯若比邻。', '王勃'],
    ['会当凌绝顶，一览众山小。', '杜甫'],
    ['春眠不觉晓，处处闻啼鸟。', '孟浩然'],
    ['采菊东篱下，悠然见南山。', '陶渊明'],
    ['举头望明月，低头思故乡。', '李白'],
    ['人生得意须尽欢，莫使金樽空对月。', '李白'],
    ['天生我材必有用，千金散尽还复来。', '李白'],
    ['不畏浮云遮望眼，自缘身在最高层。', '王安石'],
    ['问渠那得清如许，为有源头活水来。', '朱熹'],
    ['纸上得来终觉浅，绝知此事要躬行。', '陆游'],
    ['山重水复疑无路，柳暗花明又一村。', '陆游'],
    ['沉舟侧畔千帆过，病树前头万木春。', '刘禹锡'],
    ['莫听穿林打叶声，何妨吟啸且徐行。', '苏轼'],
    ['竹杖芒鞋轻胜马，一蓑烟雨任平生。', '苏轼'],
    ['回首向来萧瑟处，归去，也无风雨也无晴。', '苏轼'],
    ['衣带渐宽终不悔，为伊消得人憔悴。', '柳永'],
    ['昨夜西风凋碧树，独上高楼，望尽天涯路。', '晏殊'],
    ['众里寻他千百度，蓦然回首，那人却在灯火阑珊处。', '辛弃疾'],
    ['此情可待成追忆，只是当时已惘然。', '李商隐'],
    ['身无彩凤双飞翼，心有灵犀一点通。', '李商隐'],
    ['曾经沧海难为水，除却巫山不是云。', '元稹'],
    ['读书破万卷，下笔如有神。', '杜甫'],
    ['业精于勤荒于嬉，行成于思毁于随。', '韩愈'],
    ['千里之行，始于足下。', '老子'],
    ['知者不惑，仁者不忧，勇者不惧。', '论语'],
    ['三人行，必有我师焉。', '论语'],
    ['天行健，君子以自强不息。', '周易']
  ];

  function pick() {
    var box = document.getElementById('hitokoto-box');
    var text = document.getElementById('hitokoto-text');
    var from = document.getElementById('hitokoto-from');
    if (!box || !text) return;
    var idx = Math.floor(Math.random() * POOL.length);
    var line = POOL[idx];
    text.textContent = line[0];
    // 离线包里没有外部链接可跳，句子本身也不做成外链
    if (text.tagName === 'A') {
      text.removeAttribute('href');
      text.removeAttribute('target');
      text.style.cursor = 'default';
      text.title = '离线版 · 句子来自本地句池';
    }
    if (from) from.textContent = '—— ' + line[1];
    box.classList.remove('retry');
    box.setAttribute('title', '点一下换一句');
    if (!box.dataset.bound) {
      box.dataset.bound = '1';
      box.style.cursor = 'pointer';
      box.addEventListener('click', function () {
        var j = Math.floor(Math.random() * POOL.length);
        text.textContent = POOL[j][0];
        if (from) from.textContent = '—— ' + POOL[j][1];
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pick);
  else pick();
})();
