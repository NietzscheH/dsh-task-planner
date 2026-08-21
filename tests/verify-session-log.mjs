/**
 * 会话日志修复验证器：用与 dsh 完全相同的解码规则（decodeStorageRecord）
 * 重放 seq 连续性校验，并输出回退点信息。用法：
 *   node tests/verify-session-log.mjs <session.jsonl 路径>
 */
import { readFileSync } from 'node:fs'
import { decodeStorageRecord } from '/Users/yuqiaohuang/.dsh/profiles/node_modules/@deepseek-ai/dsh-session/lib/index.js'

const path = process.argv[2]
const buffer = readFileSync(path)
const headerEnd = buffer.indexOf(10)
if (headerEnd === -1) {
  console.error('FAIL: 无文件头')
  process.exit(1)
}
const body = buffer.subarray(headerEnd + 1)
let events = 0
let line = 1
let failed = false
for (const raw of body.toString('utf8').split('\n')) {
  if (raw === '') break
  line += 1
  let decoded
  try {
    decoded = decodeStorageRecord(JSON.parse(raw))
  } catch (error) {
    console.error(`FAIL: line ${line} 无法解析: ${error.message}`)
    failed = true
    break
  }
  for (const event of decoded) {
    if (event.seq !== events) {
      console.error(`FAIL: line ${line} seq 断档（期望 ${events}，实际 ${event.seq}）type=${event.type}`)
      failed = true
      break
    }
    events += 1
  }
  if (failed) break
}
if (!failed) console.log(`PASS: 全部 ${events} 个事件 seq 连续，无断档（共 ${line - 1} 行）`)
process.exit(failed ? 1 : 0)
