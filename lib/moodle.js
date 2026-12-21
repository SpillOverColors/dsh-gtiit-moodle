import { canonicalFileUrl, endpoint, HttpError, normalizeSiteUrl } from './core.js'

const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 5 * 60_000
const MAX_REDIRECTS = 3

const ERROR_MESSAGES = {
  invalidlogin: 'GTIIT 邮箱或密码不正确；也可能该账号只允许 Office 365 登录。',
  invalidtoken: '登录状态已失效，请重新登录。',
  accessexception: '没有访问该内容的权限，登录可能已失效。',
  servicenotavailable: 'GTIIT Moodle 未启用移动服务，暂时无法用密码直连。请联系站点管理员启用 Mobile App 服务。',
  webserviceaccessdisabled: 'GTIIT Moodle 已关闭 Web Services，暂时无法连接。',
}

function safeCode(value) {
  return String(value || 'unknown').replace(/[^a-z0-9_.:-]/gi, '').slice(0, 64) || 'unknown'
}

export function moodleErrorMessage(data) {
  const code = safeCode(data && (data.errorcode || data.error))
  if (ERROR_MESSAGES[code]) return ERROR_MESSAGES[code]
  return 'Moodle 请求失败（' + code + '）'
}

function errorStatus(code) {
  if (code === 'invalidlogin' || code === 'invalidtoken' || code === 'accessexception') return 401
  if (code === 'servicenotavailable' || code === 'webserviceaccessdisabled') return 503
  return 502
}

function moodleError(code, message) {
  const error = new HttpError(errorStatus(code), message)
  error.moodleCode = code
  return error
}

export function serializeWsParams(params) {
  const form = new URLSearchParams()
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item !== undefined && item !== null) form.set(key + '[' + index + ']', String(item))
      })
      continue
    }
    form.set(key, String(value))
  }
  return form
}

function isAbort(error) {
  return error && (error.name === 'TimeoutError' || error.name === 'AbortError')
}

function networkFailure(error, timeoutMs) {
  if (isAbort(error)) return new HttpError(504, 'GTIIT Moodle 响应超时，请稍后重试。')
  return new HttpError(502, '无法连接 GTIIT Moodle，请检查网络后重试。')
}

async function readJsonResponse(response) {
  let text
  try {
    text = await response.text()
  } catch (error) {
    throw networkFailure(error)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(502, 'Moodle 返回了非 JSON 响应，站点可能有维护或登录代理。')
  }
}

export class MoodleConnection {
  constructor({ siteUrl, fetchImpl, timeoutMs } = {}) {
    this.siteUrl = normalizeSiteUrl(siteUrl)
    this.fetchImpl = fetchImpl || globalThis.fetch
    this.timeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS
  }

  async exchangeToken(username, password, { timeoutMs } = {}) {
    const form = new URLSearchParams({ username, password, service: 'moodle_mobile_app' })
    let response
    try {
      response = await this.fetchImpl(endpoint(this.siteUrl, '/login/token.php'), {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
        redirect: 'error',
        signal: AbortSignal.timeout(Number(timeoutMs) || this.timeoutMs),
      })
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw networkFailure(error)
    }
    const data = await readJsonResponse(response)
    if (data && typeof data.token === 'string' && data.token !== '') return data.token
    const code = data && (data.errorcode || data.error)
    if (code) throw moodleError(safeCode(code), moodleErrorMessage(data))
    throw new HttpError(502, 'GTIIT Moodle 登录接口没有返回访问令牌。')
  }

  async call(fn, params, token, { timeoutMs } = {}) {
    const form = serializeWsParams({ wstoken: token, wsfunction: fn, moodlewsrestformat: 'json' })
    const values = serializeWsParams(params)
    for (const [key, value] of values) form.append(key, value)

    let response
    try {
      response = await this.fetchImpl(endpoint(this.siteUrl, '/webservice/rest/server.php'), {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
        redirect: 'error',
        signal: AbortSignal.timeout(Number(timeoutMs) || this.timeoutMs),
      })
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw networkFailure(error)
    }
    const data = await readJsonResponse(response)
    if (data && typeof data === 'object' && (data.exception || data.errorcode)) {
      const code = safeCode(data.errorcode || data.error)
      throw moodleError(code, moodleErrorMessage(data))
    }
    if (!response.ok) throw new HttpError(502, 'Moodle 请求失败（HTTP ' + response.status + '）')
    return data
  }

  async siteInfo(token) {
    const data = await this.call('core_webservice_get_site_info', {}, token)
    if (!data || typeof data !== 'object') throw new HttpError(502, 'Moodle 没有返回站点与用户信息。')
    const userid = Number(data.userid)
    if (!Number.isFinite(userid) || userid <= 0) throw new HttpError(502, 'Moodle 没有返回有效的用户编号。')
    return data
  }

