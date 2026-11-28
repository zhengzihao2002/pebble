/**
 * Strings for the redesigned shell UI, reached as d.ux.shell.<key>.
 *
 * Kept in its own file (mounted under `ux` in en.ts / zh.ts) so each area's
 * new text lives beside the others without editing the two big dictionaries.
 * Same rules as en.ts: labels only - never a stored or compared value - and
 * {braces} for interpolation through t(). The Chinese object is typed as the
 * English one, so a missing translation is a compile error.
 */
export const shellEn = {
  // Sidebar group captions (navItems.ts NAV_GROUPS).
  groupOverview: 'Overview',
  groupUnderstand: 'Understand',
  groupPlan: 'Plan',
  // Header subtitles. Accounts are user-defined now, so Transactions no
  // longer names two fixed ones.
  subtitleTransactions: 'Every account, in one ledger',
  subtitleAccount: 'Profile, sign-in and security',
  // Command palette.
  legendMove: 'move',
  legendOpen: 'open',
  legendClose: 'close',
  matchedAmount: 'Amount match',
  emptyHint: 'Try a page name, a category, or an amount like 42.50.',
  // Find & replace in the search bar (FindReplacePanel).
  replace: {
    toggle: 'Find & replace',
    findPlaceholder: 'Find in titles and descriptions…',
    withLabel: 'Replace with',
    withPlaceholder: 'New text (leave empty to remove the found text)',
    scopeLabel: 'Where to look',
    scopeBoth: 'Both',
    scopeTitles: 'Titles',
    scopeDescriptions: 'Descriptions',
    matchCase: 'Match case',
    enterFind: 'Type the text to find in the search field above.',
    tooLongInput: 'The text to find can be up to {max} characters.',
    noMatchBoth: 'No titles or descriptions contain that text.',
    noMatchTitle: 'No titles contain that text.',
    noMatchDescription: 'No descriptions contain that text.',
    matches: '{count} transactions',
    matchesOne: '1 transaction',
    skippedEmptyTitle: '{count} skipped: they would be left without a title.',
    skippedTooLong: '{count} skipped: the result would be too long.',
    showingFirst: 'Showing the first {shown} of {count}. Every selected transaction is changed.',
    emptied: '(removed)',
    apply: 'Replace in {count} transactions',
    applyOne: 'Replace in 1 transaction',
    confirm: 'Confirm: change {count} transactions',
    confirmOne: 'Confirm: change 1 transaction',
    cancel: 'Cancel',
    applying: 'Replacing…',
    done: 'Updated {count} transactions.',
    doneOne: 'Updated 1 transaction.',
    doneSkipped: '{count} had changed meanwhile and were left alone.',
  },
  // Phone bar sheets.
  moreTitle: 'More pages',
  addTitle: 'Add',
  // Add transaction dialog.
  today: 'Today',
  yesterday: 'Yesterday',
  quickCategories: 'Quick picks',
  // Route error.
  goDashboard: 'Go to Dashboard',
};

export const shellZh: typeof shellEn = {
  // Not 概览 / 分析: those are the names of pages inside the groups.
  groupOverview: '账目',
  groupUnderstand: '复盘',
  groupPlan: '规划',
  subtitleTransactions: '所有账户，一本账',
  subtitleAccount: '个人资料、登录与安全',
  legendMove: '移动',
  legendOpen: '打开',
  legendClose: '关闭',
  matchedAmount: '金额匹配',
  emptyHint: '试试页面名称、分类，或像 42.50 这样的金额。',
  replace: {
    toggle: '查找并替换',
    findPlaceholder: '在标题和描述中查找…',
    withLabel: '替换为',
    withPlaceholder: '新文字（留空则删除查找到的文字）',
    scopeLabel: '查找范围',
    scopeBoth: '全部',
    scopeTitles: '标题',
    scopeDescriptions: '描述',
    matchCase: '区分大小写',
    enterFind: '请在上方搜索框中输入要查找的文字。',
    tooLongInput: '查找的文字最多 {max} 个字符。',
    noMatchBoth: '没有标题或描述包含该文字。',
    noMatchTitle: '没有标题包含该文字。',
    noMatchDescription: '没有描述包含该文字。',
    matches: '{count} 笔交易',
    matchesOne: '1 笔交易',
    skippedEmptyTitle: '已跳过 {count} 笔：替换后会没有标题。',
    skippedTooLong: '已跳过 {count} 笔：替换后内容过长。',
    showingFirst: '显示前 {shown} 笔，共 {count} 笔。所有已选交易都会被修改。',
    emptied: '（已删除）',
    apply: '替换 {count} 笔交易',
    applyOne: '替换 1 笔交易',
    confirm: '确认：修改 {count} 笔交易',
    confirmOne: '确认：修改 1 笔交易',
    cancel: '取消',
    applying: '正在替换…',
    done: '已更新 {count} 笔交易。',
    doneOne: '已更新 1 笔交易。',
    doneSkipped: '其中 {count} 笔在此期间已被修改，未作改动。',
  },
  moreTitle: '更多页面',
  addTitle: '添加',
  today: '今天',
  yesterday: '昨天',
  quickCategories: '常用分类',
  goDashboard: '返回概览',
};
