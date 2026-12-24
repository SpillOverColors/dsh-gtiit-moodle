/**
 * Turn GTIIT Moodle's structured analytics into a concise, non-sensitive
 * learning brief for Vibe Study. Only course titles, grade percentages and
 * learning-gap descriptions are included; Moodle tokens, credentials and
 * free-form submission files never enter this message.
 */
function clean(value, limit = 180) {
  const text = String(value === null || value === undefined ? '' : value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > limit ? text.slice(0, Math.max(0, limit - 1)) + '…' : text
}

function percent(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number * 10) / 10 + '%' : '暂无已公布数据'
}

function replyLanguage(language, { lecture = false } = {}) {
  if (language === 'chinese') return lecture
    ? '请用中文生成一份完整、可自学的讲义。'
    : '请用中文讲解、提问并组织后续练习。'
  if (language === 'bilingual') return lecture
    ? '请生成中英双语对照的完整讲义：每个关键概念、推导和例题先给英文，再给中文解释，专业术语保留英文。'
    : '请用中英双语讲解：关键概念、推导和提问先给英文，再给中文解释，专业术语保留英文。'
  return lecture
    ? 'Please write the complete lecture in English, with clear structure, worked examples, and practice questions.'
    : 'Please explain, ask questions, and organise follow-up practice in English (the student may write in another language).'
}

export function buildVibeLearningIntent(analytics, language = 'english') {
  const data = analytics && typeof analytics === 'object' ? analytics : {}
  const summary = data.summary && typeof data.summary === 'object' ? data.summary : {}
  const lines = []
  lines.push('我是 GTIIT（广东以色列理工学院）的学生。我想用 Vibe Study 针对当前 GTIIT Moodle 学情开展一次有重点的学习。')
  if (summary.average !== null && summary.average !== undefined) {
    lines.push(
      '当前概况：已公布评分项平均得分率 ' + percent(summary.average) +
      '，已公布 ' + (Number(summary.gradedCount) || 0) + ' 项，尚未公布 ' + (Number(summary.pendingCount) || 0) +
      ' 项，缺交或草稿 ' + (Number(summary.missingCount) || 0) + ' 项，高风险缺口 ' + (Number(summary.highCount) || 0) + ' 项。'
    )
  } else {
    lines.push('当前概况：Moodle 暂未返回可用的已公布成绩；请先结合下方提交状态帮助我制定可执行的学习计划。')
  }
  if (data.termLabel) lines.push('学期：' + clean(data.termLabel, 80) + '。')
  const courses = Array.isArray(data.courses) ? data.courses.slice() : []
  courses.sort((left, right) => {
    const a = left && left.average !== null && left.average !== undefined ? Number(left.average) : Number.POSITIVE_INFINITY
    const b = right && right.average !== null && right.average !== undefined ? Number(right.average) : Number.POSITIVE_INFINITY
    return a - b
  })
  const blocks = []
  for (const report of courses) {
    if (!report || typeof report !== 'object') continue
    const gaps = Array.isArray(report.gaps) ? report.gaps : []
    const assignments = Array.isArray(report.assignments) ? report.assignments : []
    const missing = assignments.filter((item) => item && (item.state === 'missing' || item.state === 'draft'))
    if (gaps.length === 0 && missing.length === 0 && (report.average === null || report.average === undefined)) continue
    const parts = []
    parts.push(
      clean(report.name, 100) + '（平均得分率 ' + percent(report.average) +
      '；已公布 ' + (Number(report.gradedCount) || 0) + ' 项，缺交或草稿 ' + (Number(report.missingCount) || 0) + ' 项）'
    )
    if (gaps.length > 0) {
      parts.push('薄弱点：' + gaps.slice(0, 6).map((gap) => {
        const title = clean(gap && gap.title, 100)
        const detail = clean(gap && gap.detail, 280)
        return (gap && gap.severity === 'high' ? '[优先] ' : '[巩固] ') + title + (detail && detail !== title ? '：' + detail : '')
      }).join('；'))
    }
    if (missing.length > 0) {
      parts.push('待补交：' + missing.slice(0, 4).map((item) => {
        const due = item && item.dueDate ? new Date(Number(item.dueDate) * 1000).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) : ''
        return clean(item && item.name, 100) + (due ? '（截止 ' + due + '）' : '')
      }).join('；'))
    }
    if (report.nextDeadline) {
      const next = new Date(Number(report.nextDeadline) * 1000)
      if (!Number.isNaN(next.getTime())) {
        parts.push('下一项截止：' + next.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }))
      }
    }
    blocks.push('- ' + parts.join('。'))
    if (blocks.length >= 8) break
  }
  if (blocks.length > 0) {
    lines.push('按平均得分率从低到高排列的课程线索：')
    lines.push(blocks.join('\n'))
  }
  const strengths = Array.isArray(data.strengths) ? data.strengths.slice(0, 5) : []
  if (strengths.length > 0) {
    lines.push('相对优势：' + strengths.map((item) => clean(item && item.name, 100) + ' ' + percent(item && item.percentage)).join('；') + '。')
  }
  lines.push('请先简短确认我的学习目标、可用时间和偏好，再基于以上证据说明优先级，并把可执行计划落到 Vibe Study 的学习大纲与后续练习中。请不要把未公布成绩当作零分。' + replyLanguage(language))
  return lines.join('\n')
}