  async courses(token, userid) {
    const data = await this.call('core_enrol_get_users_courses', { userid }, token)
    return Array.isArray(data) ? data : []
  }

  async contents(token, courseId) {
    const data = await this.call('core_course_get_contents', { courseid: courseId }, token)
    return Array.isArray(data) ? data : []
  }

  async participants(token, courseId) {
    const data = await this.call('core_enrol_get_enrolled_users', { courseid: courseId }, token)
    return Array.isArray(data) ? data : []
  }

  async gradeItems(token, courseId, userId) {
    return this.call('gradereport_user_get_grade_items', { courseid: courseId, userid: userId }, token)
  }

  async assignments(token, courseId) {
    const data = await this.call('mod_assign_get_assignments', { courseids: [courseId] }, token)
    return Array.isArray(data && data.courses) ? data : { courses: [], warnings: [] }
  }

  async submissionStatus(token, assignmentId, userId) {
    return this.call('mod_assign_get_submission_status', { assignid: assignmentId, userid: userId }, token)
  }

  async quizzes(token, courseId) {
    const data = await this.call('mod_quiz_get_quizzes_by_courses', { courseids: [courseId] }, token)
    return Array.isArray(data && data.quizzes) ? data : { quizzes: [], warnings: [] }
  }

  async ltiActivities(token, courseIds) {
    // Official read-only metadata for external tools in the requested courses.
    // The caller inspects only id/course/coursemodule/name and toolurl to
    // identify a WeBWorK activity; toolurl is never used as a jump target or
    // returned to the client.
    const ids = (Array.isArray(courseIds) ? courseIds : []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)
    if (ids.length === 0) return { ltis: [], warnings: [] }
    const data = await this.call('mod_lti_get_ltis_by_courses', { courseids: ids }, token)
    return {
      ltis: Array.isArray(data && data.ltis) ? data.ltis : [],
      warnings: Array.isArray(data && data.warnings) ? data.warnings : [],
    }
  }
  async quizAttempts(token, quizId, userId) {
    // GTIIT Moodle rejects status:'all' and optional boolean flags coming
    // through the form serializer. Finished attempts are exactly the ones
    // whose Review can be shown; a current quiz's DDL comes from its metadata.
    // Let Moodle use the token's own user instead of sending a second user id.
    return this.call('mod_quiz_get_user_attempts', { quizid: quizId, status: 'finished' }, token)
  }

  async quizAttemptReview(token, attemptId) {
    return this.call('mod_quiz_get_attempt_review', { attemptid: attemptId, page: -1 }, token)
  }

  /**
   * Fetch one course file. Redirects are followed only to another allowlisted
   * Moodle file URL on this site; the web-service token never leaves the Host.
   */
  async fetchCourseFile(token, rawUrl, { timeoutMs, maxRedirects } = {}) {
    let current = canonicalFileUrl(this.siteUrl, rawUrl)
    if (current === null) throw new HttpError(400, '不是当前 GTIIT Moodle 站点允许下载的文件地址。')
    const limit = Number.isInteger(maxRedirects) ? maxRedirects : MAX_REDIRECTS
    const totalTimeout = Number(timeoutMs) || DEFAULT_DOWNLOAD_TIMEOUT_MS

    for (let redirects = 0; redirects <= limit; redirects += 1) {
      const target = new URL(current)
      target.searchParams.set('token', token)
      let response
      try {
        response = await this.fetchImpl(target.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(totalTimeout),
        })
      } catch (error) {
        if (error instanceof HttpError) throw error
        throw networkFailure(error)
      }

      if (response.status >= 300 && response.status < 400) {
        if (response.body && typeof response.body.cancel === 'function') {
          await response.body.cancel().catch(() => {})
        }
        const location = response.headers && typeof response.headers.get === 'function'
          ? response.headers.get('location')
          : null
        if (!location) throw new HttpError(502, 'Moodle 文件地址发生了无目标的重定向。')
        let nextRaw
        try {
          nextRaw = new URL(location, target).toString()
        } catch {
          throw new HttpError(502, 'Moodle 文件地址发生无效重定向。')
        }
        const next = canonicalFileUrl(this.siteUrl, nextRaw)
        if (next === null) throw new HttpError(502, 'Moodle 文件被重定向到了站点或允许路径之外，已拒绝下载。')
        current = next
        continue
      }
      if (!response.ok) {
        if (response.body && typeof response.body.cancel === 'function') {
          await response.body.cancel().catch(() => {})
        }
        if (response.status === 401) throw moodleError('invalidtoken', ERROR_MESSAGES.invalidtoken)
        throw new HttpError(502, '下载失败（HTTP ' + response.status + '）')
      }
      return response
    }
    throw new HttpError(502, 'Moodle 文件重定向次数过多，已停止下载。')
  }
}
