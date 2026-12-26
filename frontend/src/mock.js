const dayOffset = (offset) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function createMockData() {
  return {
    tasks: [
      { id: 't1', title: '企画書の骨子をまとめる', category: 'プロジェクト', priority: 'high', due: dayOffset(0), done: false },
      { id: 't2', title: 'チームの進捗を確認する', category: 'チーム', priority: 'medium', due: dayOffset(0), done: false },
      { id: 't3', title: '参考資料を整理する', category: '個人', priority: 'low', due: dayOffset(1), done: false },
      { id: 't4', title: '今週の予定を確認する', category: '個人', priority: 'low', due: dayOffset(0), done: true },
    ],
    memos: [{ id: 'm1', title: 'アイデアメモ', body: 'タスクを小さなステップに分けて整理する。' }],
    communities: [{ id: 'c1', title: 'プロジェクトチーム', description: 'チームのタスクと情報を共有する場所' }],
    notifications: [{ id: 'n1', title: '今日のタスクを確認しましょう', read: false }],
  }
}