/**
 * Hand a subscribed, already-downloaded folder to Vibe Study. Only course /
 * folder titles and the local relative paths are included; Moodle credentials
 * are deliberately absent.
 */
export function buildDownloadedFolderIntent({ courseName, title, kind = 'folder', files = [] } = {}, language = 'english') {
  const list = (Array.isArray(files) ? files : []).filter((file) => file && typeof file === 'object')
  const names = list.slice(0, 35).map((file) => {
    const label = clean(file.name, 150) || '未命名资料'
    const relative = clean(String(file.relativePath || file.path || '').replace(/[?#].*$/, ''), 260)
    return relative ? '- ' + label + '（' + relative + '）' : '- ' + label
  })
  const lines = []
  lines.push('我是 GTIIT（广东以色列理工学院）的学生。请带我用已下载的课程资料开始一次 Vibe Study 学习。')
  lines.push('课程：' + (clean(courseName, 100) || '未识别课程'))
  lines.push((kind === 'assignment' ? '已提交作业/资料：' : kind === 'section' ? '章节资料：' : '文件夹：') + (clean(title, 140) || '未命名资料'))
  if (list.length > 0) {
    lines.push('资料位置（本机绝对路径，可直接读取）：')
    lines.push(names.join('\n'))
    if (list.length > names.length) lines.push('……另有 ' + (list.length - names.length) + ' 个文件。')
  }
  lines.push('请先通读并汇总这批资料：列出核心概念、公式或论证、易错点，以及我下一步最该学的内容；若资料较多，请先说明范围再逐步展开。随后利用 Vibe Study 把这些内容组织成可学习的大纲/练习。不要把文件中没有出现的细节当成事实；无法读取文件时请直接说明。' + replyLanguage(language))
  return lines.join('\n')
}

/**
 * Hand only the files the student checked to Vibe Study. Material from
 * different courses/subscription units stays grouped, and each entry still
 * contains only a label plus a local relative path.
 */
export function buildSelectedMaterialsIntent({ groups = [] } = {}, language = 'english') {
  const cleanGroups = (Array.isArray(groups) ? groups : [])
    .filter((group) => group && typeof group === 'object')
    .map((group) => ({
      courseName: group.courseName,
      title: group.title,
      kind: group.kind,
      files: (Array.isArray(group.files) ? group.files : []).filter((file) => file && typeof file === 'object'),
    }))
    .filter((group) => group.files.length > 0)
    .slice(0, 30)
  if (cleanGroups.length === 0) return ''
  if (cleanGroups.length === 1) return buildDownloadedFolderIntent(cleanGroups[0], language)
  const lines = []
  lines.push('我是 GTIIT（广东以色列理工学院）的学生。请带我用我在 GTIIT 插件里勾选并已下载的课程资料开始一次 Vibe Study 学习。')
  lines.push('以下只列出我本次勾选的资料；未勾选、未订阅或尚未下载的文件不在范围内。')
  let remaining = 80
  for (const group of cleanGroups) {
    lines.push('')
    lines.push('课程：' + (clean(group.courseName, 100) || '未识别课程'))
    lines.push((group.kind === 'assignment' ? '已提交作业/资料：' : group.kind === 'section' ? '章节资料：' : '文件夹：') + (clean(group.title, 140) || '未命名资料'))
    const shown = group.files.slice(0, Math.min(35, remaining))
    if (shown.length > 0) {
      lines.push('资料位置（本机绝对路径，可直接读取）：')
      for (const file of shown) {
        const label = clean(file.name, 150) || '未命名资料'
        const relative = clean(String(file.relativePath || file.path || '').replace(/[?#].*$/, ''), 260)
        lines.push('- ' + label + (relative ? '（' + relative + '）' : ''))
      }
      if (group.files.length > shown.length) lines.push('……本组另有 ' + (group.files.length - shown.length) + ' 个已下载文件未逐条列出。')
    }
    remaining -= shown.length
    if (remaining <= 0) break
  }
  lines.push('请先通读并汇总勾选的这批资料：列出核心概念、公式或论证、易错点，以及我下一步最该学的内容；若资料较多，请先说明范围再逐步展开。随后利用 Vibe Study 把这些内容组织成可学习的大纲/练习。不要把文件中没有出现的细节当成事实；无法读取文件时请直接说明。' + replyLanguage(language))
  return lines.join('\n')
}

/**
 * A direct, in-conversation lecture request for DeepSeek Harness. Unlike the
 * Vibe Study handoff this does not enter a learning workflow or touch an
 * existing outline; the host sends it as a normal user message to this DSH
 * conversation so the model answers with a standalone lecture.
 */
export function buildNativeLectureIntent({ groups = [], language = 'bilingual' } = {}) {
  const cleanGroups = (Array.isArray(groups) ? groups : [])
    .filter((group) => group && typeof group === 'object')
    .map((group) => ({
      courseName: clean(group.courseName, 120) || '未识别课程',
      title: clean(group.title, 160) || '未命名资料',
      files: (Array.isArray(group.files) ? group.files : []).filter((file) => file && typeof file === 'object').slice(0, 35),
    }))
    .filter((group) => group.files.length > 0)
    .slice(0, 10)
  if (cleanGroups.length === 0) return ''
  const lines = []
  lines.push('我是 GTIIT（广东以色列理工学院）的学生。请直接在本次 DeepSeek Harness 对话里，用你的原生模型能力为我写一份完整、可独立阅读的复习讲义。')
  lines.push('下面是我已订阅并已下载到本机的课程资料。只以这些文件为课程范围，先通读再组织；我可能一次勾选了多门课或多个章节，请按主题合并相关材料、去掉重复，不要只写目录或摘要。')
  for (const group of cleanGroups) {
    lines.push('')
    lines.push('课程：' + group.courseName)
    lines.push('资料组：' + group.title)
    lines.push('本机文件（可直接读取；括号内为绝对路径）：')
    for (const file of group.files) {
      const label = clean(file.name, 150) || '未命名资料'
      const location = clean(String(file.relativePath || file.path || '').replace(/[?#].*$/, ''), 300)
      lines.push('- ' + label + (location ? '（' + location + '）' : ''))
    }
  }
  lines.push('')
  lines.push('请先简要说明你将如何组织本讲义、实际读取了哪些文件，然后再写正文。正文要求：')
  lines.push('1. 按逻辑顺序覆盖资料中的核心概念、定义、公式与适用条件、关键推导或论证，并指出前后的联系；不能把文件中没有出现的细节当成事实。')
  lines.push('2. 为每个重要知识点给出一个小的理解检查或典型例题，并附上清晰的思路与答案。')
  lines.push('3. 标注常见误区、考试中容易丢分的步骤，以及文件里没有给出答案、需要我另行确认的练习。')
  lines.push('4. 最后给出一份精简公式/要点表和分优先级的学习建议。')
  if (language === 'bilingual') lines.push('语言要求：中英双语对照。每个关键概念、公式说明、推导和例题先给英文，再给中文解释；专业术语保留英文并给出中文含义。')
  else lines.push(replyLanguage(language, { lecture: true }))
  lines.push('这是直接回答问题：请不要调用 Vibe Study，不要改写、创建或推进任何已有学习大纲/复习计划，也不要把这个请求当作 /learn 命令。请现在就直接输出完整讲义，不要只回复“好的”。')
  return lines.join('\n')
}

/**
 * A focused study request built from actual assessor evidence: grading
 * comments, per-question lost marks, annotated feedback PDFs and the student's
 * own online answers. No full-semester plan is generated here.
 */
export function buildMistakeLearningIntent({ analytics, localFiles = {}, language = 'english', engine = 'vibe' } = {}) {
  const data = analytics && typeof analytics === 'object' ? analytics : {}
  const mistakes = Array.isArray(data.mistakes) ? data.mistakes : []
  const lines = []
  lines.push('我是 GTIIT（广东以色列理工学院）的学生。请只根据下面这些已公布成绩、教师反馈和批改文件，带我学习我做错或不熟练的题目，不要重新生成整学期计划。')
  lines.push('学习范围：本次有证据的错题/薄弱项。请逐项讲解失分原因，再用更简单例子和同类变式检查我是否真正弄懂。没有反馈证据的地方不要猜测我为什么丢分；成绩未公布的项目不要当零分。')
  const shown = []
  for (const item of mistakes) {
    const hasScore = item && item.percentage !== null && item.percentage !== undefined && Number.isFinite(Number(item.percentage)) && Number(item.percentage) < 100
    const hasEvidence = item && (hasScore || item.feedback || (item.feedbackFiles || []).length > 0 || item.onlineText || item.introFull)
    if (!hasEvidence) continue
    shown.push(item)
    if (shown.length >= 40) break
  }
  for (const item of shown) {
    lines.push('')
    lines.push('课程：' + (clean(item.courseName, 120) || '未识别课程') + '；章节：' + (clean(item.chapter, 120) || '未标注章节'))
    lines.push('考核：' + (clean(item.name, 160) || '未命名考核') + '；成绩：' + (clean(item.formatted, 80) || percent(item.percentage)) + (item.percentage === null ? '' : '（' + percent(item.percentage) + '）'))
    if (item.introFull) lines.push('原始题目 / 作业题干（Moodle 原文）：\n' + clean(item.introFull, 16000))
    if (Array.isArray(item.introAttachments) && item.introAttachments.length > 0) {
      lines.push('原题附件：' + item.introAttachments.map((file) => clean(file.name || file.filename, 160)).filter(Boolean).join('；'))
    }
    if (item.feedback) lines.push('教师反馈/评语：\n' + clean(item.feedback, 3000))
    if (item.onlineText) lines.push('我的在线作答原文（用于定位错因，不要逐字复述无关内容）：\n' + clean(item.onlineText, 2200))
    if (item.module === 'quiz') {
      const evidence = item.quizEvidence
      if (!evidence) {
        lines.push('测验逐题回顾：未读取到；只能参考成绩与教师反馈，不要推测具体题目或我写过的答案。')
      } else {
        if (evidence.note) lines.push('测验回顾状态：' + clean(evidence.note, 500))
        const labels = { wrong: '错误', partial: '部分正确', unanswered: '未作答', right: '正确', unknown: '状态未标明' }
        for (const review of Array.isArray(evidence.reviews) ? evidence.reviews : []) {
          const questions = Array.isArray(review.questions) ? review.questions : []
          const needsReview = questions.filter((question) => question.outcome !== 'right')
          const when = Number(review.timefinish) > 0
            ? new Date(Number(review.timefinish) * 1000).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
            : ''
          lines.push('测验作答：第 ' + (Number(review.ordinal) || 1) + ' 次' + (when ? '（完成于 ' + when + '）' : '') +
            '；Moodle 返回的本次成绩：' + clean(review.grade, 80) + (review.grade ? '' : '（未返回数字，原成绩字段 sumgrades=' + (review.sumgrades === null || review.sumgrades === undefined ? '未知' : review.sumgrades) + '）'))
          if (questions.length > 0) {
            lines.push('Moodle 已向我返回 ' + questions.length + ' 题的逐题回顾，其中需重点订正 ' + needsReview.length + ' 题。以下仅依据该页面实际返回的题目、作答与反馈：')
            const relevant = needsReview.length > 0 ? needsReview : questions
            for (const question of relevant.slice(0, 40)) {
              lines.push('题目 ' + clean(question.number, 20) + '（' + (labels[question.outcome] || labels.unknown) + '；得分 ' +
                (question.mark === null || question.mark === undefined ? '未知' : question.mark) + ' / ' +
                (question.maxmark === null || question.maxmark === undefined ? '未知' : question.maxmark) + '）：')
              lines.push(clean(question.text, 7000))
            }
            if (relevant.length > 40) lines.push('……本次回顾另有 ' + (relevant.length - 40) + ' 题未逐条列出。')
            if (needsReview.length === 0) lines.push('教师/系统没有在回顾中标记需订正的题目；不要凭空认定我答错了哪一题。')
          }
          for (const feedback of Array.isArray(review.feedback) ? review.feedback : []) {
            if (feedback.id === 'feedback' || /feedback/i.test(feedback.title || '')) {
              lines.push('测验提供的总体反馈：' + clean(feedback.text, 1800))
            }
          }
        }
      }
    }
    if (item.reviewPdf) {
      const reviewUrl = item.reviewPdf.url || ''
      const reviewPath = localFiles[reviewUrl] || ''
      lines.push('网页作业 Review 的本地 PDF：' + (clean(item.reviewPdf.name, 180) || 'Review.pdf') + (reviewPath ? '（本机可读路径：' + reviewPath + '）' : '（未能取得本地文件，请以 Review 文本为准）'))
    }
    for (const file of Array.isArray(item.feedbackFiles) ? item.feedbackFiles : []) {
      const url = file.url || file.fileurl || ''
      const localPath = localFiles[url] || ''
      lines.push('教师批注/反馈文件：' + (clean(file.name, 160) || '反馈文件') + (localPath ? '（本机可读路径：' + localPath + '）' : '（未能缓存到本地；请让用户从 Moodle 的原批改页面查看）'))
    }
  }
  if (shown.length === 0) lines.push('当前没有可用反馈的已批改项目。')
  lines.push('')
  if (engine === 'dsh') {
    lines.push('请直接用 DeepSeek Harness 的原生能力为我生成一份完整、可单独阅读的错题讲义：先定位每个错误，再讲正确概念和分步推导，最后给 2–3 道递进练习并附答案。' + replyLanguage(language, { lecture: true }))
    lines.push('请在对话中直接输出讲义，不要调用 Vibe Study，也不要改写当前学习大纲。')
  } else {
  lines.push('请围绕这些明确的错题材料开展一次重点学习，并利用 Vibe Study 的能力保存学习内容和后续练习。' + replyLanguage(language))
  }
  lines.push('如果测验回顾里已经给出我的原始作答、标准答案、解析或教师反馈，请引用这些实际内容说明我的具体错误；如果只有题干或部分内容，或试题允许重做，请不要臆造完整标准答案，改为给出可验证的解题步骤、必要的知识点和可执行练习。')
  return { text: lines.join('\n'), count: shown.length }
}
