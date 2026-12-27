const messages: Record<string, string> = {
  qq_not_configured: '服务器尚未配置 QQ 机器人，请先完成接入。',
  qq_binding_expired: '绑定已过期或机器人配置已更改，请重新绑定。',
  qq_invalid_code: '确认码不正确，请核对管理群里最后一条测试消息。',
  qq_quiet_hours: '每天 00:00 至 06:00 无法发送 QQ 测试消息，请在北京时间 06:00 后绑定。',
  authentication_required: '当前没有有效的登录信息，请重新登录后再继续。',
  unauthorized: '登录已失效，请重新登录后再继续。',
  forbidden: '当前账号没有执行此操作的权限，请确认登录的账号和所需身份。',
  not_accessible: '内容可能已被删除、下架或调整了可见范围。请返回列表查看最新状态。',
  invalid_campus: '所选校区已不可用，或不属于当前学校。请重新选择学校和校区。',
  student_number_unavailable: '该校的学号当前无法用于认证。请核对学校和学号，如信息无误，请联系管理员核实。',
  review_timed_out: '这份申请已超过审核期限，请刷新审核列表查看最新状态。',
  verification_card_expired: '证件到期日期已过。请核对材料，日期误填时可更正，证件确已过期请退回材料。',
  invalid_verification_valid_until: '认证有效期已过，请选择今天或以后的日期，或留空使用系统期限。',
  invalid_card_expiry_correction: '请在通过审核时选择更正或清空证件到期日期，两项只能选择一项。',
  unchanged_card_expiry: '证件到期日期未改变，请保留原值或选择其他日期。',
  card_expiry_reason_required: '请填写 1–300 字的更正原因，不能只输入空格。',
  suggestion_entry_disabled: '学校、城市或校区已停用。请先在「学校与分类」中核实状态，再处理补录。',
  suggestion_city_conflict: '该校区已归属其他城市。请在「学校与分类」中核对，当前申请仍待处理。',
  city_change_confirmation_required: '校区所属城市发生了变化，请先查看影响范围，再确认修改。',
  invalid_asset: '附件可能已过期或无法用于当前表单，请移除对应图片后重新上传。',
  invalid_credentials: '账号或密码不正确。请核对管理员用户名，并检查密码大小写。',
  invalid_username: '用户名需为 3–20 位，以字母开头，只能包含字母、数字和下划线。',
  invalid_password: '密码长度须为 12–72 字节，中文和特殊符号可能占用多个字节。',
  current_password_invalid: '当前密码不正确，请核对后重试。',
  password_change_required: '首次登录需要修改临时密码，请设置新密码后重新登录。',
  email_already_registered: '该邮箱已注册，请直接使用邮箱登录。',
  username_unavailable: '该用户名已被使用，请换一个用户名。',
  username_request_conflict: '申请状态已变化或与当前用户名相同，请刷新后检查。',
  already_exists: '已有相同记录，请核对填写的内容，避免重复提交。',
  cannot_remove_own_system_role: '不能撤销自己的系统管理员角色，请由其他有权限的管理员操作。',
  confirmation_required: '本次修改会影响招募条件或可见范围，请核对变更并确认后再提交。',
  version_conflict: '这条记录已被修改。请先保留刚填写的内容，再刷新页面核对最新版本。',
  state_conflict: '记录状态已变化，当前操作无法继续。请刷新页面，查看是否已处理或已失效。',
  idempotency_conflict: '本次提交与之前的请求内容不一致，请核对上次提交结果，再重新操作。',
  idempotency_key_required: '本次提交缺少请求标识，请先保留填写内容，再刷新页面重试。',
  method_not_allowed: '当前接口不支持此操作，请刷新页面后重试。如仍失败，请联系管理员。',
}

const fieldHints: Record<string, string> = {
  '/auth/password': '请检查新密码长度，管理员密码须为 12–72 字节，中文等字符会占用多个字节。',
  '/admins': '请检查管理员用户名和临时密码，临时密码须为 12–72 字节。',
}

function fieldHint(path: string) {
  if (Object.hasOwn(fieldHints, path)) return fieldHints[path]
  if (/^\/school-suggestions\/\d+\/resolve$/.test(path))
    return '补录时请填全学校、校区和城市。仅回复时，请填写 1–300 字的处理结论。'
  if (/^\/verification-requests\/\d+\/approve$/.test(path))
    return '请核对证件到期日期和认证有效期。更正或清空日期时，请填写更正原因。'
  if (/^\/verification-requests\/\d+\/reject$/.test(path))
    return '退回材料时请填写 1–300 字的处理说明。'
  return '提交内容未通过校验，请检查必填项、文字长度和所选选项。'
}

const statusHints: Record<number, string> = {
  400: '请求内容不完整，请检查输入后重新提交。',
  401: messages.authentication_required,
  403: messages.forbidden,
  404: messages.not_accessible,
  408: '等待服务器响应超时，请先确认操作结果，避免重复提交。',
  409: messages.state_conflict,
  413: '上传内容过大，请压缩图片或减少一次提交的文件数量。',
  415: '文件格式不受支持，请转换为 JPG 或 PNG 后重新上传。',
  500: '服务器处理请求时出错，请稍后重试。如果问题持续，请提供请求编号以便排查。',
  502: '暂时无法连接后端服务，请稍后重试。',
  503: '服务暂时不可用，请稍后重试。如果刚提交过内容，请先确认是否已保存。',
  504: '服务器响应超时，请先查看操作结果，避免重复提交。',
}

export function errorMessage(status: number, code: string, path: string, retryAfter: number) {
  if (code === 'version_conflict' && /^\/users\/\d+\/revoke-verification$/.test(path))
    return '该用户的认证已更新，本次未撤销。请核对最新申请。'
  if (status === 401 && path === '/auth/login')
    return '管理员登录失败，请核对管理员账号和密码，并确认账号仍处于启用状态。'
  if (status === 401 && path === '/auth/password')
    return '无法验证当前密码或登录状态，请核对原密码，必要时重新登录。'
  if (status === 429) {
    const reason = code === 'application_rate_limited'
      ? '同一招募的申请需间隔 1 分钟，24 小时内最多申请 3 次。'
      : code === 'report_rate_limited' ? '今天的举报次数已达上限。' : '操作过于频繁。'
    if (!Number.isFinite(retryAfter) || retryAfter <= 0) return reason + '请稍后再试。'
    const next = new Date(Date.now() + retryAfter * 1000)
    const time = next.toLocaleString('zh-CN', {
      month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    })
    return reason + '请在 ' + time + ' 后重试。'
  }
  if (code === 'invalid_fields' || code === 'invalid_input')
    return fieldHint(path)
  if (Object.hasOwn(messages, code)) return messages[code]
  if (status === 422) return fieldHint(path)
  return statusHints[status] || '请求未能完成，请检查网络后重试。如果已提交过内容，请先查看处理结果。'
}

export function verificationReason(reason: string) {
  return reason === 'review_timed_out' ? '申请超过审核期限，系统已自动退回。可重新提交认证材料。' : reason
}
