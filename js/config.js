/* ==========================================================================
   生日网站 · 内容配置文件
   --------------------------------------------------------------------------
   想改文案、生日日期、名字、烟花彩蛋，只需要改这个文件，不用动 HTML / CSS。
   保存后刷新浏览器即可生效（建议同时修改 index.html 里的 <title> 和分享描述）。

   可用占位符（会自动替换，改一处全局生效）：
   {name} 昵称 · {date} 完整日期 · {dateShort} 短日期 · {time} 时间
   {n} 每几朵触发专属烟花 · {text} 专属烟花文字
   注意：祝福信 paragraphs 是正文文案，里面的“00”是藏头巧思，换昵称时可一并改写。
   ========================================================================== */

window.BIRTHDAY_CONFIG = {
  /* ---------- 寿星信息 ---------- */
  friend: {
    nickname: "00",              // 昵称，会出现在标题、徽章、信纸、彩蛋里
    dateLabel: "2026.12.30",     // 完整日期（展示用）
    dateShort: "12.30",          // 短日期（展示用）
    timeLabel: "00:00"           // 仪式感时间（展示用）
  },

  /* ---------- 页面基础信息 ---------- */
  meta: {
    title: "生日快乐，{name} ✦ 零点来信",
    description: "给 {name} 的生日祝福：一封零点送达的信、一场为你绽放的烟花。"
  },

  /* ---------- 入场惊喜动画 ---------- */
  intro: {
    enabled: true,               // 改为 false 可彻底关闭入场动画
    brand: "MIDNIGHT LETTER",
    eyebrow: "A LETTER SEALED AT MIDNIGHT",
    titleLines: ["有一份心意，", "只等零点交给你"],
    recipient: "收件人：{name} · 仅此一封，请亲手拆开",
    sealText: "HAPPY BIRTHDAY · {name} · MIDNIGHT LETTER · ",
    action: "轻触火漆印，拆开这封信",
    kbd: "或按 Enter 拆开",
    openingHint: "轻轻一触，惊喜正在赶来…",
    skip: "跳过动画",
    bottomLeft: "FROM · 一个永远为你撑腰的朋友",
    bottomRight: "{dateShort} · {time}",
    countLabel: "MIDNIGHT IS COMING",
    sequence: ["3", "2", "1", "00"],   // 点击火漆印后依次跳出的字符
    finalLabel: "零点已至 · 生日快乐"
  },

  /* ---------- 首屏 ---------- */
  hero: {
    eyebrow: "{dateShort} · {time} · MIDNIGHT EDITION",
    greetingPrefix: "亲爱的",
    titleLines: ["生日", "快乐"],
    lead: "愿新的一岁，你依然自由、明亮、被爱包围。今晚的星光和烟花，都为你而来。",
    primaryCta: "点亮一束烟花",
    secondaryCta: "收下这封来信",
    meta: [
      { label: "寿星", value: "{name}" },
      { label: "日期", value: "{dateShort}" },
      { label: "今日宜", value: "许愿 · 收礼物 · 被偏爱" }
    ],
    scrollHint: "向下，展开这封来信",
    badgeTop: "MIDNIGHT EDITION",
    badgeBottom: "EST. YOUR DAY",
    orbitText: "HAPPY BIRTHDAY · {name} · MIDNIGHT EDITION · ",
    badgeCta: "点一下徽章，会有小惊喜",
    badgeToast: "被你发现了 ✦ 这朵烟花，送给 {name}",
    firstFireworkToast: "第一朵烟花，为你点亮 ✦"
  },

  /* ---------- 跑马灯饰带（可自由增删词语） ---------- */
  ribbon: ["HAPPY BIRTHDAY", "零点快乐", "所愿皆成", "自在如风", "永远被爱", "万事胜意"],

  /* ---------- 逐字展示的祝福信 ---------- */
  letter: {
    eyebrow: "LETTER 01 · 见字如面",
    title: "写给你的信",
    subtitle: "这封信，会一个字一个字地写给你。",
    toLabel: "TO · {name}",
    issueLabel: "NO. 001 / MIDNIGHT MAIL",
    greeting: "亲爱的 {name}：",
    paragraphs: [
      "总觉得“00”是一个很妙的数字。它像零点，旧的故事轻轻合上，新的可能正要发生；也像一双认真看世界的眼睛，把平凡的日子看成了自己的风景。",
      "谢谢你出现在我的生活里。愿新的一岁，你依然保有自己的节奏：想去的地方都有好风景，认真许下的心愿都有回音，偶尔慢下来的傍晚也心安理得。",
      "新的一岁，不必事事完美，但要常常尽兴。愿你眼里有光，心中有海，脚下有路；愿你把日子过成自己喜欢的样子，也永远有人爱你本来的样子。",
      "零点已过，属于你的这一年，正式开场。"
    ],
    signature: "永远为你撑腰的朋友",
    dateLabel: "{date} · 零点",
    ps: "读完别急着走，今晚的夜空还为你留着一场烟花。",
    sealText: "{name}",
    typing: {
      charDelay: 36,         // 每个字的基础间隔（毫秒）
      jitter: 16,            // 随机抖动，让节奏更自然
      commaDelay: 90,        // 逗号、顿号后的停顿
      periodDelay: 190,      // 句号、问号、叹号后的停顿
      paragraphDelay: 360,   // 段落之间的停顿
      startDelay: 420        // 信纸进入视野后，开始书写的延迟
    },
    status: {
      typing: "正在书写…",
      done: "书写完成",
      skip: "直接展开全文",
      replay: "再读一遍"
    }
  },

  /* ---------- 夜空烟花互动区 ---------- */
  sky: {
    eyebrow: "MAKE A WISH · 今夜许愿",
    titleLines: ["把心愿说给", "夜空听"],
    lead: "轻触夜空，或选一句心愿，看它绽放成烟花。",
    hint: "轻触夜空，放一朵烟花",
    counterLabel: "已点亮",
    counterUnit: "朵烟花",
    finaleEvery: 3,                       // 每点亮几朵触发一次「专属烟花」彩蛋
    finaleHint: "每点亮 {n} 朵，就会有一场「{text}」专属惊喜",
    finaleText: "00",                     // 专属烟花拼出的字符
    finaleMessage: "彩蛋掉落 ✦ 「{text}」专属烟花已点亮",
    wishToast: "「{title}」已寄给夜空 ✦",
    clickMessages: [
      "接住这朵烟花，也接住这一年的好运 ✦",
      "愿望已寄出，正在派送中…",
      "夜空听见了你的心愿 ✦"
    ],
    // shape 可选：peony（牡丹）、ring（圆环）、willow（垂柳）、heart（爱心）
    // colors 可选：gold / cream / rose / roseDeep / lilac / sky / aqua
    wishes: [
      { no: "01", title: "平安喜乐", desc: "日子清透，事事顺遂", shape: "peony", colors: ["gold", "rose"] },
      { no: "02", title: "自在如风", desc: "想去哪里，就去哪里", shape: "willow", colors: ["sky", "gold"] },
      { no: "03", title: "万事胜意", desc: "所有期待，都有回音", shape: "heart", colors: ["rose", "lilac"] }
    ],
    eggButton: "拆开隐藏彩蛋"
  },

  /* ---------- 隐藏彩蛋弹窗 ---------- */
  egg: {
    badge: "SECRET GIFT · 隐藏彩蛋",
    title: "{name} 专属兑换券",
    subtitle: "没有期限，随时生效，请放心使用。",
    tickets: [
      { no: "01", tone: "gold", title: "一顿好吃的", desc: "你选地方，我买单，甜品另算。", tag: "永久有效" },
      { no: "02", tone: "rose", title: "一次说走就走", desc: "散步、看海、追日落，都算。", tag: "随时兑换" },
      { no: "03", tone: "lilac", title: "无条件站队一次", desc: "不用讲道理，我永远站你这边。", tag: "不限次数" }
    ],
    footnote: "* 最终解释权归 {name} 所有，欢迎随时撒娇兑换。",
    closeLabel: "收下彩蛋",
    toast: "恭喜发现隐藏彩蛋 ✦ 三张兑换券已放入口袋"
  },

  /* ---------- 页脚 ---------- */
  footer: {
    line: "愿这一年，以及今后的每一年，你都快乐。",
    meta: "HAPPY BIRTHDAY · {date} · {time}",
    madeBy: "Made with ♥ for {name}",
    replay: "重播入场动画",
    backToTop: "回到顶部"
  }
};
